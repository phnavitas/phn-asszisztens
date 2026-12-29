#include "Tervlap.hpp"
#include "Muleiras.hpp"
#include "TerepRajz.hpp"

#include <algorithm>
#include <cmath>
#include <cstdlib>
#include <string>
#include <utility>
#include <vector>

#include "document.h"
#include "writer.h"
#include "stringbuffer.h"

namespace Tervlap {

typedef rapidjson::Writer<rapidjson::StringBuffer> Iro;

static const char* const LapJel = "PHN-LAP";

static std::string Utf8 (const GS::UniString& u)
{
	return std::string (u.ToCStr (CC_UTF8).Get ());
}

static GS::UniString Hiba (const char* kod, GSErrCode err)
{
	return GS::UniString (kod) + GS::UniString ("|") + GS::ValueToUniString ((Int32) err);
}

static double Num (const rapidjson::Value& v, const char* nev, double alap)
{
	const auto it = v.FindMember (nev);
	return it != v.MemberEnd () && it->value.IsNumber () ? it->value.GetDouble () : alap;
}

static GS::UniString Szov (const rapidjson::Value& v, const char* nev)
{
	const auto it = v.FindMember (nev);
	return it != v.MemberEnd () && it->value.IsString () ? GS::UniString (it->value.GetString (), CC_UTF8) : GS::UniString ();
}

static API_Guid Azon (const rapidjson::Value& v, const char* nev)
{
	const GS::UniString s = Szov (v, nev);
	return s.IsEmpty () ? APINULLGuid : APIGuidFromString (s.ToCStr ().Get ());
}

static void Mezo (Iro& w, const char* nev, const std::string& v)
{
	w.Key (nev);
	w.String (v.c_str (), (rapidjson::SizeType) v.size ());
}

static std::string GuidSzoveg (const API_Guid& g)
{
	return std::string (APIGuidToString (g).ToCStr ().Get ());
}

template<size_t N>
static void NevBe (GS::uchar_t (&hova)[N], const GS::UniString& nev)
{
	const GS::UniString n = nev.GetLength () < (USize) N ? nev : nev.GetSubstring (0, (USize) N - 1);
	GS::ucscpy (hova, n.ToUStr ());
}

// --- Navigátor ------------------------------------------------------------------------------------------------------------------

static bool Gyoker (API_NavigatorMapID terkep, API_NavigatorItem& gy)
{
	API_NavigatorSet k = {};
	k.mapId = terkep;
	if (ACAPI_Navigator_GetNavigatorSet (&k) != NoError)
		return false;
	gy = {};
	gy.guid = k.rootGuid;
	gy.mapId = terkep;
	return true;
}

// fn (elem, szülő, szint); ha igazat ad, a bejárás megáll
template<typename F>
static bool Bejar (API_NavigatorItem& szulo, int szint, const F& fn)
{
	GS::Array<API_NavigatorItem> gyerekek;
	if (szint > 12 || ACAPI_Navigator_GetNavigatorChildrenItems (&szulo, &gyerekek) != NoError)
		return false;
	for (API_NavigatorItem& gy : gyerekek) {
		gy.mapId = szulo.mapId;
		if (fn (gy, szulo, szint))
			return true;
		if (gy.itemType != API_DrawingNavItem && Bejar (gy, szint + 1, fn))
			return true;
	}
	return false;
}

static bool Keres (API_NavigatorMapID terkep, const API_Guid& g, API_NavigatorItem& ki)
{
	API_NavigatorItem gy = {};
	if (g == APINULLGuid || !Gyoker (terkep, gy))
		return false;
	return Bejar (gy, 0, [&] (const API_NavigatorItem& e, const API_NavigatorItem&, int) {
		if (e.guid != g)
			return false;
		ki = e;
		return true;
	});
}

static GS::UniString ElemNev (const API_NavigatorItem& e)
{
	return GS::UniString (e.uAutoTextedName[0] != 0 ? e.uAutoTextedName : e.uName);
}

// --- Adatbázisok ----------------------------------------------------------------------------------------------------------------

static bool LapAdat (API_WindowTypeID tipus, const API_Guid& g, API_DatabaseInfo& ki)
{
	if (g == APINULLGuid)
		return false;
	GS::Array<API_DatabaseUnId> l;
	const GSErrCode err = tipus == APIWind_MasterLayoutID ? ACAPI_Database_GetMasterLayoutDatabases (nullptr, &l) : ACAPI_Database_GetLayoutDatabases (nullptr, &l);
	if (err != NoError)
		return false;
	for (const API_DatabaseUnId& d : l) {
		if (d.elemSetId != g)
			continue;
		ki = {};
		ki.typeID = tipus;
		ki.databaseUnId = d;
		return ACAPI_Window_GetDatabaseInfo (&ki) == NoError;
	}
	return false;
}

static bool Meret (const API_DatabaseUnId& d, API_LayoutInfo& ki)
{
	ki = {};
	API_DatabaseUnId az = d;
	const GSErrCode err = ACAPI_Navigator_GetLayoutSets (&ki, &az);
	delete ki.customData;
	ki.customData = nullptr;
	return err == NoError;
}

static bool Atvalt (const API_DatabaseInfo& hova)
{
	API_DatabaseInfo d = hova;
	if (ACAPI_Database_ChangeCurrentDatabase (&d) != NoError)
		return false;
	API_DatabaseInfo most = {};
	return ACAPI_Database_GetCurrentDatabase (&most) == NoError && most.databaseUnId.elemSetId == hova.databaseUnId.elemSetId;
}

struct Doboz { double x0, y0, x1, y1; bool jo; };

// Az elem befoglalója a lapon; a kivágott rajznál a látható rész
static Doboz Befoglalo (const API_Element& e)
{
	Doboz b = { 0.0, 0.0, 0.0, 0.0, false };
	if (e.header.type.typeID == API_DrawingID) {
		b = { e.drawing.bounds.xMin, e.drawing.bounds.yMin, e.drawing.bounds.xMax, e.drawing.bounds.yMax, true };
		if (e.drawing.isCutWithFrame) {
			API_ElementMemo memo = {};
			if (ACAPI_Element_GetMemo (e.header.guid, &memo, APIMemoMask_Polygon) == NoError && memo.coords != nullptr && e.drawing.poly.nCoords > 2) {
				b = { 1e9, 1e9, -1e9, -1e9, true };
				for (Int32 i = 1; i <= e.drawing.poly.nCoords; ++i) {
					const API_Coord& c = (*memo.coords)[i];
					b.x0 = std::min (b.x0, c.x);
					b.y0 = std::min (b.y0, c.y);
					b.x1 = std::max (b.x1, c.x);
					b.y1 = std::max (b.y1, c.y);
				}
			}
			ACAPI_DisposeElemMemoHdls (&memo);
		}
		return b;
	}
	API_Box3D d = {};
	if (ACAPI_Element_CalcBounds (&e.header, &d) == NoError)
		b = { d.xMin, d.yMin, d.xMax, d.yMax, true };
	return b;
}

// --- Mesterlapok, alcsoportok, tervlapok ----------------------------------------------------------------------------------------

struct MesterSor { API_DatabaseInfo db; std::string nev; };
struct FaSor { std::string id, szulo, nev, el; int szint, n; };

GS::UniString Mesterek (const GS::UniString& param)
{
	if (std::atoi (Utf8 (param).c_str ()) != Muleiras::ProjektSorszam ())
		return GS::UniString ("#masik_projekt");
	API_NavigatorItem gy = {};
	if (!Gyoker (API_LayoutMap, gy))
		return GS::UniString ("#lapterv");
	std::vector<MesterSor> mesterek;
	std::vector<FaSor> alcs, lapok;
	Bejar (gy, 0, [&] (const API_NavigatorItem& e, const API_NavigatorItem& szulo, int szint) {
		const std::string nev = Utf8 (ElemNev (e));
		if (e.itemType == API_MasterLayoutNavItem) {
			mesterek.push_back ({ e.db, nev });
		} else if (e.itemType == API_SubSetNavItem || e.itemType == API_LayoutNavItem) {
			API_NavigatorItem s = e;
			GS::Array<API_NavigatorItem> gyerek;
			ACAPI_Navigator_GetNavigatorChildrenItems (&s, &gyerek);
			const bool lap = e.itemType == API_LayoutNavItem;
			(lap ? lapok : alcs).push_back ({ GuidSzoveg (lap ? e.db.databaseUnId.elemSetId : e.guid), GuidSzoveg (szulo.guid), nev, Utf8 (GS::UniString (e.uiId, CC_UTF8)), szint, (int) gyerek.GetSize () });
		}
		return false;
	});

	API_DatabaseInfo eredeti = {};
	const bool van = ACAPI_Database_GetCurrentDatabase (&eredeti) == NoError;
	rapidjson::StringBuffer sb;
	Iro w (sb);
	w.StartObject ();
	w.Key ("m");
	w.StartArray ();
	for (const MesterSor& m : mesterek) {
		API_LayoutInfo l = {};
		if (!Meret (m.db.databaseUnId, l) || l.sizeX < 100.0 || l.sizeY < 100.0)
			continue;
		API_DatabaseInfo db = m.db;
		db.typeID = APIWind_MasterLayoutID;
		if (!Atvalt (db))
			continue;
		w.StartObject ();
		Mezo (w, "id", GuidSzoveg (m.db.databaseUnId.elemSetId));
		Mezo (w, "nev", m.nev);
		const std::pair<const char*, double> szamok[] = { { "w", l.sizeX }, { "h", l.sizeY }, { "bal", l.leftMargin }, { "also", l.bottomMargin }, { "jobb", l.rightMargin }, { "felso", l.topMargin } };
		for (const auto& s : szamok) {
			w.Key (s.first);
			w.Double (s.second);
		}
		w.Key ("f");
		w.StartArray ();
		GS::Array<API_Guid> elemek;
		ACAPI_Element_GetElemList (API_ZombieElemID, &elemek);
		int n = 0;
		for (const API_Guid& g : elemek) {
			API_Element e = {};
			e.header.guid = g;
			if (++n > 200 || ACAPI_Element_Get (&e) != NoError)
				continue;
			const Doboz b = Befoglalo (e);
			if (!b.jo || !std::isfinite (b.x0 + b.y0 + b.x1 + b.y1))
				continue;
			w.StartArray ();
			for (const double v : { b.x0, b.y0, b.x1, b.y1 })
				w.Double (std::round (v * 10000.0) / 10.0);
			w.EndArray ();
		}
		w.EndArray ();
		w.EndObject ();
	}
	w.EndArray ();
	for (int k = 0; k < 2; ++k) {
		w.Key (k == 0 ? "a" : "l");
		w.StartArray ();
		for (const FaSor& s : k == 0 ? alcs : lapok) {
			w.StartObject ();
			Mezo (w, "id", s.id);
			Mezo (w, "szulo", s.szulo);
			Mezo (w, "nev", s.nev);
			Mezo (w, "el", s.el);
			w.Key ("sz");
			w.Int (s.szint);
			w.Key ("n");
			w.Int (s.n);
			w.EndObject ();
		}
		w.EndArray ();
	}
	w.EndObject ();
	if (van)
		ACAPI_Database_ChangeCurrentDatabase (&eredeti);
	return GS::UniString (sb.GetString (), CC_UTF8);
}

// --- Mesterlap a kért hosszra: a tekercs mesterlapjának másolata, a jobb oldali pecséttel a lap szélére tolva --------------------

struct Masolat { API_Element e; API_ElementMemo memo; Doboz b; API_Coord pos; API_Guid uj; };

static GSErrCode MesterMasol (const API_DatabaseInfo& honnan, const API_DatabaseInfo& hova, double regiW, double ujW, bool& hianyos)
{
	if (!Atvalt (honnan))
		return APIERR_BADDATABASE;
	std::vector<Masolat> l;
	bool volt = true, ki = false;
	ACAPI_AutoText_GetAutoTextFlag (&volt);
	ACAPI_AutoText_ChangeAutoTextFlag (&ki);		// az automatikus szöveg kulcsa kell, nem az értéke
	GS::Array<API_Guid> elemek;
	ACAPI_Element_GetElemList (API_ZombieElemID, &elemek);
	for (const API_Guid& g : elemek) {
		Masolat m = {};
		m.e.header.guid = g;
		if (l.size () >= 200 || ACAPI_Element_Get (&m.e) != NoError) {
			hianyos = true;
			continue;
		}
		m.b = Befoglalo (m.e);
		if (m.e.header.type.typeID == API_DrawingID) {
			API_DrawingLinkInfo link = {};
			const GSErrCode h = ACAPI_Drawing_GetDrawingLink (&g, &link);
			const API_Guid nezet = link.linkGuid;
			const bool belso = h == NoError && link.linkTypeID == API_DrawingLink_InternalViewID && !link.viewDeleted;
			delete link.linkPath;
			if (link.viewPath != nullptr)
				BMKillPtr (&link.viewPath);
			// csak létező nézettel szabad rajzot létrehozni
			API_NavigatorItem forras = {};
			if (!belso || !(Keres (API_PublicViewMap, nezet, forras) || Keres (API_ProjectMap, nezet, forras)) || forras.itemType == API_FolderNavItem) {
				hianyos = true;
				continue;
			}
			m.e.drawing.drawingGuid = nezet;
			m.pos = m.e.drawing.pos;
			if (m.e.drawing.isCutWithFrame) {
				ACAPI_Element_GetMemo (g, &m.memo, APIMemoMask_Polygon);
				if (m.memo.coords == nullptr) {
					hianyos = true;
					continue;
				}
				// kivágott rajznál az Archicad a kivágás bal alsó sarkát levonja a helyből
				const double c = std::cos (m.e.drawing.angle), s = std::sin (m.e.drawing.angle), r = m.e.drawing.ratio;
				m.e.drawing.pos.x += r * (c * m.b.x0 - s * m.b.y0);
				m.e.drawing.pos.y += r * (s * m.b.x0 + c * m.b.y0);
			}
		} else {
			ACAPI_Element_GetMemo (g, &m.memo, APIMemoMask_All);
		}
		l.push_back (m);
	}
	ACAPI_AutoText_ChangeAutoTextFlag (&volt);

	GSErrCode err = Atvalt (hova) ? NoError : APIERR_BADDATABASE;
	if (err == NoError) {
		err = ACAPI_CallUndoableCommand (GS::UniString ("PHN Asszisztens: mesterlap"), [&] () -> GSErrCode {
			for (Masolat& m : l) {
				m.e.header.guid = APINULLGuid;
				m.e.header.groupGuid = APINULLGuid;
				if (ACAPI_Element_Create (&m.e, &m.memo) == NoError)
					m.uj = m.e.header.guid;
				else
					hianyos = true;
			}
			return NoError;
		});
	}
	if (err == NoError) {
		ACAPI_CallUndoableCommand (GS::UniString ("PHN Asszisztens: mesterlap"), [&] () -> GSErrCode {
			for (const Masolat& m : l) {
				if (m.uj == APINULLGuid || m.e.header.type.typeID != API_DrawingID)
					continue;
				API_Element e = {}, mask = {};
				e.header.guid = m.uj;
				if (ACAPI_Element_Get (&e) != NoError || (std::abs (e.drawing.pos.x - m.pos.x) < 1e-5 && std::abs (e.drawing.pos.y - m.pos.y) < 1e-5))
					continue;
				ACAPI_ELEMENT_MASK_CLEAR (mask);
				e.drawing.pos = m.pos;
				ACAPI_ELEMENT_MASK_SET (mask, API_DrawingType, pos);
				if (ACAPI_Element_Change (&e, &mask, nullptr, 0, true) != NoError)
					hianyos = true;
			}
			return NoError;
		});
		ACAPI_CallUndoableCommand (GS::UniString ("PHN Asszisztens: mesterlap"), [&] () -> GSErrCode {
			GS::Array<API_Neig> mozog;
			for (const Masolat& m : l) {
				if (m.uj != APINULLGuid && m.b.jo && (m.b.x0 + m.b.x1) / 2.0 > regiW / 2000.0)
					mozog.Push (API_Neig (m.uj));
			}
			if (mozog.IsEmpty ())
				return NoError;
			API_EditPars ep = {};
			ep.typeID = APIEdit_Drag;
			ep.endC.x = (ujW - regiW) / 1000.0;
			const GSErrCode h = ACAPI_Element_Edit (&mozog, ep);
			if (h != NoError)
				hianyos = true;
			return h;
		});
	}
	for (Masolat& m : l)
		ACAPI_DisposeElemMemoHdls (&m.memo);
	return err;
}

static GSErrCode MesterKell (const API_Guid& alapId, double w, double h, API_DatabaseInfo& ki, bool& hianyos)
{
	API_DatabaseInfo alap = {};
	API_LayoutInfo l = {};
	if (!LapAdat (APIWind_MasterLayoutID, alapId, alap) || !Meret (alap.databaseUnId, l))
		return APIERR_BADDATABASE;
	ki = alap;
	if (std::abs (l.sizeX - w) < 0.6 && std::abs (l.sizeY - h) < 0.6)
		return NoError;
	GS::UniString nev (alap.name);
	nev.Trim ();
	nev += GS::UniString (", ") + GS::ValueToUniString ((Int32) std::lround (w)) + GS::UniString (" mm");
	GS::Array<API_DatabaseUnId> mind;
	ACAPI_Database_GetMasterLayoutDatabases (nullptr, &mind);
	for (const API_DatabaseUnId& d : mind) {
		API_DatabaseInfo q = {};
		q.typeID = APIWind_MasterLayoutID;
		q.databaseUnId = d;
		API_LayoutInfo m = {};
		if (ACAPI_Window_GetDatabaseInfo (&q) == NoError && GS::UniString (q.name) == nev && Meret (d, m) && std::abs (m.sizeX - w) < 0.6 && std::abs (m.sizeY - h) < 0.6) {
			ki = q;
			return NoError;
		}
	}
	API_DatabaseInfo uj = {};
	uj.typeID = APIWind_MasterLayoutID;
	NevBe (uj.name, nev);
	GSErrCode err = ACAPI_Database_NewDatabase (&uj);
	if (err != NoError) {
		hianyos = true;
		return NoError;		// marad az eredeti mesterlap
	}
	API_LayoutInfo s = {};
	API_DatabaseUnId az = uj.databaseUnId;
	err = ACAPI_Navigator_GetLayoutSets (&s, &az);
	if (err == NoError) {
		s.sizeX = w;
		s.sizeY = h;
		s.leftMargin = l.leftMargin;
		s.rightMargin = l.rightMargin;
		s.topMargin = l.topMargin;
		s.bottomMargin = l.bottomMargin;
		s.showMasterBelow = l.showMasterBelow;
		err = ACAPI_Navigator_ChangeLayoutSets (&s, &az);
		delete s.customData;
	}
	API_DatabaseInfo hova = {};
	if (err == NoError && LapAdat (APIWind_MasterLayoutID, uj.databaseUnId.elemSetId, hova)) {
		if (MesterMasol (alap, hova, l.sizeX, w, hianyos) != NoError)
			hianyos = true;
		ki = hova;
	} else {
		hianyos = true;
	}
	return NoError;
}

// --- Nézet, alcsoport, tervlap ---------------------------------------------------------------------------------------------------

// A munkalap nézete a nézettérkép saját mappájában; a nézettérkép gyökerébe nem tesz (onnan később nem törölhető)
static GSErrCode NezetKell (const rapidjson::Value& d, const API_Guid& munkalap, API_Guid& mappa, API_Guid& nezet)
{
	API_NavigatorItem e = {}, gy = {};
	nezet = Azon (d, "nez");
	mappa = Azon (d, "mappa");
	const bool vanNezet = Keres (API_PublicViewMap, nezet, e) && e.itemType == API_WorksheetDrawingNavItem && e.db.databaseUnId.elemSetId == munkalap;
	const GS::UniString mappaNev = Szov (d, "mappaNev");
	if (!Keres (API_PublicViewMap, mappa, e) || e.itemType != API_FolderNavItem) {
		mappa = APINULLGuid;
		if (Gyoker (API_PublicViewMap, gy))
			Bejar (gy, 0, [&] (const API_NavigatorItem& q, const API_NavigatorItem&, int) {
				if (q.itemType != API_FolderNavItem || GS::UniString (q.uName) != mappaNev)
					return false;
				mappa = q.guid;
				return true;
			});
	}
	GSErrCode err = NoError;
	if (!vanNezet) {
		if (mappa == APINULLGuid) {
			API_NavigatorItem m = {};
			m.itemType = API_FolderNavItem;
			m.mapId = API_PublicViewMap;
			m.customName = true;
			NevBe (m.uName, mappaNev);
			err = ACAPI_Navigator_NewNavigatorView (&m, nullptr, nullptr, nullptr);
			if (err != NoError)
				return err;
			mappa = m.guid;
		}
		API_Guid forras = APINULLGuid;
		if (Gyoker (API_ProjectMap, gy))
			Bejar (gy, 0, [&] (const API_NavigatorItem& q, const API_NavigatorItem&, int) {
				if (q.itemType != API_WorksheetDrawingNavItem || q.db.databaseUnId.elemSetId != munkalap)
					return false;
				forras = q.guid;
				return true;
			});
		if (forras == APINULLGuid || mappa == APINULLGuid)
			return APIERR_BADID;
		nezet = APINULLGuid;
		err = ACAPI_Navigator_CloneProjectMapItemToViewMap (&forras, &mappa, &nezet);
		if (err != NoError)
			return err;
	}
	err = ACAPI_Navigator_GetNavigatorItem (&nezet, &e);
	if (err != NoError)
		return err;
	e.mapId = API_PublicViewMap;
	if (!vanNezet) {
		e.isIndependent = true;
		ACAPI_Navigator_ChangeNavigatorItem (&e);
	}
	// a nézet léptéke a rajzé; a nagyítást nem tárolja, mert az elcsúsztatná a rajzot a lapon
	API_NavigatorView v = {};
	if (ACAPI_Navigator_GetNavigatorView (&e, &v) == NoError) {
		const Int32 lep = (Int32) std::lround (Num (d, "lep", 100.0));
		if (!v.saveDScale || v.drawingScale != lep || v.saveZoom) {
			v.saveDScale = true;
			v.drawingScale = lep;
			v.saveZoom = false;
			ACAPI_Navigator_ChangeNavigatorView (&e, &v);
		}
	}
	delete v.layerStats;
	delete v.pens;
	if (v.modelViewOpt != nullptr) {
		ACAPI_FreeGDLModelViewOptionsPtr (&v.modelViewOpt->gdlOptions);
		BMKillPtr (reinterpret_cast<GSPtr*> (&v.modelViewOpt));
	}
	BMKillPtr (reinterpret_cast<GSPtr*> (&v.dimPrefs));
	return NoError;
}

static std::vector<API_Guid> Alcsoportok ()
{
	std::vector<API_Guid> l;
	API_NavigatorItem gy = {};
	if (Gyoker (API_LayoutMap, gy))
		Bejar (gy, 0, [&] (const API_NavigatorItem& q, const API_NavigatorItem&, int) {
			if (q.itemType == API_SubSetNavItem)
				l.push_back (q.guid);
			return false;
		});
	return l;
}

// Az új tervlapok saját alcsoportba kerülnek a tervfázis alcsoportja alá, saját előtaggal: KT-É-CS-01…
static API_Guid AlcsoportKell (const rapidjson::Value& d)
{
	API_NavigatorItem e = {};
	API_Guid g = Azon (d, "alcs");
	if (Keres (API_LayoutMap, g, e) && e.itemType == API_SubSetNavItem)
		return g;
	API_Guid szulo = Azon (d, "szulo");
	if (!Keres (API_LayoutMap, szulo, e) || e.itemType != API_SubSetNavItem)
		szulo = APINULLGuid;
	const GS::UniString nev = Szov (d, "alcsNev"), elotag = Szov (d, "elotag");
	API_NavigatorItem gy = {};
	g = APINULLGuid;
	if (Gyoker (API_LayoutMap, gy))
		Bejar (gy, 0, [&] (const API_NavigatorItem& q, const API_NavigatorItem& sz, int) {
			if (q.itemType != API_SubSetNavItem || GS::UniString (q.uName) != nev || (szulo != APINULLGuid && sz.guid != szulo))
				return false;
			g = q.guid;
			return true;
		});
	if (g != APINULLGuid)
		return g;
	API_SubSet s = {};
	if (ACAPI_Navigator_GetSubSetDefault (&s) != NoError)
		return szulo;
	NevBe (s.name, nev);
	NevBe (s.ownPrefix, elotag);
	s.addOwnPrefix = true;
	s.useUpperPrefix = false;
	s.customNumbering = false;
	s.continueNumbering = false;
	s.doNotInclude = false;
	s.numberingStyle = API_NS_01;
	s.startAt = 1;
	const std::vector<API_Guid> elotte = Alcsoportok ();
	if (ACAPI_Navigator_CreateSubSet (&s, szulo != APINULLGuid ? &szulo : nullptr) != NoError)
		return szulo;
	for (const API_Guid& q : Alcsoportok ()) {
		if (std::find (elotte.begin (), elotte.end (), q) == elotte.end ())
			return q;
	}
	return szulo;
}

static GSErrCode LapKell (const rapidjson::Value& d, const API_DatabaseInfo& mester, API_DatabaseInfo& lap, API_Guid& alcs, bool& uj)
{
	const GS::UniString nev = Szov (d, "nev");
	uj = !LapAdat (APIWind_LayoutID, Azon (d, "lap"), lap);
	if (!uj) {
		const bool masNev = Num (d, "atnevez", 0.0) > 0.5 && GS::UniString (lap.name) != nev;
		if (lap.masterLayoutUnId.elemSetId == mester.databaseUnId.elemSetId && !masNev)
			return NoError;
		lap.masterLayoutUnId = mester.databaseUnId;
		if (masNev)
			NevBe (lap.name, nev);
		return ACAPI_Database_ModifyDatabase (&lap);
	}
	alcs = AlcsoportKell (d);
	API_LayoutInfo l = {};
	if (!Meret (mester.databaseUnId, l))
		return APIERR_BADDATABASE;
	API_LayoutInfo s = {};
	NevBe (s.layoutName, nev);
	s.sizeX = l.sizeX;
	s.sizeY = l.sizeY;
	s.leftMargin = l.leftMargin;
	s.rightMargin = l.rightMargin;
	s.topMargin = l.topMargin;
	s.bottomMargin = l.bottomMargin;
	s.showMasterBelow = l.showMasterBelow;
	GS::Array<API_DatabaseUnId> elotte, utana;
	ACAPI_Database_GetLayoutDatabases (nullptr, &elotte);
	API_DatabaseUnId m = mester.databaseUnId;
	const GSErrCode err = ACAPI_Navigator_CreateLayout (&s, &m, alcs != APINULLGuid ? &alcs : nullptr);
	if (err != NoError)
		return err;
	ACAPI_Database_GetLayoutDatabases (nullptr, &utana);
	for (const API_DatabaseUnId& q : utana) {
		bool volt = false;
		for (const API_DatabaseUnId& r : elotte)
			volt = volt || r.elemSetId == q.elemSetId;
		if (!volt)
			return LapAdat (APIWind_LayoutID, q.elemSetId, lap) ? NoError : APIERR_BADDATABASE;
	}
	return APIERR_GENERAL;
}

// A munkalap rajza a lapra; a rajz befoglalójának bal alsó sarka (x, y), méterben
static GSErrCode RajzTesz (const API_Guid& nezet, double x, double y, bool& elcsuszott)
{
	GS::Array<API_Guid> rajzok, regi;
	ACAPI_Element_GetElemList (API_DrawingID, &rajzok);
	API_Guid meglevo = APINULLGuid;
	for (const API_Guid& g : rajzok) {
		if (!TerepRajz::Jelolt (g, LapJel))
			continue;
		API_DrawingLinkInfo link = {};
		const GSErrCode h = ACAPI_Drawing_GetDrawingLink (&g, &link);
		const bool ez = h == NoError && link.linkTypeID == API_DrawingLink_InternalViewID && link.linkGuid == nezet && meglevo == APINULLGuid;
		delete link.linkPath;
		if (link.viewPath != nullptr)
			BMKillPtr (&link.viewPath);
		if (ez)
			meglevo = g;
		else
			regi.Push (g);
	}
	GSErrCode err = NoError;
	if (meglevo == APINULLGuid || !regi.IsEmpty ()) {
		err = ACAPI_CallUndoableCommand (GS::UniString ("PHN Asszisztens: rajz a tervlapra"), [&] () -> GSErrCode {
			if (!regi.IsEmpty ())
				ACAPI_Element_Delete (regi);
			if (meglevo != APINULLGuid)
				return NoError;
			API_Element e = {};
			e.header.type = API_DrawingID;
			GSErrCode h = ACAPI_Element_GetDefaults (&e, nullptr);
			if (h != NoError)
				return h;
			e.drawing.drawingGuid = nezet;
			e.drawing.nameType = APIName_ViewOrSrcFileName;
			e.drawing.anchorPoint = APIAnc_MM;
			e.drawing.pos.x = x;
			e.drawing.pos.y = y;
			e.drawing.ratio = 1.0;
			e.drawing.angle = 0.0;
			e.drawing.isCutWithFrame = false;
			e.drawing.hasBorderLine = false;
			e.drawing.manualUpdate = false;
			e.drawing.poly.nSubPolys = 0;
			e.drawing.poly.nCoords = 0;
			e.drawing.poly.nArcs = 0;
			API_ElementMemo memo = {};
			h = ACAPI_Element_Create (&e, &memo);
			ACAPI_DisposeElemMemoHdls (&memo);
			if (h != NoError)
				return h;
			meglevo = e.header.guid;
			return TerepRajz::Jelol (meglevo, LapJel);
		});
		if (err != NoError)
			return err;
	}
	GS::Array<API_Guid> friss;
	friss.Push (meglevo);
	ACAPI_Drawing_Update_Drawings (friss);
	// a helye külön lépésben: a létrehozás után olvasott befoglalóból
	for (int kor = 0; kor < 2; ++kor) {
		API_Element e = {};
		e.header.guid = meglevo;
		err = ACAPI_Element_Get (&e);
		if (err != NoError)
			return err;
		const double dx = x - e.drawing.bounds.xMin, dy = y - e.drawing.bounds.yMin;
		elcsuszott = std::abs (dx) > 0.001 || std::abs (dy) > 0.001;
		if (std::abs (dx) < 0.00005 && std::abs (dy) < 0.00005)
			return NoError;
		ACAPI_CallUndoableCommand (GS::UniString ("PHN Asszisztens: rajz helye a tervlapon"), [&] () -> GSErrCode {
			if (kor == 0) {
				API_Element mask = {};
				ACAPI_ELEMENT_MASK_CLEAR (mask);
				e.drawing.pos.x += dx;
				e.drawing.pos.y += dy;
				ACAPI_ELEMENT_MASK_SET (mask, API_DrawingType, pos);
				return ACAPI_Element_Change (&e, &mask, nullptr, 0, true);
			}
			GS::Array<API_Neig> l;
			l.Push (API_Neig (meglevo));
			API_EditPars ep = {};
			ep.typeID = APIEdit_Drag;
			ep.endC.x = dx;
			ep.endC.y = dy;
			return ACAPI_Element_Edit (&l, ep);
		});
	}
	API_Element e = {};
	e.header.guid = meglevo;
	if (ACAPI_Element_Get (&e) == NoError)
		elcsuszott = std::abs (x - e.drawing.bounds.xMin) > 0.001 || std::abs (y - e.drawing.bounds.yMin) > 0.001;
	return NoError;
}

GS::UniString Tesz (const GS::UniString& param)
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
	API_DatabaseInfo eredeti = {};
	const bool van = ACAPI_Database_GetCurrentDatabase (&eredeti) == NoError;
	auto Vissza = [&] () {
		if (van)
			ACAPI_Database_ChangeCurrentDatabase (&eredeti);
	};

	API_Guid mappa = APINULLGuid, nezet = APINULLGuid, alcs = APINULLGuid;
	GSErrCode err = NezetKell (d, Azon (d, "ws"), mappa, nezet);
	if (err != NoError)
		return Hiba ("#nezet", err);

	bool hianyos = false, uj = false, elcsuszott = false;
	API_DatabaseInfo mester = {}, lap = {};
	err = MesterKell (Azon (d, "mester"), Num (d, "w", 420.0), Num (d, "h", 297.0), mester, hianyos);
	if (err == NoError)
		err = LapKell (d, mester, lap, alcs, uj);
	else {
		Vissza ();
		return Hiba ("#mester", err);
	}
	if (err != NoError) {
		Vissza ();
		return Hiba ("#lapterv", err);
	}
	if (!Atvalt (lap)) {
		Vissza ();
		return Hiba ("#lapterv", APIERR_BADDATABASE);
	}
	err = RajzTesz (nezet, Num (d, "x", 5.0) / 1000.0, Num (d, "y", 5.0) / 1000.0, elcsuszott);
	Vissza ();

	rapidjson::StringBuffer sb;
	Iro w (sb);
	w.StartObject ();
	Mezo (w, "lap", GuidSzoveg (lap.databaseUnId.elemSetId));
	Mezo (w, "nez", GuidSzoveg (nezet));
	Mezo (w, "mappa", mappa == APINULLGuid ? std::string () : GuidSzoveg (mappa));
	Mezo (w, "alcs", alcs == APINULLGuid ? std::string () : GuidSzoveg (alcs));
	w.Key ("uj");
	w.Bool (uj);
	Mezo (w, "figy", err != NoError ? "rajz" : hianyos ? "mester" : elcsuszott ? "hely" : "");
	w.Key ("kod");
	w.Int ((int) err);
	w.EndObject ();
	return GS::UniString (sb.GetString (), CC_UTF8);
}

}
