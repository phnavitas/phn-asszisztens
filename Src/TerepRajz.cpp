#include "TerepRajz.hpp"
#include "Muleiras.hpp"

#include "BuiltInLibrary.hpp"

#include <algorithm>
#include <cmath>
#include <cstdlib>
#include <cstring>
#include <map>
#include <string>
#include <utility>
#include <vector>

#include "document.h"
#include "writer.h"
#include "stringbuffer.h"

namespace TerepRajz {

static const char* const Jel = "PHN-TEREP";

struct Szin {
	double r, g, b;
};

struct Toll {
	short index;
	Szin szin;
	double mm;
};

struct Keszlet {
	API_AttributeIndex tomor;			// tömör kitöltés
	API_AttributeIndex folytonos;
	API_AttributeIndex szaggatott;
	API_AttributeIndex reteg;
	bool vanReteg = false;
	std::string retegNev;
	std::vector<Toll> tollak;
};

static std::string Utf8 (const GS::UniString& u)
{
	return std::string (u.ToCStr (CC_UTF8).Get ());
}

static GS::UniString Hiba (const char* kod, GSErrCode err)
{
	return GS::UniString ((std::string (kod) + "|" + std::to_string ((int) err)).c_str ());
}

static double Num (const rapidjson::Value& v, const char* nev, double alap)
{
	const auto it = v.FindMember (nev);
	return it != v.MemberEnd () && it->value.IsNumber () ? it->value.GetDouble () : alap;
}

static std::string Szov (const rapidjson::Value& v, const char* nev)
{
	const auto it = v.FindMember (nev);
	return it != v.MemberEnd () && it->value.IsString () ? std::string (it->value.GetString ()) : std::string ();
}

static const rapidjson::Value* Tomb (const rapidjson::Value& v, const char* nev)
{
	const auto it = v.FindMember (nev);
	return it != v.MemberEnd () && it->value.IsArray () ? &it->value : nullptr;
}

static Szin SzinE (const rapidjson::Value& v)
{
	Szin s = { 0.0, 0.0, 0.0 };
	const rapidjson::Value* t = Tomb (v, "sz");
	if (t != nullptr && t->Size () == 3 && (*t)[0u].IsNumber () && (*t)[1u].IsNumber () && (*t)[2u].IsNumber ())
		s = { (*t)[0u].GetDouble () / 255.0, (*t)[1u].GetDouble () / 255.0, (*t)[2u].GetDouble () / 255.0 };
	return s;
}

static bool PontE (const rapidjson::Value& v, API_Coord& c)
{
	if (!v.IsArray () || v.Size () < 2 || !v[0u].IsNumber () || !v[1u].IsNumber ())
		return false;
	c.x = v[0u].GetDouble ();
	c.y = v[1u].GetDouble ();
	return true;
}

// --- Attribútumok: csak meglévőt használ, újat nem hoz létre ---------------------------------------------------------

static bool Tartalmaz (const GS::UniString& s, const char* utf8)
{
	return s.Contains (GS::UniString (utf8, CC_UTF8), GS::UniString::CaseInsensitive);
}

static bool Attributumok (Keszlet& k)
{
	bool vanTomor = false, vanFoly = false;
	int szaggRang = 0;
	ACAPI_Attribute_EnumerateAttributesByType (API_FilltypeID, [&] (API_Attribute& a) {
		if (!vanTomor && a.filltype.subType == APIFill_Solid && (a.header.flags & APIFill_ForPoly) != 0) {
			k.tomor = a.header.index;
			vanTomor = true;
		}
	});
	ACAPI_Attribute_EnumerateAttributesByType (API_LinetypeID, [&] (API_Attribute& a) {
		if (!vanFoly && a.linetype.type == APILine_SolidLine) {
			k.folytonos = a.header.index;
			vanFoly = true;
		}
		if (a.linetype.type != APILine_DashedLine)
			return;
		GS::UniString nev;
		API_Attribute b = {};
		b.header.typeID = API_LinetypeID;
		b.header.index = a.header.index;
		b.header.uniStringNamePtr = &nev;
		ACAPI_Attribute_Get (&b);
		const int rang = Tartalmaz (nev, "szaggatott") ? 2 : 1;
		if (rang > szaggRang) {
			k.szaggatott = a.header.index;
			szaggRang = rang;
		}
	});
	if (szaggRang == 0)
		k.szaggatott = k.folytonos;

	// a helyszínrajzi feliratozás fóliája, ennek hiányában egy másik feliratozó fólia; rejtett vagy zárolt nem jó
	int retegRang = 0;
	ACAPI_Attribute_EnumerateAttributesByType (API_LayerID, [&] (API_Attribute& a) {
		if ((a.header.flags & (APILay_Hidden | APILay_Locked)) != 0)
			return;
		GS::UniString nev;
		API_Attribute b = {};
		b.header.typeID = API_LayerID;
		b.header.index = a.header.index;
		b.header.uniStringNamePtr = &nev;
		if (ACAPI_Attribute_Get (&b) != NoError)
			return;
		const bool felirat = Tartalmaz (nev, "feliratoz\xC3\xA1s-");
		const int rang = Tartalmaz (nev, "tereprendez") ? 3 : felirat && Tartalmaz (nev, "helysz") ? 2 : felirat ? 1 : 0;
		if (rang > retegRang) {
			k.reteg = a.header.index;
			k.retegNev = Utf8 (nev);
			k.vanReteg = true;
			retegRang = rang;
		}
	});

	if (retegRang == 0) {			// nincs használható feliratozó fólia: az Archicad saját fóliája mindig látszik
		k.reteg = APIApplicationLayerAttributeIndex;
		k.retegNev = "Archicad";
		k.vanReteg = true;
	}

	for (short i = 1; i <= 255; ++i) {
		API_Pen a = {};
		a.index = i;
		if (ACAPI_Attribute_GetPen (a) == NoError)
			k.tollak.push_back ({ i, { a.rgb.f_red, a.rgb.f_green, a.rgb.f_blue }, a.width });
	}
	return vanTomor && vanFoly && !k.tollak.empty ();
}

// A tollkészletből a színben, azon belül vastagságban legközelebbi toll
static short LegkozelebbiToll (const Keszlet& k, const Szin& s, double mm)
{
	double legjobb = 1e9;
	short ki = 1;
	for (const Toll& t : k.tollak) {
		const double dr = t.szin.r - s.r, dg = t.szin.g - s.g, db = t.szin.b - s.b, dw = t.mm - mm;
		const double d = dr * dr + dg * dg + db * db + 0.25 * dw * dw;
		if (d < legjobb) {
			legjobb = d;
			ki = t.index;
		}
	}
	return ki;
}

// --- Munkalap ----------------------------------------------------------------------------------------------------------

static bool Letezik (const API_Guid& g)
{
	GS::Array<API_DatabaseUnId> lapok;
	if (g == APINULLGuid || ACAPI_Database_GetWorksheetDatabases (nullptr, &lapok) != NoError)
		return false;
	for (const API_DatabaseUnId& l : lapok) {
		if (l.elemSetId == g)
			return true;
	}
	return false;
}

// Igaz, ha az elemműveletek biztosan a megadott munkalapon történnek
static bool EzAzAktualis (const API_DatabaseUnId& lap)
{
	API_DatabaseInfo most = {};
	return ACAPI_Database_GetCurrentDatabase (&most) == NoError && most.typeID == APIWind_WorksheetID && most.databaseUnId == lap;
}

// --- Elemek ------------------------------------------------------------------------------------------------------------

// A saját elemek jele az elemhez kötött felhasználói adat. Az elemazonosító erre nem jó: vonalnak és szövegnek nincs ilyen
// (APIERR_BADELEMENTTYPE); a 0.19.0 a kitöltéseket még azzal jelölte, ezért olvasáskor azt is elfogadjuk.
static GSErrCode Megjelol (const API_Guid& g)
{
	API_Elem_Head fej = {};
	fej.guid = g;
	API_ElementUserData u = {};
	const GSSize n = (GSSize) std::strlen (Jel) + 1;
	u.dataVersion = 1;
	u.platformSign = GS::Act_Platform_Sign;
	u.flags = 0;							// másolásnál, paraméterátvételnél nem öröklődik: a másolat már a felhasználóé
	u.dataHdl = BMhAllClear (n);
	if (u.dataHdl == nullptr)
		return APIERR_MEMFULL;
	std::memcpy (*u.dataHdl, Jel, (size_t) n);
	const GSErrCode err = ACAPI_Element_SetUserData (&fej, &u);
	BMKillHandle (&u.dataHdl);
	return err;
}

static bool Sajat (const API_Guid& g)
{
	API_Elem_Head fej = {};
	fej.guid = g;
	API_ElementUserData u = {};
	const GSErrCode err = ACAPI_Element_GetUserData (&fej, &u);
	const GSSize n = (GSSize) std::strlen (Jel) + 1;
	const bool ez = err == NoError && u.dataHdl != nullptr && BMGetHandleSize (u.dataHdl) >= n && std::memcmp (*u.dataHdl, Jel, (size_t) n) == 0;
	if (u.dataHdl != nullptr)
		BMKillHandle (&u.dataHdl);
	if (ez)
		return true;
	GS::UniString id;
	return ACAPI_Element_GetElementInfoString (&g, &id) == NoError && id == Jel;
}

static GSErrCode Letrehoz (API_Element& e, API_ElementMemo& memo, const Keszlet& k)
{
	if (k.vanReteg)
		e.header.layer = k.reteg;
	GSErrCode err = ACAPI_Element_Create (&e, &memo);
	if (err == NoError) {
		err = Megjelol (e.header.guid);
		if (err != NoError) {			// jelölés nélkül a következő frissítés nem találná meg
			GS::Array<API_Guid> ez;
			ez.Push (e.header.guid);
			ACAPI_Element_Delete (ez);
		}
	}
	return err;
}

static GSErrCode Kitoltes (const rapidjson::Value& v, const Keszlet& k)
{
	const rapidjson::Value* gyuruk = Tomb (v, "g");
	if (gyuruk == nullptr)
		return APIERR_BADPARS;
	std::vector<std::vector<API_Coord>> l;
	Int32 nPont = 0;
	for (rapidjson::SizeType i = 0; i < gyuruk->Size (); ++i) {
		const rapidjson::Value& gy = (*gyuruk)[i];
		std::vector<API_Coord> p;
		API_Coord c;
		for (rapidjson::SizeType j = 0; gy.IsArray () && j < gy.Size (); ++j) {
			if (PontE (gy[j], c))
				p.push_back (c);
		}
		if (p.size () < 3) {
			if (i == 0)
				return APIERR_BADPARS;
			continue;
		}
		p.push_back (p.front ());
		nPont += (Int32) p.size ();
		l.push_back (p);
	}
	API_Element e = {};
	API_ElementMemo memo = {};
	e.header.type = API_HatchID;
	GSErrCode err = ACAPI_Element_GetDefaults (&e, nullptr);
	if (err != NoError)
		return err;
	const Szin s = SzinE (v);
	e.hatch.hatchType = API_FillHatch;
	e.hatch.fillInd = k.tomor;
	e.hatch.determination = APIHatch_DraftingFills;
	e.hatch.contPen.Set (0, 0);
	e.hatch.fillPen.Set (LegkozelebbiToll (k, s, 0.1), 0);
	e.hatch.hatchFlags = APIHatch_HasFgRGBColor | APIHatch_HasBkgRGBColor;
	e.hatch.foregroundRGB = { s.r, s.g, s.b };
	e.hatch.backgroundRGB = { s.r, s.g, s.b };
	e.hatch.showArea = false;
	e.hatch.roomSpecial = 0;
	e.hatch.poly.nCoords = nPont;
	e.hatch.poly.nSubPolys = (Int32) l.size ();
	e.hatch.poly.nArcs = 0;
	memo.coords = reinterpret_cast<API_Coord**> (BMhAllClear ((nPont + 1) * sizeof (API_Coord)));
	memo.pends = reinterpret_cast<Int32**> (BMhAllClear (((Int32) l.size () + 1) * sizeof (Int32)));
	if (memo.coords == nullptr || memo.pends == nullptr) {
		ACAPI_DisposeElemMemoHdls (&memo);
		return APIERR_MEMFULL;
	}
	Int32 n = 0;
	for (size_t i = 0; i < l.size (); ++i) {
		for (const API_Coord& c : l[i])
			(*memo.coords)[++n] = c;
		(*memo.pends)[i + 1] = n;
	}
	err = Letrehoz (e, memo, k);
	ACAPI_DisposeElemMemoHdls (&memo);
	return err;
}

static GSErrCode Vonal (const rapidjson::Value& v, const Keszlet& k)
{
	const rapidjson::Value* p = Tomb (v, "p");
	std::vector<API_Coord> l;
	API_Coord c;
	for (rapidjson::SizeType i = 0; p != nullptr && i < p->Size (); ++i) {
		if (PontE ((*p)[i], c))
			l.push_back (c);
	}
	if (l.size () < 2)
		return APIERR_BADPARS;
	API_Element e = {};
	API_ElementMemo memo = {};
	e.header.type = API_PolyLineID;
	GSErrCode err = ACAPI_Element_GetDefaults (&e, nullptr);
	if (err != NoError)
		return err;
	const Int32 n = (Int32) l.size ();
	e.polyLine.linePen.Set (LegkozelebbiToll (k, SzinE (v), Num (v, "mm", 0.13)), 0);
	e.polyLine.ltypeInd = Num (v, "szagg", 0) > 0 ? k.szaggatott : k.folytonos;
	e.polyLine.roomSeparator = false;
	e.polyLine.arrowData.begArrow = false;
	e.polyLine.arrowData.endArrow = false;
	e.polyLine.poly.nCoords = n;
	e.polyLine.poly.nSubPolys = 1;
	e.polyLine.poly.nArcs = 0;
	memo.coords = reinterpret_cast<API_Coord**> (BMhAllClear ((n + 1) * sizeof (API_Coord)));
	memo.pends = reinterpret_cast<Int32**> (BMhAllClear (2 * sizeof (Int32)));
	if (memo.coords == nullptr || memo.pends == nullptr) {
		ACAPI_DisposeElemMemoHdls (&memo);
		return APIERR_MEMFULL;
	}
	for (Int32 i = 0; i < n; ++i)
		(*memo.coords)[i + 1] = l[i];
	(*memo.pends)[1] = n;
	err = Letrehoz (e, memo, k);
	ACAPI_DisposeElemMemoHdls (&memo);
	return err;
}

static GSErrCode Szoveg (const rapidjson::Value& v, const Keszlet& k)
{
	const GS::UniString s (Szov (v, "s").c_str (), CC_UTF8);
	if (s.IsEmpty ())
		return APIERR_BADPARS;
	API_Element e = {};
	API_ElementMemo memo = {};
	e.header.type = API_TextID;
	GSErrCode err = ACAPI_Element_GetDefaults (&e, nullptr);
	if (err != NoError)
		return err;
	const std::string h = Szov (v, "h");
	e.text.loc.x = Num (v, "x", 0.0);
	e.text.loc.y = Num (v, "y", 0.0);
	e.text.pen = LegkozelebbiToll (k, SzinE (v), 0.18);
	e.text.size = Num (v, "mm", 2.0);
	e.text.spacing = -1.0;
	e.text.faceBits = Num (v, "f", 0) > 0 ? APIFace_Bold : APIFace_Plain;
	e.text.anchor = h == "k" ? APIAnc_MM : h == "j" ? APIAnc_RM : APIAnc_LM;
	e.text.just = h == "k" ? APIJust_Center : h == "j" ? APIJust_Right : APIJust_Left;
	e.text.angle = Num (v, "r", 0.0) * 3.14159265358979 / 180.0;
	e.text.widthFactor = 1.0;
	e.text.charSpaceFactor = 1.0;
	e.text.fixedSize = true;
	e.text.usedContour = false;
	// a rajzra eső számok fehér alapot kapnak, hogy a sötét mezőkön is olvashatók legyenek
	e.text.usedFill = Num (v, "hat", 0) > 0;
	if (e.text.usedFill)
		e.text.fillPen = LegkozelebbiToll (k, { 1.0, 1.0, 1.0 }, 0.1);
	e.text.nonBreaking = true;
	e.text.multiStyle = false;
	e.text.width = 0.0;
	e.text.height = 0.0;
	e.text.owner = APINULLGuid;
	e.text.nLine = 1;
	e.text.charCode = CC_UniCode;
	memo.textContent = BMhAllClear ((s.GetLength () + 1) * sizeof (GS::uchar_t));
	if (memo.textContent == nullptr)
		return APIERR_MEMFULL;
	GS::ucscpy (reinterpret_cast<GS::uchar_t*> (*memo.textContent), s.ToUStr ());
	err = Letrehoz (e, memo, k);
	ACAPI_DisposeElemMemoHdls (&memo);
	return err;
}

// Az előző rajz elemei ezen a munkalapon
static GS::Array<API_Guid> Sajatok ()
{
	GS::Array<API_Guid> ki;
	for (const API_ElemTypeID tipus : { API_HatchID, API_PolyLineID, API_TextID }) {
		GS::Array<API_Guid> l;
		ACAPI_Element_GetElemList (tipus, &l);
		for (const API_Guid& g : l) {
			if (Sajat (g))
				ki.Push (g);
		}
	}
	return ki;
}

GS::UniString Rajzol (const GS::UniString& param)
{
	const std::string s = Utf8 (param);
	const size_t jel = s.find ('\n');
	if (jel == std::string::npos)
		return GS::UniString ("#hibas");
	if (std::atoi (s.substr (0, jel).c_str ()) != Muleiras::ProjektSorszam ())
		return GS::UniString ("#masik_projekt");
	rapidjson::Document d;
	d.Parse (s.c_str () + jel + 1);
	if (d.HasParseError () || !d.IsObject ())
		return GS::UniString ("#hibas");

	Keszlet k;
	if (!Attributumok (k))
		return GS::UniString ("#attributum");

	API_DatabaseInfo elozo = {};
	const bool vanElozo = ACAPI_Database_GetCurrentDatabase (&elozo) == NoError;

	API_DatabaseInfo lap = {};
	lap.typeID = APIWind_WorksheetID;
	lap.databaseUnId.elemSetId = APIGuidFromString (Szov (d, "lap").c_str ());
	const bool uj = !Letezik (lap.databaseUnId.elemSetId);
	if (uj) {
		lap = {};
		lap.typeID = APIWind_WorksheetID;
		const GS::UniString nev (Szov (d, "nev").c_str (), CC_UTF8);
		GS::ucscpy (lap.name, nev.ToUStr (0, GS::Min (nev.GetLength (), (USize) API_UniLongNameLen - 1)));
		const std::string jelzet = Szov (d, "ref");
		GS::ucscpy (lap.ref, GS::UniString (jelzet.empty () || jelzet.size () > 8 ? "TR" : jelzet.c_str (), CC_UTF8).ToUStr ());
		const GSErrCode err = ACAPI_Database_NewDatabase (&lap);
		if (err != NoError)
			return Hiba ("#lap", err);
	}

	// az ablakot is átváltjuk: a sosem nyitott munkalap adatbázisa csak így érhető el biztosan
	API_WindowInfo ablak = {};
	ablak.typeID = APIWind_WorksheetID;
	ablak.databaseUnId = lap.databaseUnId;
	GSErrCode err = ACAPI_Window_ChangeWindow (&ablak);
	if (!EzAzAktualis (lap.databaseUnId))
		err = ACAPI_Database_ChangeCurrentDatabase (&lap);
	if (!EzAzAktualis (lap.databaseUnId)) {
		if (vanElozo)
			ACAPI_Database_ChangeCurrentDatabase (&elozo);
		return Hiba ("#valtas", err);
	}

	double leptek = Num (d, "lep", 250.0);
	// meglevo munkalapon is: a szovegek mm-merete csak a rajz sajat leptekeben jo
	if (leptek > 1.0 && leptek < 30000.0)
		ACAPI_Drawing_ChangeDrawingScale (&leptek);

	int db = 0, hiba = 0, torolt = 0;
	GSErrCode elsoHiba = NoError;
	err = ACAPI_CallUndoableCommand (GS::UniString ("PHN Asszisztens: ", CC_UTF8) + GS::UniString (Szov (d, "nev").c_str (), CC_UTF8), [&] () -> GSErrCode {
		if (!EzAzAktualis (lap.databaseUnId))
			return APIERR_BADDATABASE;
		const GS::Array<API_Guid> regi = Sajatok ();
		if (!regi.IsEmpty ()) {
			ACAPI_Grouping_Tool (regi, APITool_Unlock, nullptr);		// a zárolt (geodéziai) rajz csak így cserélhető
			const GSErrCode e = ACAPI_Element_Delete (regi);
			if (e != NoError)
				return e;
			torolt = (int) regi.GetSize ();
		}
		auto lista = [&] (const char* nev, GSErrCode (*fn) (const rapidjson::Value&, const Keszlet&)) {
			const rapidjson::Value* t = Tomb (d, nev);
			for (rapidjson::SizeType i = 0; t != nullptr && i < t->Size (); ++i) {
				const GSErrCode e = (*t)[i].IsObject () ? fn ((*t)[i], k) : APIERR_BADPARS;
				if (e == NoError)
					++db;
				else {
					++hiba;
					if (elsoHiba == NoError)
						elsoHiba = e;
				}
			}
		};
		lista ("k", Kitoltes);
		lista ("v", Vonal);
		lista ("t", Szoveg);
		if (Num (d, "zar", 0) > 0 && db > 0)
			ACAPI_Grouping_Tool (Sajatok (), APITool_Lock, nullptr);		// ha nem zárolható, a rajz attól még jó
		return db == 0 ? (elsoHiba != NoError ? elsoHiba : APIERR_GENERAL) : NoError;		// hiba esetén az előző rajz is megmarad
	});
	if (err != NoError)
		return Hiba ("#rajz", err);
	ACAPI_View_Zoom (nullptr);

	rapidjson::StringBuffer sb;
	rapidjson::Writer<rapidjson::StringBuffer> w (sb);
	w.StartObject ();
	w.Key ("lap");
	w.String (APIGuidToString (lap.databaseUnId.elemSetId).ToCStr ().Get ());
	w.Key ("uj");
	w.Bool (uj);
	w.Key ("db");
	w.Int (db);
	w.Key ("hiba");
	w.Int (hiba);
	w.Key ("kod");
	w.Int ((int) elsoHiba);
	w.Key ("torolt");
	w.Int (torolt);
	w.Key ("reteg");
	w.String (k.retegNev.c_str (), (rapidjson::SizeType) k.retegNev.size ());
	w.EndObject ();
	return GS::UniString (sb.GetString (), CC_UTF8);
}

// --- Környező épületek: egyszerű morph tömegek az alaprajzra ------------------------------------------------------------------------
// A Morph eszköz alapbeállítású fóliájára kerülnek; csak a saját, felhasználói adattal jelölt morphokat cseréli.

static const char* const TomegJel = "PHN-TOMEG";

static GSErrCode Jelol (const API_Guid& g, const char* jel)
{
	API_Elem_Head fej = {};
	fej.guid = g;
	API_ElementUserData u = {};
	const GSSize n = (GSSize) std::strlen (jel) + 1;
	u.dataVersion = 1;
	u.platformSign = GS::Act_Platform_Sign;
	u.dataHdl = BMhAllClear (n);
	if (u.dataHdl == nullptr)
		return APIERR_MEMFULL;
	std::memcpy (*u.dataHdl, jel, (size_t) n);
	const GSErrCode err = ACAPI_Element_SetUserData (&fej, &u);
	BMKillHandle (&u.dataHdl);
	return err;
}

static bool Jelolt (const API_Guid& g, const char* jel)
{
	API_Elem_Head fej = {};
	fej.guid = g;
	API_ElementUserData u = {};
	const GSErrCode err = ACAPI_Element_GetUserData (&fej, &u);
	const GSSize n = (GSSize) std::strlen (jel) + 1;
	const bool ez = err == NoError && u.dataHdl != nullptr && BMGetHandleSize (u.dataHdl) >= n && std::memcmp (*u.dataHdl, jel, (size_t) n) == 0;
	if (u.dataHdl != nullptr)
		BMKillHandle (&u.dataHdl);
	return ez;
}

// Test a csúcsokból és a lapokból; a közös él mindkét lapban ugyanaz, ellentétes irányban
static bool TestEpit (const rapidjson::Value& v, bool vanFelulet, API_AttributeIndex felulet, API_ElementMemo& memo)
{
	const rapidjson::Value* cs = Tomb (v, "cs");
	const rapidjson::Value* lap = Tomb (v, "lap");
	if (cs == nullptr || lap == nullptr || cs->Size () < 4 || lap->Size () < 4)
		return false;
	void* test = nullptr;
	if (ACAPI_Body_Create (nullptr, nullptr, &test) != NoError || test == nullptr)
		return false;
	bool ok = true;
	std::vector<UInt32> csucs;
	for (rapidjson::SizeType i = 0; ok && i < cs->Size (); ++i) {
		const rapidjson::Value& p = (*cs)[i];
		UInt32 ix = 0;
		ok = p.IsArray () && p.Size () == 3 && p[0u].IsNumber () && p[1u].IsNumber () && p[2u].IsNumber ();
		if (ok) {
			const API_Coord3D c = { p[0u].GetDouble (), p[1u].GetDouble (), p[2u].GetDouble () };
			ok = ACAPI_Body_AddVertex (test, c, ix) == NoError;
			csucs.push_back (ix);
		}
	}
	std::map<std::pair<UInt32, UInt32>, Int32> elek;
	API_OverriddenAttribute anyag = {};
	if (vanFelulet)
		anyag = felulet;
	for (rapidjson::SizeType i = 0; ok && i < lap->Size (); ++i) {
		const rapidjson::Value& l = (*lap)[i];
		ok = l.IsArray () && l.Size () >= 3;
		GS::Array<Int32> sor;
		for (rapidjson::SizeType j = 0; ok && j < l.Size (); ++j) {
			const rapidjson::Value& a = l[j];
			const rapidjson::Value& b = l[(j + 1) % l.Size ()];
			ok = a.IsUint () && b.IsUint () && a.GetUint () < csucs.size () && b.GetUint () < csucs.size ();
			if (!ok)
				break;
			const UInt32 x = csucs[a.GetUint ()], y = csucs[b.GetUint ()];
			const auto van = elek.find ({ y, x });
			if (van != elek.end ()) {
				sor.Push (-van->second);
				continue;
			}
			Int32 e = 0;
			ok = ACAPI_Body_AddEdge (test, x, y, e) == NoError;
			elek[{ x, y }] = e;
			sor.Push (e);
		}
		UInt32 ix = 0;
		ok = ok && ACAPI_Body_AddPolygon (test, sor, 0, anyag, ix) == NoError;
	}
	ok = ok && ACAPI_Body_Finish (test, &memo.morphBody, &memo.morphMaterialMapTable) == NoError;
	ACAPI_Body_Dispose (&test);
	return ok;
}

// --- Fólia a modellbe kerülő elemeknek ----------------------------------------------------------------------------------------

struct ValasztottReteg {
	API_AttributeIndex index;
	std::string nev;
	std::string helyett;		// a kért fólia, ha rejtett, zárolt vagy nincs meg
};

// A kért fólia; kérés nélkül a környezet fóliája (csak az épülettömegeknél), majd az eszköz alapbeállítása.
// Rejtett vagy zárolt fóliára nem készíthető elem, olyankor az Archicad saját fóliájára kerül: az mindig látszik.
static ValasztottReteg RetegValaszt (const std::string& kert, const API_AttributeIndex& alap, bool kornyezet)
{
	ValasztottReteg r = { APIApplicationLayerAttributeIndex, "", kert };
	int legjobb = 0;
	ACAPI_Attribute_EnumerateAttributesByType (API_LayerID, [&] (API_Attribute& a) {
		GS::UniString nev;
		API_Attribute b = {};
		b.header.typeID = API_LayerID;
		b.header.index = a.header.index;
		b.header.uniStringNamePtr = &nev;
		if (ACAPI_Attribute_Get (&b) != NoError)
			return;
		const bool jo = (b.header.flags & (APILay_Hidden | APILay_Locked)) == 0;
		int rang = b.header.index == APIApplicationLayerAttributeIndex ? 1 : 0;
		if (jo && !kert.empty () && Utf8 (nev) == kert)
			rang = 4;
		else if (jo && kert.empty () && kornyezet && (Tartalmaz (nev, "v\xC3\xA1rosi k\xC3\xB6rnyezet") || Tartalmaz (nev, "k\xC3\xB6rnyez\xC5\x91 \xC3\xA9p") || Tartalmaz (nev, "szomsz\xC3\xA9" "d")))
			rang = 3;
		else if (jo && kert.empty () && b.header.index == alap)
			rang = 2;
		if (rang > legjobb) {
			legjobb = rang;
			r.index = b.header.index;
			r.nev = Utf8 (nev);
		}
	});
	if (legjobb == 4)
		r.helyett.clear ();
	return r;
}

// A fóliák neve és állapota a választólistához: [{ n, r: rejtett, z: zárolt, a: az Archicad saját fóliája }]
GS::UniString Foliak ()
{
	rapidjson::StringBuffer sb;
	rapidjson::Writer<rapidjson::StringBuffer> w (sb);
	w.StartArray ();
	ACAPI_Attribute_EnumerateAttributesByType (API_LayerID, [&] (API_Attribute& a) {
		GS::UniString nev;
		API_Attribute b = {};
		b.header.typeID = API_LayerID;
		b.header.index = a.header.index;
		b.header.uniStringNamePtr = &nev;
		if (ACAPI_Attribute_Get (&b) != NoError)
			return;
		const std::string n = Utf8 (nev);
		w.StartObject ();
		w.Key ("n");
		w.String (n.c_str (), (rapidjson::SizeType) n.size ());
		w.Key ("r");
		w.Bool ((b.header.flags & APILay_Hidden) != 0);
		w.Key ("z");
		w.Bool ((b.header.flags & APILay_Locked) != 0);
		w.Key ("a");
		w.Bool (b.header.index == APIApplicationLayerAttributeIndex);
		w.EndObject ();
	});
	w.EndArray ();
	return GS::UniString (sb.GetString (), CC_UTF8);
}

// Az előző saját elemek törlése; ha egyben nem megy (rejtett vagy zárolt fólia), egyenként, és a maradékot megszámolja
static void RegiTorol (const GS::Array<API_Guid>& regi, int& torolt, int& maradt)
{
	if (regi.IsEmpty ())
		return;
	if (ACAPI_Element_Delete (regi) == NoError) {
		for (const API_Guid& g : regi) {
			API_Elem_Head fej = {};
			fej.guid = g;
			++(ACAPI_Element_GetHeader (&fej) == NoError ? maradt : torolt);
		}
		return;
	}
	for (const API_Guid& g : regi) {
		GS::Array<API_Guid> ez;
		ez.Push (g);
		++(ACAPI_Element_Delete (ez) == NoError ? torolt : maradt);
	}
}

GS::UniString Tomegek (const GS::UniString& param)
{
	const std::string s = Utf8 (param);
	const size_t jel = s.find ('\n');
	if (jel == std::string::npos)
		return GS::UniString ("#hibas");
	if (std::atoi (s.substr (0, jel).c_str ()) != Muleiras::ProjektSorszam ())
		return GS::UniString ("#masik_projekt");
	rapidjson::Document d;
	d.Parse (s.c_str () + jel + 1);
	const rapidjson::Value* l = !d.HasParseError () && d.IsObject () ? Tomb (d, "l") : nullptr;
	if (l == nullptr || l->Size () == 0)
		return GS::UniString ("#hibas");

	API_WindowInfo ablak = {};
	ablak.typeID = APIWind_FloorPlanID;
	const GSErrCode valt = ACAPI_Window_ChangeWindow (&ablak);
	API_DatabaseInfo most = {};
	if (ACAPI_Database_GetCurrentDatabase (&most) != NoError || most.typeID != APIWind_FloorPlanID)
		return Hiba ("#valtas", valt);

	API_Element alap = {};
	alap.header.type = API_MorphID;
	GSErrCode err = ACAPI_Element_GetDefaults (&alap, nullptr);
	if (err != NoError)
		return Hiba ("#rajz", err);
	const ValasztottReteg vr = RetegValaszt (Szov (d, "reteg"), alap.header.layer, true);
	alap.header.layer = vr.index;

	// fehér felület a meglévők közül; ha nincs, az építőanyagé marad
	bool vanFelulet = false;
	API_AttributeIndex felulet = {};
	ACAPI_Attribute_EnumerateAttributesByType (API_MaterialID, [&] (API_Attribute& a) {
		if (vanFelulet)
			return;
		GS::UniString nev;
		API_Attribute b = {};
		b.header.typeID = API_MaterialID;
		b.header.index = a.header.index;
		b.header.uniStringNamePtr = &nev;
		if (ACAPI_Attribute_Get (&b) == NoError && b.material.transpPc == 0 && b.material.texture.status == 0 && (Tartalmaz (nev, "feh\xC3\xA9r") || Tartalmaz (nev, "white"))) {
			felulet = a.header.index;
			vanFelulet = true;
		}
	});

	int db = 0, hiba = 0, torolt = 0, maradt = 0;
	GSErrCode elsoHiba = NoError;
	err = ACAPI_CallUndoableCommand (GS::UniString ("PHN Asszisztens: k\xC3\xB6rnyez\xC5\x91 \xC3\xA9p\xC3\xBCletek", CC_UTF8), [&] () -> GSErrCode {
		GS::Array<API_Guid> osszes, regi;
		ACAPI_Element_GetElemList (API_MorphID, &osszes);
		for (const API_Guid& g : osszes) {
			if (Jelolt (g, TomegJel))
				regi.Push (g);
		}
		RegiTorol (regi, torolt, maradt);
		for (rapidjson::SizeType i = 0; i < l->Size (); ++i) {
			API_Element e = alap;
			API_ElementMemo memo = {};
			GSErrCode h = (*l)[i].IsObject () && TestEpit ((*l)[i], vanFelulet, felulet, memo) ? NoError : APIERR_BADPARS;
			if (h == NoError) {
				for (double& t : e.morph.tranmat.tmx)
					t = 0.0;
				e.morph.tranmat.tmx[0] = e.morph.tranmat.tmx[5] = e.morph.tranmat.tmx[10] = 1.0;		// a csúcsok abszolút helyzetben vannak
				e.morph.bodyType = APIMorphBodyType_SolidBody;
				e.morph.edgeType = APIMorphEdgeType_HardVisibleEdge;
				if (vanFelulet)
					e.morph.material = felulet;
				h = ACAPI_Element_Create (&e, &memo);
				if (h == NoError) {
					h = Jelol (e.header.guid, TomegJel);
					if (h != NoError) {
						GS::Array<API_Guid> ez;
						ez.Push (e.header.guid);
						ACAPI_Element_Delete (ez);
					}
				}
			}
			ACAPI_DisposeElemMemoHdls (&memo);
			if (h == NoError)
				++db;
			else {
				++hiba;
				if (elsoHiba == NoError)
					elsoHiba = h;
			}
		}
		return db == 0 ? (elsoHiba != NoError ? elsoHiba : APIERR_GENERAL) : NoError;		// hiba esetén az előző tömegek is megmaradnak
	});
	if (err != NoError)
		return Hiba ("#rajz", err);

	rapidjson::StringBuffer sb;
	rapidjson::Writer<rapidjson::StringBuffer> w (sb);
	w.StartObject ();
	w.Key ("db");
	w.Int (db);
	w.Key ("torolt");
	w.Int (torolt);
	w.Key ("hiba");
	w.Int (hiba);
	w.Key ("kod");
	w.Int ((int) elsoHiba);
	w.Key ("maradt");			// rejtett vagy zárolt fólián lévő előző elem, amelyet az Archicad nem engedett törölni
	w.Int (maradt);
	w.Key ("reteg");
	w.String (vr.nev.c_str (), (rapidjson::SizeType) vr.nev.size ());
	w.Key ("helyett");
	w.String (vr.helyett.c_str (), (rapidjson::SizeType) vr.helyett.size ());
	w.EndObject ();
	return GS::UniString (sb.GetString (), CC_UTF8);
}

// --- Közműmérők, aknák: saját GDL-tárgy a beágyazott könyvtárban ------------------------------------------------------------

static const char* const KozmuJel = "PHN-KOZMU";
static const char* const KozmuTargyNev = "PHN Kozmu mero 1";

static bool Szakasz (decltype (API_LibPartSection::sectType) mi, const char* szov)
{
	API_LibPartSection s = {};
	s.sectType = mi;
	if (ACAPI_LibraryPart_NewSection (&s) != NoError)
		return false;
	const GSErrCode a = ACAPI_LibraryPart_WriteSection ((Int32) std::strlen (szov), szov);
	const GSErrCode b = ACAPI_LibraryPart_EndSection ();
	return a == NoError && b == NoError;
}

// A tárgy sorszáma a betöltött könyvtárakban; ha nincs, létrejön. Az A × B méret és a „mag” a magasság (aknánál a mélység)
static GSErrCode KozmuTargy (Int32& sorszam)
{
	const GS::UniString nev (KozmuTargyNev);
	API_LibPart van = {};
	van.typeID = APILib_ObjectID;
	GS::ucscpy (van.docu_UName, nev.ToUStr ());
	GSErrCode err = ACAPI_LibraryPart_Search (&van, false);
	delete van.location;
	if (err == NoError && van.index > 0 && !van.missingDef) {
		sorszam = van.index;
		return NoError;
	}

	GS::Array<API_LibraryInfo> konyvtarak;
	Int32 beagyazott = -1;
	err = ACAPI_LibraryManagement_GetLibraries (&konyvtarak, &beagyazott);
	if (err != NoError || beagyazott < 0)
		return err != NoError ? err : APIERR_GENERAL;
	IO::Location hely = konyvtarak[(UIndex) beagyazott].location;

	API_LibPart uj = {};
	uj.typeID = APILib_ObjectID;
	uj.isTemplate = false;
	uj.isPlaceable = true;
	uj.location = &hely;
	GS::ucscpy (uj.docu_UName, nev.ToUStr ());
	const GS::UnID szulo = BL::BuiltInLibraryMainGuidContainer::GetInstance ().GetUnIDWithNullRevGuid (BL::BuiltInLibPartID::ModelElementLibPartID);
	CHCopyC (szulo.ToUniString ().ToCStr (), uj.parentUnID);
	err = ACAPI_LibraryPart_Create (&uj);
	if (err != NoError)
		return err;

	bool ok = Szakasz (API_SectComText, "PHN Asszisztens: kozmu mero, akna");
	ok = Szakasz (API_Sect3DScript,
		"IF tipus <= 3 THEN\r\n"
		"  ADDZ -mag\r\n"
		"  IF tipus = 1 THEN\r\n"
		"    ADD -A / 2, -B / 2, 0\r\n"
		"    BLOCK A, B, mag\r\n"
		"    DEL 1\r\n"
		"  ELSE\r\n"
		"    CYLIND mag, A / 2\r\n"
		"  ENDIF\r\n"
		"  DEL 1\r\n"
		"  CYLIND 0.03, 0.3\r\n"
		"ELSE\r\n"
		"  ADD -A / 2, -B / 2, 0\r\n"
		"  IF tipus = 7 THEN\r\n"
		"    BLOCK A, B, 0.02\r\n"
		"  ELSE\r\n"
		"    BLOCK A, B, mag\r\n"
		"  ENDIF\r\n"
		"  DEL 1\r\n"
		"ENDIF\r\n"
		"END\r\n") && ok;
	ok = Szakasz (API_Sect2DScript,
		"HOTSPOT2 0, 0\r\n"
		"IF tipus = 2 OR tipus = 3 THEN\r\n"
		"  CIRCLE2 0, 0, A / 2\r\n"
		"  LINE2 -A / 2, 0, A / 2, 0\r\n"
		"  LINE2 0, -B / 2, 0, B / 2\r\n"
		"ELSE\r\n"
		"  RECT2 -A / 2, -B / 2, A / 2, B / 2\r\n"
		"  IF tipus = 1 THEN\r\n"
		"    LINE2 -A / 2, -B / 2, A / 2, B / 2\r\n"
		"    LINE2 -A / 2, B / 2, A / 2, -B / 2\r\n"
		"  ENDIF\r\n"
		"  HOTSPOT2 -A / 2, -B / 2\r\n"
		"  HOTSPOT2 A / 2, -B / 2\r\n"
		"  HOTSPOT2 A / 2, B / 2\r\n"
		"  HOTSPOT2 -A / 2, B / 2\r\n"
		"ENDIF\r\n"
		"sug = 2.4 * GLOB_SCALE / 1000\r\n"
		"kp = B / 2 + 2.4 * sug\r\n"
		"LINE2 0, B / 2, 0, kp - sug\r\n"
		"CIRCLE2 0, kp, sug\r\n"
		"ADD2 0, kp\r\n"
		"ROT2 -SYMB_ROTANGLE\r\n"
		"DEFINE STYLE \"km\" \"Arial\", 2.2, 5, 1\r\n"
		"SET STYLE \"km\"\r\n"
		"TEXT2 0, 0, jel\r\n"
		"DEL 2\r\n"
		"END\r\n") && ok;
	ok = Szakasz (API_SectVLScript,
		"VALUES \"tipus\" 1, 2, 3, 4, 5, 6, 7\r\n"
		"VALUES \"mag\" RANGE (0, 10]\r\n") && ok;

	API_AddParType** par = reinterpret_cast<API_AddParType**> (BMAllocateHandle (3 * sizeof (API_AddParType), ALLOCATE_CLEAR, 0));
	GSHandle szakasz = nullptr;
	if (par != nullptr) {
		API_AddParType* p = &(*par)[0];
		p->typeID = APIParT_Integer;
		CHTruncate ("tipus", p->name, sizeof (p->name));
		GS::ucscpy (p->uDescname, GS::UniString ("Fajta: 1 v\xC3\xADzm\xC3\xA9r\xC5\x91, 2 szennyv\xC3\xADz, 3 csapad\xC3\xA9k, 4 villany, 5 g\xC3\xA1z, 6 h\xC3\xADrk\xC3\xB6zl\xC3\xA9s, 7 h\xC5\x91k\xC3\xB6zpont", CC_UTF8).ToUStr ());
		p->value.real = 1;
		p = &(*par)[1];
		p->typeID = APIParT_CString;
		CHTruncate ("jel", p->name, sizeof (p->name));
		GS::ucscpy (p->uDescname, GS::UniString ("Jel a k\xC3\xB6rben", CC_UTF8).ToUStr ());
		GS::ucscpy (p->value.uStr, GS::UniString ("V").ToUStr ());
		p = &(*par)[2];
		p->typeID = APIParT_Length;
		CHTruncate ("mag", p->name, sizeof (p->name));
		GS::ucscpy (p->uDescname, GS::UniString ("Magass\xC3\xA1g, akn\xC3\xA1n\xC3\xA1l m\xC3\xA9lys\xC3\xA9g", CC_UTF8).ToUStr ());
		p->value.real = 1.6;
		double a = 1.0, b = 1.0;
		API_LibPartSection s = {};
		s.sectType = API_SectParamDef;
		GSErrCode e = ACAPI_LibraryPart_GetSect_ParamDef (&uj, par, &a, &b, nullptr, &szakasz);
		if (e == NoError) {
			API_LibPartDetails reszlet = {};
			reszlet.object.autoHotspot = false;
			ACAPI_LibraryPart_SetDetails_ParamDef (&uj, szakasz, &reszlet);
			e = ACAPI_LibraryPart_AddSection (&s, szakasz, nullptr);
		}
		ok = ok && e == NoError;
		if (szakasz != nullptr)
			BMKillHandle (&szakasz);
		BMKillHandle (reinterpret_cast<GSHandle*> (&par));
	} else {
		ok = false;
	}

	// a mentés mindenképp kell: ez zárja le a megkezdett tárgyat
	err = ACAPI_LibraryPart_Save (&uj);
	if (uj.location != nullptr && uj.location != &hely)
		delete uj.location;
	if (err != NoError)
		return err;
	if (!ok)
		return APIERR_GENERAL;

	API_LibPart kesz = {};
	kesz.typeID = APILib_ObjectID;
	GS::ucscpy (kesz.docu_UName, nev.ToUStr ());
	err = ACAPI_LibraryPart_Search (&kesz, false);
	delete kesz.location;
	sorszam = kesz.index;
	return err;
}

GS::UniString KozmuTargyak (const GS::UniString& param)
{
	const std::string s = Utf8 (param);
	const size_t jel = s.find ('\n');
	if (jel == std::string::npos)
		return GS::UniString ("#hibas");
	if (std::atoi (s.substr (0, jel).c_str ()) != Muleiras::ProjektSorszam ())
		return GS::UniString ("#masik_projekt");
	rapidjson::Document d;
	d.Parse (s.c_str () + jel + 1);
	const rapidjson::Value* l = !d.HasParseError () && d.IsObject () ? Tomb (d, "l") : nullptr;
	if (l == nullptr || l->Size () == 0 || l->Size () > 50)
		return GS::UniString ("#hibas");

	API_WindowInfo ablak = {};
	ablak.typeID = APIWind_FloorPlanID;
	const GSErrCode valt = ACAPI_Window_ChangeWindow (&ablak);
	API_DatabaseInfo most = {};
	if (ACAPI_Database_GetCurrentDatabase (&most) != NoError || most.typeID != APIWind_FloorPlanID)
		return Hiba ("#valtas", valt);

	API_Element alap = {};
	alap.header.type = API_ObjectID;
	GSErrCode err = ACAPI_Element_GetDefaults (&alap, nullptr);
	if (err != NoError)
		return Hiba ("#rajz", err);
	const ValasztottReteg vr = RetegValaszt (Szov (d, "reteg"), alap.header.layer, false);
	alap.header.layer = vr.index;

	Int32 targy = 0;
	err = KozmuTargy (targy);
	if (err != NoError || targy <= 0)
		return Hiba ("#konyvtar", err);

	std::map<short, double> szintek;
	API_StoryInfo si = {};
	if (ACAPI_ProjectSetting_GetStorySettings (&si) == NoError && si.data != nullptr) {
		for (short i = 0; i <= si.lastStory - si.firstStory; ++i)
			szintek[(*si.data)[i].index] = (*si.data)[i].level;
		BMKillHandle (reinterpret_cast<GSHandle*> (&si.data));
	}

	int db = 0, hiba = 0, torolt = 0, maradt = 0;
	GSErrCode elsoHiba = NoError;
	err = ACAPI_CallUndoableCommand (GS::UniString ("PHN Asszisztens: k\xC3\xB6zm\xC5\xB1vek", CC_UTF8), [&] () -> GSErrCode {
		GS::Array<API_Guid> osszes, regi;
		ACAPI_Element_GetElemList (API_ObjectID, &osszes);
		for (const API_Guid& g : osszes) {
			if (Jelolt (g, KozmuJel))
				regi.Push (g);
		}
		RegiTorol (regi, torolt, maradt);
		for (rapidjson::SizeType i = 0; i < l->Size (); ++i) {
			const rapidjson::Value& o = (*l)[i];
			if (!o.IsObject ()) {
				++hiba;
				continue;
			}
			API_Element e = alap;
			API_ElementMemo memo = {};
			const double z = Num (o, "z", 0.0);
			// a kinti tárgy a földszinten van, a benti a hozzá legközelebbi szinten
			short szint = szintek.count (0) != 0 || szintek.empty () ? (short) 0 : szintek.begin ()->first;
			if (Num (o, "bent", 0.0) > 0.5) {
				double legj = 1e9;
				for (const auto& q : szintek) {
					if (std::abs (q.second - z) < legj) {
						legj = std::abs (q.second - z);
						szint = q.first;
					}
				}
			}
			double a = 0.0, b = 0.0;
			Int32 n = 0;
			GSErrCode h = ACAPI_LibraryPart_GetParams (targy, &a, &b, &n, &memo.params);
			if (h == NoError && memo.params != nullptr) {
				for (Int32 j = 0; j < n; ++j) {
					API_AddParType& p = (*memo.params)[j];
					if (std::strcmp (p.name, "tipus") == 0)
						p.value.real = Num (o, "t", 1.0);
					else if (std::strcmp (p.name, "mag") == 0)
						p.value.real = Num (o, "h", 1.6);
					else if (std::strcmp (p.name, "jel") == 0)
						GS::ucscpy (p.value.uStr, GS::UniString (Szov (o, "jel").substr (0, 6).c_str (), CC_UTF8).ToUStr ());
				}
				e.header.floorInd = szint;
				e.object.libInd = targy;
				e.object.pos.x = Num (o, "x", 0.0);
				e.object.pos.y = Num (o, "y", 0.0);
				e.object.level = z - (szintek.count (szint) != 0 ? szintek[szint] : 0.0);
				e.object.angle = Num (o, "f", 0.0);
				e.object.xRatio = Num (o, "a", 1.0);
				e.object.yRatio = Num (o, "b", 1.0);
				e.object.reflected = false;
				h = ACAPI_Element_Create (&e, &memo);
				if (h == NoError) {
					h = Jelol (e.header.guid, KozmuJel);
					if (h != NoError) {
						GS::Array<API_Guid> ez;
						ez.Push (e.header.guid);
						ACAPI_Element_Delete (ez);
					}
				}
			}
			ACAPI_DisposeElemMemoHdls (&memo);
			if (h == NoError)
				++db;
			else {
				++hiba;
				if (elsoHiba == NoError)
					elsoHiba = h;
			}
		}
		return db == 0 ? (elsoHiba != NoError ? elsoHiba : APIERR_GENERAL) : NoError;		// hiba esetén az előző tárgyak is megmaradnak
	});
	if (err != NoError)
		return Hiba ("#rajz", err);

	rapidjson::StringBuffer sb;
	rapidjson::Writer<rapidjson::StringBuffer> w (sb);
	w.StartObject ();
	w.Key ("db");
	w.Int (db);
	w.Key ("torolt");
	w.Int (torolt);
	w.Key ("hiba");
	w.Int (hiba);
	w.Key ("kod");
	w.Int ((int) elsoHiba);
	w.Key ("maradt");			// rejtett vagy zárolt fólián lévő előző elem, amelyet az Archicad nem engedett törölni
	w.Int (maradt);
	w.Key ("reteg");
	w.String (vr.nev.c_str (), (rapidjson::SizeType) vr.nev.size ());
	w.Key ("helyett");
	w.String (vr.helyett.c_str (), (rapidjson::SizeType) vr.helyett.size ());
	w.EndObject ();
	return GS::UniString (sb.GetString (), CC_UTF8);
}

}
