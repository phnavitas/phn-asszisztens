#include "TerepRajz.hpp"
#include "Muleiras.hpp"

#include <algorithm>
#include <cstdlib>
#include <cstring>
#include <string>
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

}
