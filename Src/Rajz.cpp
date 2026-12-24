#include "Rajz.hpp"

#include <map>
#include <set>
#include <string>
#include <vector>

#include "document.h"
#include "writer.h"
#include "stringbuffer.h"

namespace Rajz {

typedef rapidjson::Writer<rapidjson::StringBuffer> Iro;

static const size_t LegtobbSzoveg = 1500;		// egy nézetből legfeljebb ennyi szöveg
static const size_t LegtobbKarakter = 1200;

static std::string Utf8 (const GS::UniString& u)
{
	return std::string (u.ToCStr (CC_UTF8).Get ());
}

static void Mezo (Iro& w, const char* nev, const std::string& v)
{
	w.Key (nev);
	w.String (v.c_str (), (rapidjson::SizeType) v.size ());
}

static void Egesz (Iro& w, const char* nev, int v)
{
	w.Key (nev);
	w.Int (v);
}

static void Lista (Iro& w, const char* nev, const std::set<std::string>& l)
{
	w.Key (nev);
	w.StartArray ();
	for (const std::string& s : l)
		w.String (s.c_str (), (rapidjson::SizeType) s.size ());
	w.EndArray ();
}

// UTF-8 betű közepén nem vágunk
static std::string Vag (std::string s)
{
	if (s.size () > LegtobbKarakter) {
		size_t h = LegtobbKarakter;
		while (h > 0 && ((unsigned char) s[h] & 0xC0) == 0x80)
			--h;
		s.resize (h);
	}
	for (char& c : s) {
		if (c == '\r')
			c = '\n';
	}
	return s;
}

// --- Szövegek --------------------------------------------------------------------------

static std::string SzovegTartalom (const API_Guid& g)
{
	API_ElementMemo memo = {};
	std::string s;
	if (ACAPI_Element_GetMemo (g, &memo, APIMemoMask_TextContentUni) == NoError && memo.textContent != nullptr) {
		const size_t n = (size_t) BMGetHandleSize (reinterpret_cast<GSHandle> (memo.textContent)) / sizeof (GS::uchar_t);
		const GS::uchar_t* u = reinterpret_cast<const GS::uchar_t*> (*memo.textContent);
		size_t h = 0;
		while (h < n && u[h] != 0)
			++h;
		s = Utf8 (GS::UniString (u, (USize) h));
	}
	ACAPI_DisposeElemMemoHdls (&memo);
	return Vag (s);
}

static std::set<std::string>* primSzovegek = nullptr;

static GSErrCode __ACENV_CALL PrimSzoveg (const API_PrimElement* prim, const void*, const void* par2, const void*)
{
	if (prim != nullptr && primSzovegek != nullptr && prim->header.typeID == API_PrimTextID && par2 != nullptr && primSzovegek->size () < LegtobbSzoveg) {
		const std::string s = Vag (Utf8 (GS::UniString (reinterpret_cast<const GS::uchar_t*> (par2))));
		if (!s.empty ())
			primSzovegek->insert (s);
	}
	return NoError;
}

// A könyvtári elemek (pecsét, északjel) és a feliratok kirajzolt szövegei
static void KirajzoltSzovegek (const API_Elem_Head& fej, std::set<std::string>& l)
{
	primSzovegek = &l;
	ACAPI_DrawingPrimitive_ShapePrims (fej, PrimSzoveg);
	primSzovegek = nullptr;
}

static std::string KonyvtariNev (Int32 index)
{
	API_LibPart lp = {};
	lp.index = index;
	std::string nev;
	if (ACAPI_LibraryPart_Get (&lp) == NoError)
		nev = Utf8 (GS::UniString (lp.docu_UName));
	delete lp.location;
	return nev;
}

// A tervlap vagy a mesterlap saját szövegei: a látható érték és az automatikus szöveg kulcsa is
static void LapSzovegei (const API_DatabaseInfo& lapDb, std::set<std::string>& szovegek, std::set<std::string>& kulcsok, std::set<std::string>& targyak)
{
	API_DatabaseInfo db = lapDb;
	if (ACAPI_Database_ChangeCurrentDatabase (&db) != NoError)
		return;
	GS::Array<API_Guid> lista;
	ACAPI_Element_GetElemList (API_TextID, &lista);
	bool eredeti = true;
	ACAPI_AutoText_GetAutoTextFlag (&eredeti);
	bool be = true;
	bool ki = false;
	for (const API_Guid& g : lista) {
		ACAPI_AutoText_ChangeAutoTextFlag (&be);
		const std::string latszo = SzovegTartalom (g);
		ACAPI_AutoText_ChangeAutoTextFlag (&ki);
		const std::string nyers = SzovegTartalom (g);
		if (!latszo.empty ())
			szovegek.insert (latszo);
		if (!nyers.empty () && nyers != latszo)
			kulcsok.insert (nyers);
	}
	ACAPI_AutoText_ChangeAutoTextFlag (&eredeti);

	lista.Clear ();
	ACAPI_Element_GetElemList (API_ObjectID, &lista);
	for (const API_Guid& g : lista) {
		API_Element e = {};
		e.header.guid = g;
		if (ACAPI_Element_Get (&e) != NoError)
			continue;
		targyak.insert (KonyvtariNev (e.object.libInd));
		KirajzoltSzovegek (e.header, szovegek);
	}

	// feliratok: az északjel, a jelmagyarázat gyakran felirat-elem
	lista.Clear ();
	ACAPI_Element_GetElemList (API_LabelID, &lista);
	for (const API_Guid& g : lista) {
		API_Element e = {};
		e.header.guid = g;
		if (ACAPI_Element_Get (&e) != NoError)
			continue;
		const std::string s = e.label.labelClass == APILblClass_Text ? SzovegTartalom (g) : std::string ();
		if (!s.empty ())
			szovegek.insert (s);
		if (e.label.labelClass == APILblClass_Symbol) {
			targyak.insert (KonyvtariNev (e.label.u.symbol.libInd));
			KirajzoltSzovegek (e.header, szovegek);
		}
	}
}

// --- Nézetek -----------------------------------------------------------------------------

static void RejtettFoliak (const GS::HashTable<API_AttributeIndex, API_LayerStat>* allapot, std::set<Int32>& rejtett)
{
	if (allapot == nullptr)
		return;
	for (const auto& par : *allapot) {
#ifdef ServerMainVers_2800
		const API_AttributeIndex& index = par.key;
		const API_LayerStat& st = par.value;
#else
		const API_AttributeIndex& index = *par.key;
		const API_LayerStat& st = *par.value;
#endif
		if ((st.lFlags & APILay_Hidden) != 0)
			rejtett.insert (index.ToInt32_Deprecated ());
	}
}

struct Metszojel { std::string jel; std::string nev; double dx; double dy; };

static std::set<std::string> ismert;		// az oldal által már megkapott nézetek

struct Forras {
	std::string						nev;
	std::string						foliak;
	int								tipus = 0;
	int								szint = 0;
	bool							olvashato = false;
	std::map<std::string, int>		db;
	std::set<std::string>			szovegek;
	std::map<std::string, int>		targyak;
	std::vector<Metszojel>			jelek;
	int								zonaNevNelkul = 0;
};

static void Jel (const API_Guid& g, const API_SectionSegment& s, Forras& f)
{
	Metszojel j = { Utf8 (GS::UniString (s.cutPlIdStr)), Utf8 (GS::UniString (s.cutPlName)), 0.0, 0.0 };
	API_ElementMemo memo = {};
	if (ACAPI_Element_GetMemo (g, &memo, APIMemoMask_All) == NoError && memo.sectionSegmentMainCoords != nullptr) {
		const size_t n = (size_t) BMGetPtrSize (reinterpret_cast<GSPtr> (memo.sectionSegmentMainCoords)) / sizeof (API_Coord);
		if (n >= 2) {
			j.dx = memo.sectionSegmentMainCoords[n - 1].x - memo.sectionSegmentMainCoords[0].x;
			j.dy = memo.sectionSegmentMainCoords[n - 1].y - memo.sectionSegmentMainCoords[0].y;
		}
	}
	ACAPI_DisposeElemMemoHdls (&memo);
	f.jelek.push_back (j);
}

static void NezetOlvasas (API_NavigatorItem& elem, Forras& f)
{
	std::set<Int32> rejtett;
	API_NavigatorView nezet = {};
	if (ACAPI_Navigator_GetNavigatorView (&elem, &nezet) == NoError) {
		if (nezet.saveLaySet && nezet.layerCombination[0] != 0) {
			f.foliak = Utf8 (GS::UniString (nezet.layerCombination, CC_UTF8));
			GS::UniString nev (nezet.layerCombination, CC_UTF8);
			API_Attribute a = {};
			a.header.typeID = API_LayerCombID;
			a.header.uniStringNamePtr = &nev;
			if (ACAPI_Attribute_Search (&a.header) == NoError) {
				API_AttributeDef def = {};
				if (ACAPI_Attribute_GetDef (API_LayerCombID, a.header.index, &def) == NoError)
					RejtettFoliak (def.layer_statItems, rejtett);
				ACAPI_DisposeAttrDefsHdls (&def);
			}
		} else if (nezet.saveLaySet) {
			RejtettFoliak (nezet.layerStats, rejtett);
		}
	}
	delete nezet.layerStats;
	delete nezet.modelViewOpt;
	delete nezet.dimPrefs;

	API_DatabaseInfo db = elem.db;
	if (ACAPI_Database_ChangeCurrentDatabase (&db) != NoError)
		return;
	const bool alaprajz = db.typeID == APIWind_FloorPlanID;
	const bool elemes = alaprajz || db.typeID == APIWind_SectionID || db.typeID == APIWind_ElevationID || db.typeID == APIWind_InteriorElevationID || db.typeID == APIWind_DetailID || db.typeID == APIWind_WorksheetID || db.typeID == APIWind_DocumentFrom3DID;
	if (!elemes)
		return;
	f.olvashato = true;

	static const struct { const char* nev; API_ElemTypeID tipus; } tipusok[] = {
		{ "meret", API_DimensionID }, { "szintkota", API_LevelDimensionID }, { "sugar", API_RadialDimensionID }, { "szog", API_AngleDimensionID },
		{ "szoveg", API_TextID }, { "felirat", API_LabelID }, { "zona", API_ZoneID }, { "targy", API_ObjectID }, { "ajto", API_DoorID }, { "ablak", API_WindowID },
		{ "lepcso", API_StairID }, { "metszet", API_CutPlaneID }
	};
	for (const auto& t : tipusok) {
		GS::Array<API_Guid> lista;
		ACAPI_Element_GetElemList (t.tipus, &lista);
		int db1 = 0;
		for (const API_Guid& g : lista) {
			API_Element e = {};
			e.header.guid = g;
			if (ACAPI_Element_Get (&e) != NoError || rejtett.count (e.header.layer.ToInt32_Deprecated ()) != 0)
				continue;
			const bool jel = t.tipus == API_CutPlaneID;
			if (alaprajz && !jel && e.header.floorInd != elem.floorNum)
				continue;
			if (alaprajz && t.tipus == API_CutPlaneID && e.cutPlane.cutPlShow == APICutPl_ShowOnOneStory && e.cutPlane.storyToShowOn != elem.floorNum)
				continue;
			++db1;
			if (t.tipus == API_TextID && f.szovegek.size () < LegtobbSzoveg) {
				const std::string s = SzovegTartalom (g);
				if (!s.empty ())
					f.szovegek.insert (s);
			} else if (t.tipus == API_LabelID && f.szovegek.size () < LegtobbSzoveg) {
				const std::string s = e.label.labelClass == APILblClass_Text ? SzovegTartalom (g) : std::string ();
				if (!s.empty ()) {
					f.szovegek.insert (s);
				} else {
					if (e.label.labelClass == APILblClass_Symbol)
						++f.targyak[KonyvtariNev (e.label.u.symbol.libInd)];
					if (db1 <= 200)
						KirajzoltSzovegek (e.header, f.szovegek);
				}
			} else if (t.tipus == API_DimensionID && e.dimension.dimAppear == APIApp_Elev) {
				++f.db["magassag"];			// metszeten, homlokzaton a magassági kóta méretvonal-elem
			} else if (t.tipus == API_ZoneID) {
				const std::string nev = Utf8 (GS::UniString (e.zone.roomName));
				if (nev.empty ())
					++f.zonaNevNelkul;
			} else if (t.tipus == API_ObjectID) {
				++f.targyak[KonyvtariNev (e.object.libInd)];
			} else if (t.tipus == API_CutPlaneID) {
				Jel (g, e.cutPlane.segment, f);
			}
		}
		f.db[t.nev] = db1;
	}
}

static const char* HivatkozasNev (API_DrawingLinkTypeID t)
{
	switch (t) {
		case API_DrawingLink_InternalViewID:	return "belso";
		case API_DrawingLink_ExternalViewID:	return "kulso";
		case API_DrawingLink_DXF_DWGID:			return "dwg";
		case API_DrawingLink_PDFID:				return "pdf";
		case API_DrawingLink_ImageID:			return "kep";
		case API_DrawingLink_InfoID:			return "megszakadt";
		default:								return "egyeb";
	}
}

// Az egy lapon (vagy mesterlapon) elhelyezett rajzok és a mögöttük lévő nézetek
static void RajzokIr (Iro& w, const API_DatabaseInfo& lapDb, std::map<std::string, Forras>& forrasok)
{
	w.Key ("rajzok");
	w.StartArray ();
	API_DatabaseInfo db = lapDb;
	GS::Array<API_Guid> rajzok;
	if (ACAPI_Database_ChangeCurrentDatabase (&db) == NoError)
		ACAPI_Element_GetElemList (API_DrawingID, &rajzok);
	for (const API_Guid& g : rajzok) {
		db = lapDb;
		if (ACAPI_Database_ChangeCurrentDatabase (&db) != NoError)
			break;
		API_Element e = {};
		e.header.guid = g;
		if (ACAPI_Element_Get (&e) != NoError)
			continue;
		API_DrawingLinkInfo link = {};
		const GSErrCode err = ACAPI_Drawing_GetDrawingLink (&g, &link);
		const API_Guid nezet = link.linkGuid;
		delete link.linkPath;
		if (link.viewPath != nullptr)
			BMKillPtr (&link.viewPath);

		w.StartObject ();
		Mezo (w, "nev", Utf8 (GS::UniString (link.name, CC_UTF8)));
		w.Key ("m");
		w.Double (e.drawing.drawingScale);
		w.Key ("arany");
		w.Double (e.drawing.ratio);
		w.Key ("t");
		w.Double ((e.drawing.bounds.xMax - e.drawing.bounds.xMin) * (e.drawing.bounds.yMax - e.drawing.bounds.yMin));
		Mezo (w, "hiv", err == NoError ? HivatkozasNev (link.linkTypeID) : "egyeb");
		Egesz (w, "tipus", (int) link.viewType);
		w.Key ("torolt");
		w.Bool (err == NoError && link.viewDeleted);
		if (err == NoError && nezet != APINULLGuid && link.linkTypeID == API_DrawingLink_InternalViewID) {
			const std::string az = Utf8 (APIGuidToString (nezet));
			if (forrasok.count (az) == 0 && ismert.count (az) == 0) {
				Forras& f = forrasok[az];
				f.tipus = (int) link.viewType;
				API_NavigatorItem elem = {};
				if (ACAPI_Navigator_GetNavigatorItem (&nezet, &elem) == NoError) {
					f.nev = Utf8 (GS::UniString (elem.uAutoTextedName[0] != 0 ? elem.uAutoTextedName : elem.uName));
					f.szint = elem.floorNum;
					NezetOlvasas (elem, f);
				}
			}
			Mezo (w, "forras", az);
		}
		w.EndObject ();
	}
	w.EndArray ();
}

static void LapIr (Iro& w, const API_NavigatorItem& lap, const std::string& kulcs, std::map<std::string, Forras>& forrasok)
{
	std::set<std::string> szovegek, kulcsok, targyak, mesterSz, mesterK, mesterT;
	API_DatabaseInfo db = lap.db;
	ACAPI_Window_GetDatabaseInfo (&db);
	LapSzovegei (db, szovegek, kulcsok, targyak);
	API_DatabaseInfo mester = {};
	mester.typeID = APIWind_MasterLayoutID;
	mester.databaseUnId = db.masterLayoutUnId;
	if (db.masterLayoutUnId.elemSetId != APINULLGuid)
		LapSzovegei (mester, mesterSz, mesterK, mesterT);

	w.StartObject ();
	Mezo (w, "kulcs", kulcs);
	Lista (w, "szovegek", szovegek);
	Lista (w, "kulcsok", kulcsok);
	Lista (w, "targyak", targyak);
	w.Key ("mester");
	w.StartObject ();
	Lista (w, "szovegek", mesterSz);
	Lista (w, "kulcsok", mesterK);
	Lista (w, "targyak", mesterT);
	if (db.masterLayoutUnId.elemSetId != APINULLGuid)
		RajzokIr (w, mester, forrasok);
	w.EndObject ();

	RajzokIr (w, lap.db, forrasok);
	w.EndObject ();
}

static void Bejaras (Iro& w, API_NavigatorItem& szulo, int szint, const std::set<std::string>& kell, std::map<std::string, Forras>& forrasok)
{
	GS::Array<API_NavigatorItem> gyerekek;
	if (szint > 8 || ACAPI_Navigator_GetNavigatorChildrenItems (&szulo, &gyerekek) != NoError)
		return;
	for (API_NavigatorItem& gy : gyerekek) {
		gy.mapId = API_LayoutMap;
		if (gy.itemType == API_MasterFolderNavItem || gy.itemType == API_MasterLayoutNavItem || gy.itemType == API_DrawingNavItem)
			continue;
		if (gy.itemType == API_LayoutNavItem) {
			const std::string kulcs = Utf8 (GS::UniString (gy.uiId, CC_UTF8)) + "|" + Utf8 (GS::UniString (gy.uAutoTextedName[0] != 0 ? gy.uAutoTextedName : gy.uName));
			if (kell.count (kulcs) != 0)
				LapIr (w, gy, kulcs, forrasok);
		} else {
			Bejaras (w, gy, szint + 1, kell, forrasok);
		}
	}
}

GS::UniString Lapok (const GS::UniString& param)
{
	std::set<std::string> kell;
	ismert.clear ();
	const std::string p = Utf8 (param);
	for (size_t tol = 0; tol < p.size (); ) {
		size_t ig = p.find ('\n', tol);
		if (ig == std::string::npos)
			ig = p.size ();
		if (ig > tol + 1 && p[tol] == '!')
			ismert.insert (p.substr (tol + 1, ig - tol - 1));
		else if (ig > tol)
			kell.insert (p.substr (tol, ig - tol));
		tol = ig + 1;
	}

	rapidjson::StringBuffer puffer;
	Iro w (puffer);
	std::map<std::string, Forras> forrasok;
	API_DatabaseInfo eredeti = {};
	const bool van = ACAPI_Database_GetCurrentDatabase (&eredeti) == NoError;

	w.StartObject ();
	w.Key ("lapok");
	w.StartArray ();
	API_NavigatorSet keszlet = {};
	keszlet.mapId = API_LayoutMap;
	if (van && !kell.empty () && ACAPI_Navigator_GetNavigatorSet (&keszlet) == NoError) {
		API_NavigatorItem gyoker = {};
		gyoker.guid = keszlet.rootGuid;
		gyoker.mapId = API_LayoutMap;
		Bejaras (w, gyoker, 0, kell, forrasok);
	}
	w.EndArray ();
	if (van)
		ACAPI_Database_ChangeCurrentDatabase (&eredeti);

	w.Key ("forrasok");
	w.StartObject ();
	for (const auto& par : forrasok) {
		const Forras& f = par.second;
		w.Key (par.first.c_str ());
		w.StartObject ();
		Mezo (w, "nev", f.nev);
		Mezo (w, "foliak", f.foliak);
		Egesz (w, "tipus", f.tipus);
		Egesz (w, "szint", f.szint);
		Egesz (w, "nevtelen", f.zonaNevNelkul);
		w.Key ("ok");
		w.Bool (f.olvashato);
		w.Key ("db");
		w.StartObject ();
		for (const auto& d : f.db)
			Egesz (w, d.first.c_str (), d.second);
		w.EndObject ();
		w.Key ("targyak");
		w.StartObject ();
		for (const auto& t : f.targyak)
			Egesz (w, t.first.c_str (), t.second);
		w.EndObject ();
		Lista (w, "szovegek", f.szovegek);
		w.Key ("jelek");
		w.StartArray ();
		for (const Metszojel& j : f.jelek) {
			w.StartObject ();
			Mezo (w, "jel", j.jel);
			Mezo (w, "nev", j.nev);
			w.Key ("dx");
			w.Double (j.dx);
			w.Key ("dy");
			w.Double (j.dy);
			w.EndObject ();
		}
		w.EndArray ();
		w.EndObject ();
	}
	w.EndObject ();
	w.EndObject ();
	return GS::UniString (puffer.GetString (), CC_UTF8);
}

}
