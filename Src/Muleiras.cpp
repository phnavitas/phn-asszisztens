// PHN Asszisztens – műleírás adatai, tárolása, fájljai.

#include "Muleiras.hpp"
#include "ResourceIds.hpp"

#include <windows.h>
#include <commdlg.h>
#include <shellapi.h>
#include <winhttp.h>

#include <cstdio>
#include <functional>
#include <map>
#include <set>
#include <string>
#include <vector>

#include "document.h"
#include "writer.h"
#include "stringbuffer.h"

namespace Muleiras {

typedef rapidjson::Writer<rapidjson::StringBuffer> Iro;

static const char*	TarNev = "PHN_Muleiras";
static int			projektSorszam = 1;

// --- Szöveg, fájl, base64 ---------------------------------------------------------

static std::string Utf8 (const GS::UniString& u)
{
	return std::string (u.ToCStr (CC_UTF8).Get ());
}

static std::string Utf8 (const wchar_t* w)
{
	if (w == nullptr || *w == L'\0')
		return std::string ();
	int n = WideCharToMultiByte (CP_UTF8, 0, w, -1, nullptr, 0, nullptr, nullptr);
	std::string s ((size_t) n, '\0');
	WideCharToMultiByte (CP_UTF8, 0, w, -1, &s[0], n, nullptr, nullptr);
	if (!s.empty () && s.back () == '\0')
		s.pop_back ();
	return s;
}

static std::wstring Szeles (const std::string& u)
{
	if (u.empty ())
		return std::wstring ();
	int n = MultiByteToWideChar (CP_UTF8, 0, u.c_str (), -1, nullptr, 0);
	std::wstring w ((size_t) n, L'\0');
	MultiByteToWideChar (CP_UTF8, 0, u.c_str (), -1, &w[0], n);
	if (!w.empty () && w.back () == L'\0')
		w.pop_back ();
	return w;
}

static GS::UniString Uni (const std::string& s)
{
	return GS::UniString (s.c_str (), CC_UTF8);
}

static std::wstring Mappa ()
{
	wchar_t buf[MAX_PATH] = {};
	DWORD n = GetEnvironmentVariableW (L"APPDATA", buf, MAX_PATH);
	std::wstring m = (n > 0 && n < MAX_PATH) ? std::wstring (buf) : std::wstring (L"C:\\PHN");
	m += L"\\PHN Asszisztens";
	CreateDirectoryW (m.c_str (), nullptr);
	return m;
}

static bool FajlOlvas (const std::wstring& ut, std::string& s)
{
	s.clear ();
	FILE* f = nullptr;
	if (_wfopen_s (&f, ut.c_str (), L"rb") != 0 || f == nullptr)
		return false;
	std::vector<char> buf (65536);
	size_t n;
	while ((n = fread (buf.data (), 1, buf.size (), f)) > 0)
		s.append (buf.data (), n);
	fclose (f);
	return true;
}

static bool FajlIr (const std::wstring& ut, const char* adat, size_t meret)
{
	FILE* f = nullptr;
	if (_wfopen_s (&f, ut.c_str (), L"wb") != 0 || f == nullptr)
		return false;
	size_t irt = fwrite (adat, 1, meret, f);
	return fclose (f) == 0 && irt == meret;
}

static std::string Base64 (const std::string& be)
{
	static const char* abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
	std::string ki;
	ki.reserve ((be.size () + 2) / 3 * 4);
	for (size_t i = 0; i < be.size (); i += 3) {
		unsigned int v = (unsigned char) be[i] << 16;
		if (i + 1 < be.size ()) v |= (unsigned char) be[i + 1] << 8;
		if (i + 2 < be.size ()) v |= (unsigned char) be[i + 2];
		ki += abc[(v >> 18) & 63];
		ki += abc[(v >> 12) & 63];
		ki += (i + 1 < be.size ()) ? abc[(v >> 6) & 63] : '=';
		ki += (i + 2 < be.size ()) ? abc[v & 63] : '=';
	}
	return ki;
}

static std::string Base64Vissza (const std::string& be, size_t tol)
{
	std::string ki;
	ki.reserve ((be.size () - tol) / 4 * 3);
	unsigned int v = 0;
	int bit = 0;
	for (size_t i = tol; i < be.size (); ++i) {
		char c = be[i];
		int d;
		if (c >= 'A' && c <= 'Z') d = c - 'A';
		else if (c >= 'a' && c <= 'z') d = c - 'a' + 26;
		else if (c >= '0' && c <= '9') d = c - '0' + 52;
		else if (c == '+') d = 62;
		else if (c == '/') d = 63;
		else continue;
		v = ((v << 6) | (unsigned int) d) & 0xFFFFFF;
		bit += 6;
		if (bit >= 8) {
			bit -= 8;
			ki += (char) ((v >> bit) & 0xFF);
		}
	}
	return ki;
}

// --- JSON segédek -----------------------------------------------------------------

static void Mezo (Iro& w, const char* nev, const std::string& ertek)
{
	w.Key (nev);
	w.String (ertek.c_str (), (rapidjson::SizeType) ertek.size ());
}

static void Mezo (Iro& w, const char* nev, const GS::UniString& ertek)
{
	Mezo (w, nev, Utf8 (ertek));
}

static void Szam (Iro& w, const char* nev, double ertek)
{
	w.Key (nev);
	w.Double (ertek);
}

// --- Tárolás a projektben ----------------------------------------------------------

void ProjektValtas ()
{
	++projektSorszam;
}

GS::UniString Betoltes ()
{
	std::string doc;
	bool hiba = false;
	API_ModulData adat = {};
	if (ACAPI_ModulData_Get (&adat, TarNev) == NoError && adat.dataHdl != nullptr) {
		if (adat.dataVersion == 1 || adat.dataVersion == 2)
			doc.assign (*adat.dataHdl, (size_t) BMGetHandleSize (adat.dataHdl));
		else
			hiba = true;		// újabb bővítménnyel mentett adat: nem írjuk felül
		BMKillHandle (&adat.dataHdl);
	}

	GS::UniString nev;
	API_ProjectInfo projekt;
	if (ACAPI_ProjectOperation_Project (&projekt) == NoError && projekt.projectName != nullptr)
		nev = *projekt.projectName;

	rapidjson::StringBuffer sb;
	Iro w (sb);
	w.StartObject ();
	w.Key ("projekt");
	w.Int (projektSorszam);
	Mezo (w, "nev", nev);
	Mezo (w, "doc", doc);
	w.Key ("ujabb");
	w.Bool (hiba);
	Mezo (w, "ver", std::string (ADDON_VERSION));
	w.EndObject ();
	return GS::UniString (sb.GetString (), CC_UTF8);
}

GS::UniString Mentes (const GS::UniString& param)
{
	std::string s = Utf8 (param);
	size_t jel = s.find ('\n');
	if (jel == std::string::npos)
		return GS::UniString ("#hibas");
	if (atoi (s.substr (0, jel).c_str ()) != projektSorszam)
		return GS::UniString ("#masik_projekt");

	size_t meret = s.size () - jel - 1;
	API_ModulData adat = {};
	adat.dataVersion = 2;
	adat.platformSign = GS::Act_Platform_Sign;
	adat.dataHdl = BMAllocateHandle ((GSSize) meret, 0, 0);
	if (adat.dataHdl == nullptr)
		return GS::UniString ("#memoria");
	memcpy (*adat.dataHdl, s.data () + jel + 1, meret);

	GSErrCode err = ACAPI_ModulData_Store (&adat, TarNev);
	if (err != NoError) {
		err = ACAPI_CallCommand (GS::UniString ("PHN muleiras mentese"), [&] () -> GSErrCode {
			return ACAPI_ModulData_Store (&adat, TarNev);
		});
	}
	BMKillHandle (&adat.dataHdl);
	if (err != NoError)
		return GS::UniString ("#tarolas|") + GS::ValueToUniString ((Int32) err);
	return GS::UniString ();
}

// --- Tervlapok ----------------------------------------------------------------------

// A tervlapon lévő rajzok közül a legnagyobb felületűnek a léptéke (0 = nincs rajz)
static double TervlapLeptek (API_DatabaseInfo db)
{
	if (ACAPI_Database_ChangeCurrentDatabase (&db) != NoError)
		return 0.0;
	GS::Array<API_Guid> rajzok;
	ACAPI_Element_GetElemList (API_DrawingID, &rajzok);
	double legnagyobb = 0.0;
	double leptek = 0.0;
	for (const API_Guid& g : rajzok) {
		API_Element e = {};
		e.header.guid = g;
		if (ACAPI_Element_Get (&e) != NoError)
			continue;
		double t = (e.drawing.bounds.xMax - e.drawing.bounds.xMin) * (e.drawing.bounds.yMax - e.drawing.bounds.yMin);
		if (t < 0.0)
			t = -t;
		if (t > legnagyobb) {
			legnagyobb = t;
			leptek = e.drawing.drawingScale;
		}
	}
	return leptek;
}

static void TervlapFa (Iro& w, API_NavigatorItem& szulo, int szint)
{
	GS::Array<API_NavigatorItem> gyerekek;
	if (szint > 8 || ACAPI_Navigator_GetNavigatorChildrenItems (&szulo, &gyerekek) != NoError)
		return;
	for (API_NavigatorItem& gy : gyerekek) {
		gy.mapId = API_LayoutMap;
		if (gy.itemType == API_MasterFolderNavItem || gy.itemType == API_MasterLayoutNavItem || gy.itemType == API_DrawingNavItem)
			continue;
		GS::UniString nev (gy.uAutoTextedName[0] != 0 ? gy.uAutoTextedName : gy.uName);
		bool lap = gy.itemType == API_LayoutNavItem;
		w.StartObject ();
		w.Key ("sz");
		w.Int (szint);
		w.Key ("lap");
		w.Bool (lap);
		Mezo (w, "id", GS::UniString (gy.uiId, CC_UTF8));
		Mezo (w, "nev", nev);
		if (lap)
			Szam (w, "m", TervlapLeptek (gy.db));
		w.EndObject ();
		if (!lap)
			TervlapFa (w, gy, szint + 1);
	}
}

static void Tervlapok (Iro& w)
{
	w.Key ("tervlapok");
	w.StartArray ();
	API_DatabaseInfo eredeti = {};
	bool van = ACAPI_Database_GetCurrentDatabase (&eredeti) == NoError;
	API_NavigatorSet keszlet = {};
	keszlet.mapId = API_LayoutMap;
	if (van && ACAPI_Navigator_GetNavigatorSet (&keszlet) == NoError) {
		API_NavigatorItem gyoker = {};
		gyoker.guid = keszlet.rootGuid;
		gyoker.mapId = API_LayoutMap;
		TervlapFa (w, gyoker, 0);
	}
	if (van)
		ACAPI_Database_ChangeCurrentDatabase (&eredeti);
	w.EndArray ();
}

// --- Szövegként írt rétegrendek a tervlapokon ---------------------------------------

struct SzovegForras {
	API_DatabaseInfo			db;
	std::string					nev;
	std::vector<std::string>	lapok;
};

static std::string SzovegTartalom (const API_Guid& g)
{
	API_ElementMemo memo = {};
	std::string s;
	if (ACAPI_Element_GetMemo (g, &memo, APIMemoMask_TextContentUni) == NoError && memo.textContent != nullptr) {
		const size_t n = (size_t) BMGetHandleSize (reinterpret_cast<GSHandle> (memo.textContent)) / sizeof (wchar_t);
		const wchar_t* w = reinterpret_cast<const wchar_t*> (*memo.textContent);
		size_t h = 0;
		while (h < n && w[h] != 0)
			++h;
		s = Utf8 (std::wstring (w, h).c_str ());
	}
	ACAPI_DisposeElemMemoHdls (&memo);
	for (char& c : s) {
		if (c == '\r')
			c = '\n';
	}
	return s;
}

// Rétegrendnek látszik: legalább két sora vastagsággal vagy rétegszámmal kezdődik
static bool RetegrendSzoveg (const std::string& s)
{
	int db = 0;
	size_t eleje = 0;
	while (eleje < s.size ()) {
		size_t vege = s.find ('\n', eleje);
		if (vege == std::string::npos)
			vege = s.size ();
		const std::string sor = s.substr (eleje, vege - eleje);
		const std::string kezd = sor.substr (0, 24);
		if (kezd.find_first_of ("0123456789") < 6 && (kezd.find ("cm") != std::string::npos || kezd.find ("mm") != std::string::npos || kezd.find ("rtg") != std::string::npos || kezd.find ("r\xC3\xA9teg") != std::string::npos))
			++db;
		eleje = vege + 1;
	}
	return db >= 2;
}

static void LapForrasai (const API_NavigatorItem& lap, std::map<std::string, SzovegForras>& forrasok)
{
	API_DatabaseInfo lapDb = lap.db;
	if (ACAPI_Database_ChangeCurrentDatabase (&lapDb) != NoError)
		return;
	const std::string lapNev = Utf8 (GS::UniString (lap.uiId, CC_UTF8)) + " " + Utf8 (GS::UniString (lap.uAutoTextedName[0] != 0 ? lap.uAutoTextedName : lap.uName));

	auto felvesz = [&] (const API_DatabaseInfo& db, const std::string& nev) {
		SzovegForras& f = forrasok[std::to_string ((int) db.typeID) + Utf8 (APIGuidToString (db.databaseUnId.elemSetId))];
		f.db = db;
		f.nev = nev;
		if (f.lapok.empty () || f.lapok.back () != lapNev)
			f.lapok.push_back (lapNev);
	};
	felvesz (lapDb, lapNev);

	GS::Array<API_Guid> rajzok;
	ACAPI_Element_GetElemList (API_DrawingID, &rajzok);
	for (const API_Guid& g : rajzok) {
		API_DrawingLinkInfo link = {};
		const GSErrCode err = ACAPI_Drawing_GetDrawingLink (&g, &link);
		const API_Guid nezet = link.linkGuid;
		delete link.linkPath;
		if (link.viewPath != nullptr)
			BMKillPtr (&link.viewPath);
		API_NavigatorItem elem = {};
		if (err != NoError || nezet == APINULLGuid || ACAPI_Navigator_GetNavigatorItem (&nezet, &elem) != NoError)
			continue;
		felvesz (elem.db, Utf8 (GS::UniString (elem.uName)));
	}
}

static void LapokBejarasa (API_NavigatorItem& szulo, int szint, std::map<std::string, SzovegForras>& forrasok)
{
	GS::Array<API_NavigatorItem> gyerekek;
	if (szint > 8 || ACAPI_Navigator_GetNavigatorChildrenItems (&szulo, &gyerekek) != NoError)
		return;
	for (API_NavigatorItem& gy : gyerekek) {
		gy.mapId = API_LayoutMap;
		if (gy.itemType == API_LayoutNavItem)
			LapForrasai (gy, forrasok);
		else if (gy.itemType != API_MasterFolderNavItem && gy.itemType != API_MasterLayoutNavItem && gy.itemType != API_DrawingNavItem)
			LapokBejarasa (gy, szint + 1, forrasok);
	}
}

// Parkolóhelyre utaló feliratok és tárgyak a helyszínrajz munkalapján. Minden példány számít, ezért nincs szűrés azonos szövegre.
static void HelyszinParkolo (Iro& w, const SzovegForras& f)
{
	auto parkolos = [] (const std::string& s) {
		return s.find ("ark") != std::string::npos || s.find ("ARK") != std::string::npos || s.find ("r\xC5\x91hely") != std::string::npos || s.find ("R\xC5\x90HELY") != std::string::npos ||
			s.find ("be\xC3\xA1ll") != std::string::npos;
	};
	w.StartObject ();
	Mezo (w, "nev", f.nev);
	w.Key ("lapok");
	w.StartArray ();
	for (const std::string& l : f.lapok)
		w.String (l.c_str ());
	w.EndArray ();
	w.Key ("szovegek");
	w.StartArray ();
	for (API_ElemTypeID tipus : { API_TextID, API_LabelID }) {
		GS::Array<API_Guid> lista;
		ACAPI_Element_GetElemList (tipus, &lista);
		for (const API_Guid& g : lista) {
			const std::string t = SzovegTartalom (g);
			if (t.size () < 300 && parkolos (t))
				w.String (t.c_str ());
		}
	}
	w.EndArray ();
	w.Key ("targyak");
	w.StartArray ();
	GS::Array<API_Guid> targyak;
	ACAPI_Element_GetElemList (API_ObjectID, &targyak);
	std::map<Int32, std::string> nevek;
	for (const API_Guid& g : targyak) {
		API_Element e = {};
		e.header.guid = g;
		if (ACAPI_Element_Get (&e) != NoError)
			continue;
		if (nevek.count (e.object.libInd) == 0) {
			API_LibPart lp = {};
			lp.index = e.object.libInd;
			if (ACAPI_LibraryPart_Get (&lp) == NoError)
				nevek[lp.index] = Utf8 (GS::UniString (lp.docu_UName));
			delete lp.location;
		}
		const std::string& n = nevek[e.object.libInd];
		if (parkolos (n))
			w.String (n.c_str ());
	}
	w.EndArray ();
	w.EndObject ();
}

// Csak az számít, ami tervlapra van téve. A szövegek értelmezése az oldalon történik (MuleirasSzabaly.js).
static void SzovegesRetegrendek (Iro& w)
{
	w.Key ("rszovegek");
	w.StartArray ();
	std::vector<SzovegForras> helyszinek;
	API_DatabaseInfo eredeti = {};
	API_NavigatorSet keszlet = {};
	keszlet.mapId = API_LayoutMap;
	if (ACAPI_Database_GetCurrentDatabase (&eredeti) == NoError && ACAPI_Navigator_GetNavigatorSet (&keszlet) == NoError) {
		API_NavigatorItem gyoker = {};
		gyoker.guid = keszlet.rootGuid;
		gyoker.mapId = API_LayoutMap;
		std::map<std::string, SzovegForras> forrasok;
		LapokBejarasa (gyoker, 0, forrasok);

		for (auto& par : forrasok) {
			SzovegForras& f = par.second;
			if (ACAPI_Database_ChangeCurrentDatabase (&f.db) != NoError)
				continue;
			bool helyszin = f.nev.find ("elysz\xC3\xADn") != std::string::npos;
			for (const std::string& l : f.lapok)
				helyszin = helyszin || l.find ("elysz\xC3\xADn") != std::string::npos;
			if (helyszin && f.db.typeID != APIWind_FloorPlanID)		// az alaprajzon a zónák és tárgyak számítanak
				helyszinek.push_back (f);
			struct Sor { double x; double y; std::string s; };
			std::vector<Sor> sorok;
			bool van = false;
			GS::Array<API_Guid> lista;
			ACAPI_Element_GetElemList (API_TextID, &lista);
			for (const API_Guid& g : lista) {
				API_Element e = {};
				e.header.guid = g;
				if (ACAPI_Element_Get (&e) != NoError)
					continue;
				std::string t = SzovegTartalom (g);
				if (t.empty () || t.size () > 3000)
					continue;
				van = van || RetegrendSzoveg (t);
				sorok.push_back ({ e.text.loc.x, e.text.loc.y, t });
			}
			if (!van)
				continue;
			w.StartObject ();
			Mezo (w, "nev", f.nev);
			w.Key ("lapok");
			w.StartArray ();
			for (const std::string& l : f.lapok)
				w.String (l.c_str ());
			w.EndArray ();
			w.Key ("szovegek");
			w.StartArray ();
			for (const Sor& t : sorok) {
				w.StartObject ();
				Szam (w, "x", t.x);
				Szam (w, "y", t.y);
				Mezo (w, "s", t.s);
				w.EndObject ();
			}
			w.EndArray ();
			w.EndObject ();
		}
	}
	w.EndArray ();
	w.Key ("helyszin");
	w.StartArray ();
	for (SzovegForras& h : helyszinek) {
		if (ACAPI_Database_ChangeCurrentDatabase (&h.db) == NoError)
			HelyszinParkolo (w, h);
	}
	w.EndArray ();
	ACAPI_Database_ChangeCurrentDatabase (&eredeti);
}

// --- Attribútumnevek ---------------------------------------------------------------

static std::string AttrNev (API_AttrTypeID tipus, const API_AttributeIndex& index)
{
	GS::UniString nev;
	API_Attribute a = {};
	a.header.typeID = tipus;
	a.header.index = index;
	a.header.uniStringNamePtr = &nev;
	if (ACAPI_Attribute_Get (&a) != NoError)
		return std::string ();
	return Utf8 (nev);
}

static std::string ElemAzonosito (const API_Guid& g)
{
	GS::UniString id;
	ACAPI_Element_GetElementInfoString (&g, &id);
	return Utf8 (id);
}

// --- Szerkezetek ---------------------------------------------------------------------

struct Hasznalat {
	const char*				tipus = "";
	int						db = 0;
	int						lathato = 0;
	std::set<std::string>	idk;
	API_AttributeIndex		attr;
	std::string				anyag;		// egyszerű szerkezetnél
	double					vastagsag = 0.0;
};

static void Elszamol (Hasznalat& h, const char* tipus, const API_Guid& g)
{
	h.tipus = tipus;
	++h.db;
	if (ACAPI_Element_Filter (g, APIFilt_OnVisLayer))
		++h.lathato;
	std::string id = ElemAzonosito (g);
	if (!id.empty () && h.idk.size () < 12)
		h.idk.insert (id);
}

static void HasznalatIr (Iro& w, const Hasznalat& h)
{
	Mezo (w, "tipus", std::string (h.tipus));
	w.Key ("db");
	w.Int (h.db);
	w.Key ("lathato");
	w.Int (h.lathato);
	w.Key ("idk");
	w.StartArray ();
	for (const std::string& id : h.idk)
		w.String (id.c_str ());
	w.EndArray ();
}

static void Szerkezetek (Iro& w)
{
	std::map<std::string, Hasznalat> reteges;
	std::map<std::string, Hasznalat> egyszeru;

	auto felvesz = [&] (const char* tipus, const API_Guid& g, API_ModelElemStructureType st, const API_AttributeIndex& ossz, const API_AttributeIndex& anyag, double vast) {
		if (st == API_CompositeStructure) {
			std::string nev = AttrNev (API_CompWallID, ossz);
			Hasznalat& h = reteges[std::string (tipus) + "|" + nev];
			h.attr = ossz;
			h.anyag = nev;
			Elszamol (h, tipus, g);
		} else if (st == API_BasicStructure) {
			std::string nev = AttrNev (API_BuildingMaterialID, anyag);
			char v[32] = {};
			snprintf (v, sizeof (v), "|%.4f", vast);
			Hasznalat& h = egyszeru[std::string (tipus) + "|" + nev + v];
			h.anyag = nev;
			h.vastagsag = vast;
			Elszamol (h, tipus, g);
		}
	};

	static const struct { API_ElemTypeID id; const char* nev; } tipusok[] = {
		{ API_WallID, "fal" }, { API_SlabID, "fodem" }, { API_RoofID, "teto" }, { API_ShellID, "hej" },
		{ API_BeamID, "gerenda" }, { API_ColumnID, "oszlop" }
	};
	for (const auto& t : tipusok) {
		GS::Array<API_Guid> lista;
		ACAPI_Element_GetElemList (t.id, &lista);
		for (const API_Guid& g : lista) {
			API_Element e = {};
			e.header.guid = g;
			if (ACAPI_Element_Get (&e) != NoError)
				continue;
			switch (t.id) {
				case API_WallID:
					felvesz (t.nev, g, e.wall.modelElemStructureType, e.wall.composite, e.wall.buildingMaterial, e.wall.thickness);
					break;
				case API_SlabID:
					felvesz (t.nev, g, e.slab.modelElemStructureType, e.slab.composite, e.slab.buildingMaterial, e.slab.thickness);
					break;
				case API_RoofID:
					felvesz (t.nev, g, e.roof.shellBase.modelElemStructureType, e.roof.shellBase.composite, e.roof.shellBase.buildingMaterial, e.roof.shellBase.thickness);
					break;
				case API_ShellID:
					felvesz (t.nev, g, e.shell.shellBase.modelElemStructureType, e.shell.shellBase.composite, e.shell.shellBase.buildingMaterial, e.shell.shellBase.thickness);
					break;
				default: {
					bool gerenda = t.id == API_BeamID;
					API_ElementMemo memo = {};
					if (ACAPI_Element_GetMemo (g, &memo, gerenda ? APIMemoMask_BeamSegment : APIMemoMask_ColumnSegment) != NoError)
						break;
					const API_AssemblySegmentData* sz = nullptr;
					if (gerenda && memo.beamSegments != nullptr && e.beam.nSegments > 0)
						sz = &memo.beamSegments[0].assemblySegmentData;
					else if (!gerenda && memo.columnSegments != nullptr && e.column.nSegments > 0)
						sz = &memo.columnSegments[0].assemblySegmentData;
					if (sz != nullptr) {
						std::string nev = sz->modelElemStructureType == API_ProfileStructure ?
							AttrNev (API_ProfileID, sz->profileAttr) : AttrNev (API_BuildingMaterialID, sz->buildingMaterial);
						Hasznalat& h = egyszeru[std::string (t.nev) + "|" + nev];
						h.anyag = nev;
						Elszamol (h, t.nev, g);
					}
					ACAPI_DisposeElemMemoHdls (&memo);
					break;
				}
			}
		}
	}

	w.Key ("retegrendek");
	w.StartArray ();
	for (const auto& par : reteges) {
		const Hasznalat& h = par.second;
		w.StartObject ();
		Mezo (w, "nev", h.anyag);
		HasznalatIr (w, h);
		w.Key ("retegek");
		w.StartArray ();
		API_Attribute a = {};
		a.header.typeID = API_CompWallID;
		a.header.index = h.attr;
		API_AttributeDefExt defs = {};
		if (ACAPI_Attribute_Get (&a) == NoError && ACAPI_Attribute_GetDefExt (API_CompWallID, h.attr, &defs) == NoError) {
			if (defs.cwall_compItems != nullptr) {
				for (short i = 0; i < a.compWall.nComps; ++i) {
					const API_CWallComponent& r = (*defs.cwall_compItems)[i];
					w.StartObject ();
					Mezo (w, "a", AttrNev (API_BuildingMaterialID, r.buildingMaterial));
					Szam (w, "v", r.fillThick);
					w.Key ("mag");
					w.Bool ((r.flagBits & APICWallComp_Core) != 0);
					w.EndObject ();
				}
			}
			ACAPI_DisposeAttrDefsHdlsExt (&defs);
		}
		w.EndArray ();
		w.EndObject ();
	}
	w.EndArray ();

	w.Key ("egyszeruek");
	w.StartArray ();
	for (const auto& par : egyszeru) {
		const Hasznalat& h = par.second;
		w.StartObject ();
		Mezo (w, "anyag", h.anyag);
		Szam (w, "v", h.vastagsag);
		HasznalatIr (w, h);
		w.EndObject ();
	}
	w.EndArray ();
}

// --- Egyedi tulajdonságok (irodai sablon) ------------------------------------------

// Csoport- és tulajdonságnév alapján (UTF-8); ha nincs a projektben, APINULLGuid.
static API_Guid TulajdonsagKeres (const char* csoport, const char* nev)
{
	GS::Array<API_PropertyGroup> csoportok;
	if (ACAPI_Property_GetPropertyGroups (csoportok) != NoError)
		return APINULLGuid;
	for (const API_PropertyGroup& cs : csoportok) {
		if (Utf8 (cs.name) != csoport)
			continue;
		GS::Array<API_PropertyDefinition> lista;
		if (ACAPI_Property_GetPropertyDefinitions (cs.guid, lista) != NoError)
			continue;
		for (const API_PropertyDefinition& d : lista) {
			if (Utf8 (d.name) == nev)
				return d.guid;
		}
	}
	return APINULLGuid;
}

static std::string TulajdonsagErtek (const API_Guid& elem, const API_Guid& tulajdonsag)
{
	if (tulajdonsag == APINULLGuid)
		return std::string ();
	API_Property p;
	if (ACAPI_Element_GetPropertyValue (elem, tulajdonsag, p) != NoError || p.status != API_Property_HasValue)
		return std::string ();
	GS::UniString szoveg;
	if (ACAPI_Property_GetPropertyValueString (p, &szoveg) != NoError)
		return std::string ();
	return Utf8 (szoveg);
}

// A számítási kitöltések (SZÁMÍTÁSOK csoport) összege az alaprajzokon
static void Szamitasok (Iro& w)
{
	static const char* csoport = "SZ\xC3\x81M\xC3\x8DT\xC3\x81SOK";
	const API_Guid beepitett = TulajdonsagKeres (csoport, "Be\xC3\xA9p\xC3\xADtett ter\xC3\xBClet sz\xC3\xA1m\xC3\xADt\xC3\xA1s");
	const API_Guid szintter = TulajdonsagKeres (csoport, "Szintter\xC3\xBClet");
	double osszB = 0.0;
	double osszSz = 0.0;

	API_DatabaseInfo eredeti = {};
	API_DatabaseInfo alaprajz = {};
	alaprajz.typeID = APIWind_FloorPlanID;
	if ((beepitett != APINULLGuid || szintter != APINULLGuid) &&
		ACAPI_Database_GetCurrentDatabase (&eredeti) == NoError &&
		ACAPI_Database_ChangeCurrentDatabase (&alaprajz) == NoError)
	{
		GS::Array<API_Guid> lista;
		ACAPI_Element_GetElemList (API_HatchID, &lista);
		auto ertek = [] (const API_Guid& g, const API_Guid& t) -> double {
			API_Property p;
			if (t == APINULLGuid || ACAPI_Element_GetPropertyValue (g, t, p) != NoError || p.status != API_Property_HasValue)
				return 0.0;
			return p.value.singleVariant.variant.type == API_PropertyRealValueType ? p.value.singleVariant.variant.doubleValue : 0.0;
		};
		for (const API_Guid& g : lista) {
			if (!ACAPI_Element_Filter (g, APIFilt_OnVisLayer))
				continue;
			osszB += ertek (g, beepitett);
			osszSz += ertek (g, szintter);
		}
		ACAPI_Database_ChangeCurrentDatabase (&eredeti);
	}
	w.Key ("szamitas");
	w.StartObject ();
	Szam (w, "beepitett", osszB);
	Szam (w, "szintterulet", osszSz);
	w.EndObject ();
}

// Látható tárgyak könyvtárielem-név szerint, darabszámmal (parkolóhely, felvonó, akadálymentes WC ...)
static void Targyak (Iro& w)
{
	std::map<std::string, int> db;
	std::map<Int32, std::string> nevek;
	GS::Array<API_Guid> lista;
	ACAPI_Element_GetElemList (API_ObjectID, &lista);
	for (const API_Guid& g : lista) {
		if (!ACAPI_Element_Filter (g, APIFilt_OnVisLayer))
			continue;
		API_Element e = {};
		e.header.guid = g;
		if (ACAPI_Element_Get (&e) != NoError)
			continue;
		auto it = nevek.find (e.object.libInd);
		if (it == nevek.end ()) {
			API_LibPart lp = {};
			lp.index = e.object.libInd;
			std::string nev;
			if (ACAPI_LibraryPart_Get (&lp) == NoError)
				nev = Utf8 (GS::UniString (lp.docu_UName));
			delete lp.location;
			it = nevek.insert (std::make_pair (e.object.libInd, nev)).first;
		}
		if (!it->second.empty ())
			++db[it->second];
	}
	w.Key ("targyak");
	w.StartArray ();
	for (const auto& t : db) {
		w.StartObject ();
		Mezo (w, "nev", t.first);
		w.Key ("db");
		w.Int (t.second);
		w.EndObject ();
	}
	w.EndArray ();
}

// --- Zónák, emeletek ---------------------------------------------------------------

static void Zonak (Iro& w)
{
	w.Key ("zonak");
	w.StartArray ();
	GS::Array<API_Guid> lista;
	ACAPI_Element_GetElemList (API_ZoneID, &lista);
	const API_Guid rendeltetes = TulajdonsagKeres ("HELYIS\xC3\x89GEK", "Rendeltet\xC3\xA9s");
	const API_Guid tulajdon = TulajdonsagKeres ("HELYIS\xC3\x89GEK", "Tulajdon");
	for (const API_Guid& g : lista) {
		API_Element e = {};
		e.header.guid = g;
		if (ACAPI_Element_Get (&e) != NoError)
			continue;

		API_ElementQuantity menny = {};
		API_Quantities q = {};
		q.elements = &menny;
		API_QuantityPar par = {};
		API_QuantitiesMask maszk;
		ACAPI_ELEMENT_QUANTITIES_MASK_CLEAR (maszk);
		ACAPI_ELEMENT_QUANTITY_MASK_SET (maszk, zone, area);
		ACAPI_ELEMENT_QUANTITY_MASK_SET (maszk, zone, netarea);
		ACAPI_ELEMENT_QUANTITY_MASK_SET (maszk, zone, calcArea);
		bool vanMenny = ACAPI_Element_GetQuantities (g, &par, &q, &maszk) == NoError;

		w.StartObject ();
		Mezo (w, "g", APIGuidToString (g));
		Mezo (w, "id", ElemAzonosito (g));
		Mezo (w, "nev", GS::UniString (e.zone.roomName));
		Mezo (w, "szam", GS::UniString (e.zone.roomNoStr));
		Mezo (w, "kat", AttrNev (API_ZoneCatID, e.zone.catInd));
		Mezo (w, "rend", TulajdonsagErtek (g, rendeltetes));
		Mezo (w, "tulajdon", TulajdonsagErtek (g, tulajdon));
		w.Key ("szint");
		w.Int (e.header.floorInd);
		w.Key ("lathato");
		w.Bool (ACAPI_Element_Filter (g, APIFilt_OnVisLayer));
		Szam (w, "belmag", e.zone.roomHeight);
		if (vanMenny) {
			Szam (w, "ter", menny.zone.area);
			Szam (w, "netto", menny.zone.netarea);
			Szam (w, "szamitott", menny.zone.calcArea);
		}
		w.EndObject ();
	}
	w.EndArray ();

	w.Key ("szintek");
	w.StartArray ();
	API_StoryInfo szintek = {};
	if (ACAPI_ProjectSetting_GetStorySettings (&szintek) == NoError && szintek.data != nullptr) {
		for (short i = 0; i <= szintek.lastStory - szintek.firstStory; ++i) {
			const API_StoryType& sz = (*szintek.data)[i];
			w.StartObject ();
			w.Key ("i");
			w.Int (sz.index);
			Mezo (w, "nev", GS::UniString (sz.uName));
			Szam (w, "m", sz.level);
			w.EndObject ();
		}
		BMKillHandle (reinterpret_cast<GSHandle*> (&szintek.data));
	}
	w.EndArray ();
}

GS::UniString Adatok ()
{
	rapidjson::StringBuffer sb;
	Iro w (sb);
	w.StartObject ();

	w.Key ("info");
	w.StartArray ();
	GS::Array<GS::ArrayFB<GS::UniString, 3>> autok;
	if (ACAPI_AutoText_GetAutoTexts (&autok, APIAutoText_All) == NoError) {
		for (const GS::ArrayFB<GS::UniString, 3>& t : autok) {
			w.StartArray ();
			for (UIndex i = 0; i < 3; ++i)
				w.String (Utf8 (t[i]).c_str ());
			w.EndArray ();
		}
	}
	w.EndArray ();

	Tervlapok (w);
	SzovegesRetegrendek (w);
	Szerkezetek (w);
	Zonak (w);
	Szamitasok (w);
	Targyak (w);

	w.EndObject ();
	return GS::UniString (sb.GetString (), CC_UTF8);
}

// --- Projektinfó írása ---------------------------------------------------------------

// Előbb közvetlenül, hiba esetén visszavonható parancsban (Archicad-ablaktól függően az egyik megy)
static GSErrCode Vegrehajt (const std::function<GSErrCode ()>& fn)
{
	GSErrCode err = fn ();
	if (err != NoError)
		err = ACAPI_CallUndoableCommand (GS::UniString ("PHN Asszisztens: projektinfo"), [&] () -> GSErrCode { return fn (); });
	return err;
}

static bool InfoKulcsok (std::set<std::string>& kulcsok)
{
	GS::Array<GS::ArrayFB<GS::UniString, 3>> autok;
	if (ACAPI_AutoText_GetAutoTexts (&autok, APIAutoText_All) != NoError)
		return false;
	for (const GS::ArrayFB<GS::UniString, 3>& t : autok)
		kulcsok.insert (Utf8 (t[1]));
	return true;
}

GS::UniString InfoMentes (const GS::UniString& param)
{
	std::string s = Utf8 (param);
	size_t jel = s.find ('\n');
	if (jel == std::string::npos)
		return GS::UniString ("#hibas");
	if (atoi (s.substr (0, jel).c_str ()) != projektSorszam)
		return GS::UniString ("#masik_projekt");

	rapidjson::Document d;
	d.Parse (s.c_str () + jel + 1);
	if (d.HasParseError () || !d.IsArray ())
		return GS::UniString ("#hibas");

	std::set<std::string> kulcsok;
	if (!InfoKulcsok (kulcsok))
		return GS::UniString ("#info_iras|");

	// [kulcs, megnevezés, érték]; üres kulcs = a mező még nincs a projektben, létrehozandó
	for (rapidjson::SizeType i = 0; i < d.Size (); ++i) {
		const auto& e = d[i];
		if (!e.IsArray () || e.Size () != 3 || !e[0u].IsString () || !e[1u].IsString () || !e[2u].IsString ())
			return GS::UniString ("#hibas");
		std::string kulcs = e[0u].GetString ();
		const GS::UniString nev (e[1u].GetString (), CC_UTF8);
		const GS::UniString ertek (e[2u].GetString (), CC_UTF8);

		if (kulcs.empty ()) {
			if (nev.IsEmpty ())
				return GS::UniString ("#hibas");
			GS::Guid uj;
			uj.Generate ();
			API_Guid ujGuid = GSGuid2APIGuid (uj);
			ACAPI_CallUndoableCommand (GS::UniString ("PHN Asszisztens: projektinfo"), [&] () -> GSErrCode { return ACAPI_AutoText_CreateAnAutoText (&ujGuid, nev.ToCStr ()); });
			// A hívás akkor is hibátlant jelezhet, ha nem jött létre semmi: az új kulcs a listából derül ki
			std::set<std::string> utana;
			InfoKulcsok (utana);
			for (const std::string& k : utana) {
				if (kulcsok.find (k) == kulcsok.end ())
					kulcs = k;
			}
			kulcsok = utana;
			if (kulcs.empty ())
				return GS::UniString ("#info_iras|") + nev;
		} else if (kulcsok.find (kulcs) == kulcsok.end ()) {
			return GS::UniString ("#info_iras|") + nev;
		}

		// Üres értéket az API nullptr-rel vár
		const GS::UniString k (kulcs.c_str (), CC_UTF8);
		if (Vegrehajt ([&] () -> GSErrCode { return ACAPI_AutoText_SetAnAutoText (&k, ertek.IsEmpty () ? nullptr : &ertek); }) != NoError)
			return GS::UniString ("#info_iras|") + nev;
	}
	return GS::UniString ();
}

// --- Kép, fájlok ---------------------------------------------------------------------

GS::UniString AblakKep ()
{
	API_WindowInfo ablak = {};
	if (ACAPI_Window_GetCurrentWindow (&ablak) != NoError)
		return GS::UniString ("#ablak");
	if (ablak.typeID == APIWind_MasterLayoutID)
		return GS::UniString ("#ablak");

	std::wstring ut = Mappa () + L"\\muleiras_kep.png";
	DeleteFileW (ut.c_str ());
	IO::Location hely (GS::UniString (Uni (Utf8 (ut.c_str ()))));

	API_FileSavePars fajl = {};
	fajl.fileTypeID = APIFType_PNGFile;
	fajl.file = &hely;
	API_SavePars_Picture kep = {};
	kep.colorDepth = APIColorDepth_TC24;
	kep.view2D = ablak.typeID != APIWind_3DModelID;
	kep.crop = true;
	GSErrCode err = ACAPI_ProjectOperation_Save (&fajl, &kep);
	std::string adat;
	if (err != NoError || !FajlOlvas (ut, adat) || adat.empty ())
		return GS::UniString ("#ablak");
	DeleteFileW (ut.c_str ());
	std::string uri = "data:image/png;base64," + Base64 (adat);
	return GS::UniString (uri.c_str ());
}

GS::UniString FajlMentes (const GS::UniString& param)
{
	std::string s = Utf8 (param);
	size_t jel = s.find ('\n');
	if (jel == std::string::npos)
		return GS::UniString ("#hibas");
	std::wstring nev = Szeles (s.substr (0, jel));
	for (wchar_t& c : nev) {
		if (c < 32 || wcschr (L"<>:\"/\\|?*", c) != nullptr)
			c = L'_';
	}
	size_t pont = nev.rfind (L'.');
	std::wstring kit = pont == std::wstring::npos ? std::wstring () : nev.substr (pont + 1);
	if (kit != L"docx" && kit != L"pdf" && kit != L"json" && kit != L"dxf")
		return GS::UniString ("#hibas");

	wchar_t ut[2048] = {};
	if (nev.size () >= 200)
		nev = nev.substr (0, 180) + L"." + kit;
	wcscpy_s (ut, nev.c_str ());

	// szűrő: "docx\0*.docx\0\0"
	std::wstring szuro = kit;
	szuro.push_back (L'\0');
	szuro += L"*." + kit;
	szuro.push_back (L'\0');
	szuro.push_back (L'\0');

	// kezdőmappa: a projekt mappája
	std::wstring kezdo;
	API_ProjectInfo projekt;
	if (ACAPI_ProjectOperation_Project (&projekt) == NoError && !projekt.untitled && !projekt.teamwork && projekt.projectPath != nullptr) {
		kezdo = Szeles (Utf8 (*projekt.projectPath));
		size_t per = kezdo.find_last_of (L"\\/");
		kezdo = per == std::wstring::npos ? std::wstring () : kezdo.substr (0, per);
	}

	OPENFILENAMEW ofn = {};
	ofn.lStructSize = sizeof (ofn);
	ofn.hwndOwner = GetActiveWindow ();
	ofn.lpstrFilter = szuro.c_str ();
	ofn.lpstrFile = ut;
	ofn.nMaxFile = 2048;
	ofn.lpstrInitialDir = kezdo.empty () ? nullptr : kezdo.c_str ();
	ofn.lpstrDefExt = kit.c_str ();
	ofn.Flags = OFN_OVERWRITEPROMPT | OFN_PATHMUSTEXIST | OFN_HIDEREADONLY | OFN_NOCHANGEDIR | OFN_EXPLORER;
	if (!GetSaveFileNameW (&ofn))
		return GS::UniString ("#megse");

	std::string adat = Base64Vissza (s, jel + 1);
	if (!FajlIr (ut, adat.data (), adat.size ()))
		return GS::UniString ("#fajl_iras");
	if (kit != L"json" && kit != L"dxf")
		ShellExecuteW (nullptr, L"open", ut, nullptr, nullptr, SW_SHOWNORMAL);
	return GS::UniString ();
}

// DWG → DXF a bővítmény melletti dwg2dxf\\dwg2dxf.exe-vel (LibreDWG, külön program). Az eredeti fájlhoz nem nyúl:
// másolaton, saját ideiglenes mappában dolgozik, hogy az ékezetes útvonal se zavarja. Vissza: #kód vagy üres
static std::string DwgBont (const std::wstring& ut, std::string& adat)
{
	HMODULE sajat = nullptr;
	wchar_t hely[2048] = {};
	if (!GetModuleHandleExW (GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT, reinterpret_cast<LPCWSTR> (&DwgBont), &sajat) ||
		GetModuleFileNameW (sajat, hely, 2047) == 0)
		return "#dwg_nincs";
	std::wstring mappa = hely;
	mappa = mappa.substr (0, mappa.find_last_of (L"\\/") + 1) + L"dwg2dxf\\";
	const std::wstring exe = mappa + L"dwg2dxf.exe";
	if (GetFileAttributesW (exe.c_str ()) == INVALID_FILE_ATTRIBUTES)
		return "#dwg_nincs";

	wchar_t ideigl[MAX_PATH + 1] = {};
	if (GetTempPathW (MAX_PATH, ideigl) == 0)
		return "#dwg_hiba";
	const std::wstring munka = std::wstring (ideigl) + L"phn_dwg_" + std::to_wstring (GetCurrentProcessId ()) + L"_" + std::to_wstring (GetTickCount64 ());
	if (!CreateDirectoryW (munka.c_str (), nullptr))
		return "#dwg_hiba";
	const std::wstring be = munka + L"\\be.dwg", ki = munka + L"\\ki.dxf";
	std::string kod = "#dwg_hiba";
	if (CopyFileW (ut.c_str (), be.c_str (), FALSE)) {
		SetFileAttributesW (be.c_str (), FILE_ATTRIBUTE_NORMAL);
		std::wstring sor = L"\"" + exe + L"\" -y -o ki.dxf be.dwg";
		STARTUPINFOW si = {};
		PROCESS_INFORMATION pi = {};
		si.cb = sizeof (si);
		if (CreateProcessW (exe.c_str (), &sor[0], nullptr, nullptr, FALSE, CREATE_NO_WINDOW, nullptr, munka.c_str (), &si, &pi)) {
			if (WaitForSingleObject (pi.hProcess, 60000) != WAIT_OBJECT_0) {
				TerminateProcess (pi.hProcess, 1);
				WaitForSingleObject (pi.hProcess, 5000);
			} else {
				// a figyelmeztetéses fájl is használható, ezért az eredményt nézzük, nem a visszatérési értéket
				WIN32_FILE_ATTRIBUTE_DATA info = {};
				if (GetFileAttributesExW (ki.c_str (), GetFileExInfoStandard, &info) && info.nFileSizeLow > 0) {
					if (info.nFileSizeHigh != 0 || info.nFileSizeLow > 80u * 1024u * 1024u)
						kod = "#nagy";
					else if (FajlOlvas (ki, adat) && !adat.empty ())
						kod.clear ();
				}
			}
			CloseHandle (pi.hThread);
			CloseHandle (pi.hProcess);
		}
	}
	DeleteFileW (be.c_str ());
	DeleteFileW (ki.c_str ());
	RemoveDirectoryW (munka.c_str ());
	return kod;
}

// DXF vagy DWG beolvasása: üres paraméterrel fájlválasztó, különben a megadott útvonal. Vissza: "útvonal\nbase64" vagy #kód
GS::UniString DxfBe (const GS::UniString& param)
{
	std::wstring ut = Szeles (Utf8 (param));
	if (ut.empty ()) {
		wchar_t buf[2048] = {};
		OPENFILENAMEW ofn = {};
		ofn.lStructSize = sizeof (ofn);
		ofn.hwndOwner = GetActiveWindow ();
		ofn.lpstrFilter = L"DXF, DWG\0*.dxf;*.dwg\0\0";
		ofn.lpstrFile = buf;
		ofn.nMaxFile = 2048;
		ofn.Flags = OFN_FILEMUSTEXIST | OFN_PATHMUSTEXIST | OFN_HIDEREADONLY | OFN_NOCHANGEDIR | OFN_EXPLORER;
		if (!GetOpenFileNameW (&ofn))
			return GS::UniString ("#megse");
		ut = buf;
	}
	const size_t pont = ut.rfind (L'.');
	const bool dwg = pont != std::wstring::npos && _wcsicmp (ut.c_str () + pont, L".dwg") == 0;
	if (!dwg && (pont == std::wstring::npos || _wcsicmp (ut.c_str () + pont, L".dxf") != 0))
		return GS::UniString ("#nem_dxf");
	WIN32_FILE_ATTRIBUTE_DATA info = {};
	if (!GetFileAttributesExW (ut.c_str (), GetFileExInfoStandard, &info))
		return GS::UniString ("#fajl_nincs");
	if (info.nFileSizeHigh != 0 || info.nFileSizeLow > 80u * 1024u * 1024u)
		return GS::UniString ("#nagy");
	std::string adat;
	if (dwg) {
		const std::string kod = DwgBont (ut, adat);
		if (!kod.empty ())
			return GS::UniString (kod.c_str ());
	} else if (!FajlOlvas (ut, adat) || adat.empty ())
		return GS::UniString ("#fajl_olvasas");
	return Uni (Utf8 (ut.c_str ()) + "\n" + Base64 (adat));
}

// Helyrajzi szám a Lechner Tudásközpont nyilvános keresőjéből. A paraméter GeoJSON (Point vagy Polygon) EOV-ban,
// százalékjeles kódolással; a kiszolgáló és az útvonal rögzített. Vissza: a válasz JSON-ja vagy #kód
GS::UniString HrszKeres (const GS::UniString& param)
{
	const std::string s = Utf8 (param);
	if (s.empty () || s.size () > 6000 || s.find_first_not_of ("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789%.-_") != std::string::npos)
		return GS::UniString ("#hibas");
	const std::wstring ut = L"/hrsz-terminator/api/hrsz?geojson=" + Szeles (s);
	std::string valasz;
	DWORD statusz = 0;
	HINTERNET mk = WinHttpOpen (L"PHN Asszisztens", WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY, WINHTTP_NO_PROXY_NAME, WINHTTP_NO_PROXY_BYPASS, 0);
	if (mk == nullptr)
		mk = WinHttpOpen (L"PHN Asszisztens", WINHTTP_ACCESS_TYPE_DEFAULT_PROXY, WINHTTP_NO_PROXY_NAME, WINHTTP_NO_PROXY_BYPASS, 0);
	if (mk == nullptr)
		return GS::UniString ("#nem_elerheto");
	WinHttpSetTimeouts (mk, 5000, 5000, 5000, 10000);		// a hívás idejére az Archicad vár, ezért rövid
	HINTERNET kapcsolat = WinHttpConnect (mk, L"api.lechnerkozpont.hu", INTERNET_DEFAULT_HTTPS_PORT, 0);
	HINTERNET keres = kapcsolat ? WinHttpOpenRequest (kapcsolat, L"GET", ut.c_str (), nullptr, WINHTTP_NO_REFERER, WINHTTP_DEFAULT_ACCEPT_TYPES, WINHTTP_FLAG_SECURE) : nullptr;
	if (keres != nullptr) {
		if (WinHttpSendRequest (keres, L"Accept: application/json", (DWORD) -1L, WINHTTP_NO_REQUEST_DATA, 0, 0, 0) && WinHttpReceiveResponse (keres, nullptr)) {
			DWORD meret = sizeof (statusz);
			WinHttpQueryHeaders (keres, WINHTTP_QUERY_STATUS_CODE | WINHTTP_QUERY_FLAG_NUMBER, WINHTTP_HEADER_NAME_BY_INDEX, &statusz, &meret, WINHTTP_NO_HEADER_INDEX);
			DWORD van = 0;
			while (valasz.size () < 1000000 && WinHttpQueryDataAvailable (keres, &van) && van > 0) {
				std::string darab (van, '\0');
				DWORD olvasott = 0;
				if (!WinHttpReadData (keres, &darab[0], van, &olvasott) || olvasott == 0)
					break;
				valasz.append (darab, 0, olvasott);
			}
		}
		WinHttpCloseHandle (keres);
	}
	if (kapcsolat != nullptr)
		WinHttpCloseHandle (kapcsolat);
	WinHttpCloseHandle (mk);
	return statusz == 0 || valasz.empty () ? GS::UniString ("#nem_elerheto") : Uni (valasz);
}

int ProjektSorszam ()
{
	return projektSorszam;
}

GS::UniString Megnyit (const GS::UniString& cim)
{
	const std::string u = Utf8 (cim);
	if (u.rfind ("https://njt.jog.gov.hu/jogszabaly/", 0) != 0 && u.rfind ("https://mek.hu/FILES/", 0) != 0 && u.rfind ("https://www.google.com/maps/", 0) != 0 && u != "https://geoshop.hu/" && u != "https://ekozmu.e-epites.hu/ekozmu/")
		return GS::UniString ("#cim");
	const HINSTANCE h = ShellExecuteW (nullptr, L"open", Szeles (u).c_str (), nullptr, nullptr, SW_SHOWNORMAL);
	return reinterpret_cast<INT_PTR> (h) > 32 ? GS::UniString () : GS::UniString ("#bongeszo");
}

GS::UniString Betu (const GS::UniString& fajlnev)
{
	static const std::set<std::string> engedelyezett = {
		"calibri.ttf", "calibrib.ttf", "calibrii.ttf", "calibriz.ttf",
		"arial.ttf", "arialbd.ttf", "ariali.ttf", "arialbi.ttf",
		"segoeui.ttf", "segoeuib.ttf", "segoeuii.ttf", "segoeuiz.ttf",
		"times.ttf", "timesbd.ttf", "timesi.ttf", "timesbi.ttf",
		"georgia.ttf", "georgiab.ttf", "georgiai.ttf", "georgiaz.ttf"
	};
	std::string nev = Utf8 (fajlnev);
	if (engedelyezett.find (nev) == engedelyezett.end ())
		return GS::UniString ();
	wchar_t win[MAX_PATH] = {};
	if (GetWindowsDirectoryW (win, MAX_PATH) == 0)
		return GS::UniString ();
	std::string adat;
	if (!FajlOlvas (std::wstring (win) + L"\\Fonts\\" + Szeles (nev), adat))
		return GS::UniString ();
	return GS::UniString (Base64 (adat).c_str ());
}

GS::UniString Sablonok ()
{
	std::string s;
	FajlOlvas (Mappa () + L"\\muleiras_sablonok.json", s);
	return Uni (s);
}

GS::UniString SablonMentes (const GS::UniString& json)
{
	std::string s = Utf8 (json);
	std::wstring ut = Mappa () + L"\\muleiras_sablonok.json";
	std::wstring uj = ut + L".uj";
	if (!FajlIr (uj, s.data (), s.size ()) || !MoveFileExW (uj.c_str (), ut.c_str (), MOVEFILE_REPLACE_EXISTING))
		return GS::UniString ("#fajl_iras");
	return GS::UniString ();
}

GS::UniString OldalCime ()
{
	std::wstring mappa = Mappa () + L"\\muleiras";
	CreateDirectoryW (mappa.c_str (), nullptr);
	static const struct { short id; const wchar_t* nev; } fajlok[] = {
		{ ID_MULEIRAS_HTML, L"Muleiras.html" }, { ID_MULEIRAS_JS, L"Muleiras.js" }, { ID_MULEIRAS_SABLON, L"MuleirasSablon.js" }, { ID_MULEIRAS_SZABALY, L"MuleirasSzabaly.js" },
		{ ID_TERVELL_LISTA, L"TervellLista.js" }, { ID_TERVELL_JS, L"MuleirasTervell.js" }, { ID_RAJZ_JS, L"MuleirasRajz.js" }, { ID_JOG_JS, L"MuleirasJog.js" }, { ID_TEREP_JS, L"MuleirasTerep.js" }, { ID_AUTO_JS, L"MuleirasAuto.js" }, { ID_GEOD_JS, L"MuleirasGeod.js" }, { ID_TETO_JS, L"MuleirasTeto.js" }, { ID_HELY_JS, L"MuleirasHely.js" }, { ID_TELEK_JS, L"MuleirasTelek.js" }, { ID_KOZMU_JS, L"MuleirasKozmu.js" }, { ID_KEPFEL_JS, L"MuleirasKepfel.js" }, { ID_CSARNOK_JS, L"MuleirasCsarnok.js" }, { ID_CSARNOKR_JS, L"MuleirasCsarnokRajz.js" }, { ID_CSARNOKS_JS, L"MuleirasCsarnokStat.js" }, { ID_CSARNOKM_JS, L"MuleirasCsarnokMag.js" }, { ID_CSARNOKG_JS, L"MuleirasCsarnokGep.js" }, { ID_CSARNOKF_JS, L"MuleirasCsarnokFust.js" }, { ID_CSARNOKB_JS, L"MuleirasCsarnokSzoc.js" }, { ID_CSARNOKL_JS, L"MuleirasCsarnokLak.js" }, { ID_TERVLAP_JS, L"MuleirasTervlap.js" }, { ID_CSARNOKAR_JS, L"MuleirasCsarnokAr.js" }, { ID_CSARNOKNY_JS, L"MuleirasCsarnokNyil.js" }, { ID_CIMKE_JS, L"MuleirasCimke.js" }, { ID_KORNY_JS, L"MuleirasCsarnokKorny.js" }, { ID_TUZ_JS, L"MuleirasTuz.js" },
		{ ID_DOCX_JS, L"docx.js" }, { ID_PDFMAKE_JS, L"pdfmake.js" }, { ID_VFS_JS, L"vfs_fonts.js" }
	};
	for (const auto& f : fajlok) {
		GSHandle adat = RSLoadResource ('DATA', ACAPI_GetOwnResModule (), f.id);
		if (adat == nullptr)
			return GS::UniString ();
		bool ok = FajlIr (mappa + L"\\" + f.nev, *adat, (size_t) BMhGetSize (adat));
		BMhKill (&adat);
		if (!ok)
			return GS::UniString ();
	}

	std::string ut = Utf8 ((mappa + L"\\Muleiras.html").c_str ());
	std::string cim = "file:///";
	for (char c : ut) {
		unsigned char u = (unsigned char) c;
		if (c == '\\') {
			cim += '/';
		} else if ((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9') || strchr ("/:.-_~", c) != nullptr) {
			cim += c;
		} else {
			char h[8] = {};
			snprintf (h, sizeof (h), "%%%02X", (unsigned int) u);
			cim += h;
		}
	}
	return GS::UniString (cim.c_str ());
}

}
