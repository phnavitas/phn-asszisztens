#include "Terv.hpp"

#include <algorithm>
#include <chrono>
#include <cmath>
#include <functional>
#include <map>
#include <string>
#include <vector>

#include "document.h"
#include "writer.h"
#include "stringbuffer.h"

namespace Terv {

typedef rapidjson::Writer<rapidjson::StringBuffer> Iro;

struct Pont { double x; double y; };

struct Test {
	std::vector<Pont>	burok;		// az alaprajzi vetület domború burka
	double				z0 = 0.0;
	double				z1 = 0.0;
	bool				van = false;
};

static std::string Utf8 (const GS::UniString& u)
{
	return std::string (u.ToCStr (CC_UTF8).Get ());
}

static double Kerek (double v)
{
	return std::isfinite (v) ? std::round (v * 10000.0) / 10000.0 : 0.0;
}

static void Szam (Iro& w, const char* nev, double v)
{
	w.Key (nev);
	w.Double (Kerek (v));
}

static void Egesz (Iro& w, const char* nev, int v)
{
	w.Key (nev);
	w.Int (v);
}

static void Mezo (Iro& w, const char* nev, const std::string& v)
{
	w.Key (nev);
	w.String (v.c_str (), (rapidjson::SizeType) v.size ());
}

static void Azonosito (Iro& w, const char* nev, const API_Guid& g)
{
	Mezo (w, nev, Utf8 (APIGuidToString (g)));
}

static void PontIr (Iro& w, double x, double y)
{
	w.StartArray ();
	w.Double (Kerek (x));
	w.Double (Kerek (y));
	w.EndArray ();
}

static void PontokIr (Iro& w, const char* nev, const std::vector<Pont>& l)
{
	w.Key (nev);
	w.StartArray ();
	for (const Pont& p : l)
		PontIr (w, p.x, p.y);
	w.EndArray ();
}

// --- Mértan ----------------------------------------------------------------------------

static std::vector<Pont> Burok (std::vector<Pont> p)
{
	std::sort (p.begin (), p.end (), [] (const Pont& a, const Pont& b) { return a.x < b.x || (a.x == b.x && a.y < b.y); });
	p.erase (std::unique (p.begin (), p.end (), [] (const Pont& a, const Pont& b) { return a.x == b.x && a.y == b.y; }), p.end ());
	if (p.size () < 3)
		return p;
	auto kereszt = [] (const Pont& o, const Pont& a, const Pont& b) { return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x); };
	std::vector<Pont> h (2 * p.size ());
	size_t k = 0;
	for (size_t i = 0; i < p.size (); ++i) {
		while (k >= 2 && kereszt (h[k - 2], h[k - 1], p[i]) <= 1e-9)
			--k;
		h[k++] = p[i];
	}
	for (size_t i = p.size () - 1, t = k + 1; i > 0; --i) {
		while (k >= t && kereszt (h[k - 2], h[k - 1], p[i - 1]) <= 1e-9)
			--k;
		h[k++] = p[i - 1];
	}
	h.resize (k - 1);
	return h;
}

// Az elem 3D-testeinek alaprajzi burka és magassági határai
static Test ElemTest (const API_Elem_Head& fej)
{
	Test t;
	API_ElemInfo3D info = {};
	if (ACAPI_ModelAccess_Get3DInfo (fej, &info) != NoError)
		return t;
	std::vector<Pont> pontok;
	for (Int32 b = info.fbody; b > 0 && b <= info.lbody; ++b) {
		API_Component3D k = {};
		k.header.typeID = API_BodyID;
		k.header.index = b;
		if (ACAPI_ModelAccess_GetComponent (&k) != NoError || k.body.nPgon == 0)
			continue;
		const API_BodyType test = k.body;
		const double* m = test.tranmat.tmx;
		for (Int32 v = 1; v <= test.nVert; ++v) {
			API_Component3D c = {};
			c.header.typeID = API_VertID;
			c.header.index = v;
			if (ACAPI_ModelAccess_GetComponent (&c) != NoError)
				continue;
			const double x = m[0] * c.vert.x + m[1] * c.vert.y + m[2] * c.vert.z + m[3];
			const double y = m[4] * c.vert.x + m[5] * c.vert.y + m[6] * c.vert.z + m[7];
			const double z = m[8] * c.vert.x + m[9] * c.vert.y + m[10] * c.vert.z + m[11];
			if (!t.van) {
				t.z0 = t.z1 = z;
				t.van = true;
			}
			t.z0 = std::min (t.z0, z);
			t.z1 = std::max (t.z1, z);
			Pont p = { Kerek (x), Kerek (y) };
			pontok.push_back (p);
		}
		if (pontok.size () > 4000)
			pontok = Burok (pontok);
	}
	t.burok = Burok (pontok);
	return t;
}

// Gyors közelítés 3D-átalakítás nélkül: a befoglaló téglalap; elforgatott oszlopnál a tengelyhez igazítva
static Test DobozTest (const API_Elem_Head& fej, double szog = 0.0)
{
	Test t;
	API_Box3D b = {};
	if (ACAPI_Element_CalcBounds (&fej, &b) != NoError || b.xMax <= b.xMin || b.yMax <= b.yMin)
		return t;
	const double c = std::fabs (std::cos (szog));
	const double s = std::fabs (std::sin (szog));
	if (c > 0.02 && s > 0.02) {
		const double f = ((b.xMax - b.xMin) + (b.yMax - b.yMin)) / 4.0 / (c + s);
		const double kx = (b.xMin + b.xMax) / 2.0;
		const double ky = (b.yMin + b.yMax) / 2.0;
		for (int i = 0; i < 4; ++i) {
			const double x = i == 0 || i == 3 ? -f : f;
			const double y = i < 2 ? -f : f;
			t.burok.push_back ({ kx + x * std::cos (szog) - y * std::sin (szog), ky + x * std::sin (szog) + y * std::cos (szog) });
		}
	} else {
		t.burok = { { b.xMin, b.yMin }, { b.xMax, b.yMin }, { b.xMax, b.yMax }, { b.xMin, b.yMax } };
	}
	t.z0 = b.zMin;
	t.z1 = b.zMax;
	t.van = true;
	return t;
}

static void TestIr (Iro& w, const Test& t)
{
	if (!t.van)
		return;
	PontokIr (w, "p", t.burok);
	Szam (w, "z0", t.z0);
	Szam (w, "z1", t.z1);
}

// Két pont közti ív közbenső pontjai
static void IvPontok (const API_Coord& a, const API_Coord& b, double szog, std::vector<Pont>& ki)
{
	const double dx = b.x - a.x;
	const double dy = b.y - a.y;
	const double h = std::sqrt (dx * dx + dy * dy);
	if (h < 1e-6 || std::fabs (szog) < 1e-4)
		return;
	const double t = h / 2.0 / std::tan (szog / 2.0);
	const double kx = (a.x + b.x) / 2.0 - dy / h * t;
	const double ky = (a.y + b.y) / 2.0 + dx / h * t;
	const int n = std::max (2, (int) std::ceil (std::fabs (szog) / 0.2));
	for (int i = 1; i < n; ++i) {
		const double f = szog * i / n;
		Pont p = { kx + (a.x - kx) * std::cos (f) - (a.y - ky) * std::sin (f), ky + (a.x - kx) * std::sin (f) + (a.y - ky) * std::cos (f) };
		ki.push_back (p);
	}
}

// Sokszög a memóból: az első a külső kontúr, a többi lyuk. A csúcsok 1-től számozódnak, a kontúr zárva van.
static std::vector<std::vector<Pont>> Konturok (const API_ElementMemo& memo)
{
	std::vector<std::vector<Pont>> ki;
	if (memo.coords == nullptr || memo.pends == nullptr)
		return ki;
	const Int32 nPont = (Int32) (BMGetHandleSize (reinterpret_cast<GSHandle> (memo.coords)) / sizeof (API_Coord));
	const Int32 nVeg = (Int32) (BMGetHandleSize (reinterpret_cast<GSHandle> (memo.pends)) / sizeof (Int32));
	const Int32 nIv = memo.parcs == nullptr ? 0 : (Int32) (BMGetHandleSize (reinterpret_cast<GSHandle> (memo.parcs)) / sizeof (API_PolyArc));
	for (Int32 k = 1; k < nVeg; ++k) {
		const Int32 elso = (*memo.pends)[k - 1] + 1;
		const Int32 utolso = (*memo.pends)[k];
		std::vector<Pont> l;
		for (Int32 i = elso; i < utolso && i + 1 < nPont; ++i) {
			const API_Coord& a = (*memo.coords)[i];
			Pont p = { a.x, a.y };
			l.push_back (p);
			for (Int32 j = 0; j < nIv; ++j) {
				if ((*memo.parcs)[j].begIndex == i)
					IvPontok (a, (*memo.coords)[i + 1], (*memo.parcs)[j].arcAngle, l);
			}
		}
		if (l.size () >= 3)
			ki.push_back (l);
	}
	return ki;
}

static void KonturokIr (Iro& w, const API_Guid& g)
{
	API_ElementMemo memo = {};
	std::vector<std::vector<Pont>> k;
	if (ACAPI_Element_GetMemo (g, &memo, APIMemoMask_Polygon) == NoError)
		k = Konturok (memo);
	ACAPI_DisposeElemMemoHdls (&memo);
	if (!k.empty ())
		PontokIr (w, "p", k[0]);
	w.Key ("ly");
	w.StartArray ();
	for (size_t i = 1; i < k.size (); ++i) {
		w.StartArray ();
		for (const Pont& p : k[i])
			PontIr (w, p.x, p.y);
		w.EndArray ();
	}
	w.EndArray ();
}

// --- Elemek ------------------------------------------------------------------------------

typedef std::map<int, double> SzintMagassag;

static SzintMagassag Szintek ()
{
	SzintMagassag m;
	API_StoryInfo sz = {};
	if (ACAPI_ProjectSetting_GetStorySettings (&sz) == NoError && sz.data != nullptr) {
		for (short i = 0; i <= sz.lastStory - sz.firstStory; ++i)
			m[(*sz.data)[i].index] = (*sz.data)[i].level;
		BMKillHandle (reinterpret_cast<GSHandle*> (&sz.data));
	}
	return m;
}

static double SzintZ (const SzintMagassag& m, int i)
{
	auto it = m.find (i);
	return it == m.end () ? 0.0 : it->second;
}

static std::string ElemNev (const API_Guid& g)
{
	GS::UniString id;
	ACAPI_Element_GetElementInfoString (&g, &id);
	return Utf8 (id);
}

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

static std::map<Int32, std::string> nevek;		// futásonként ürül

static std::string KonyvtariNev (Int32 index)
{
	auto it = nevek.find (index);
	if (it != nevek.end ())
		return it->second;
	API_LibPart lp = {};
	lp.index = index;
	std::string nev;
	if (ACAPI_LibraryPart_Get (&lp) == NoError)
		nev = Utf8 (GS::UniString (lp.docu_UName));
	delete lp.location;
	nevek[index] = nev;
	return nev;
}

// A falak vastagságának helye a referenciavonalhoz képest. Profilonként és rétegrendenként állandó,
// ezért egy-egy hosszú, tengelypárhuzamos falon mérjük meg, a többi ebből számolható.
static std::map<std::string, double> falEltolas;

static double FalEltolas (const API_Element& e, double hx, double hy, double h)
{
	const API_WallType& f = e.wall;
	const std::string kulcs = std::to_string ((int) f.modelElemStructureType) + "|" +
		std::to_string ((f.modelElemStructureType == API_ProfileStructure ? f.profileAttr : f.modelElemStructureType == API_CompositeStructure ? f.composite : f.buildingMaterial).ToInt32_Deprecated ()) + "|" +
		std::to_string ((int) f.referenceLineLocation) + "|" + (f.flipped ? "1" : "0") + "|" + std::to_string ((int) std::lround (f.thickness * 1000.0)) + "|" + std::to_string ((int) std::lround (f.offset * 1000.0));
	auto it = falEltolas.find (kulcs);
	if (it != falEltolas.end ())
		return it->second;
	API_Box3D b = {};
	if (ACAPI_Element_CalcBounds (&e.header, &b) != NoError || b.xMax <= b.xMin)
		return 0.0;
	double o = ((b.xMin + b.xMax) / 2.0 - (f.begC.x + f.endC.x) / 2.0) * -hy / h + ((b.yMin + b.yMax) / 2.0 - (f.begC.y + f.endC.y) / 2.0) * hx / h;
	o = std::max (-f.thickness, std::min (f.thickness, o));
	if (h > 1.5 && std::fabs (hx * hy) < 0.01 * h * h)
		falEltolas[kulcs] = o;
	return o;
}

static void Fal (Iro& w, const API_Element& e, double szintZ)
{
	const API_WallType& f = e.wall;
	const double hx = f.endC.x - f.begC.x;
	const double hy = f.endC.y - f.begC.y;
	const double h = std::sqrt (hx * hx + hy * hy);
	Szam (w, "v", f.thickness);
	Test t;
	if (f.type == APIWtyp_Poly) {
		API_ElementMemo memo = {};
		if (ACAPI_Element_GetMemo (e.header.guid, &memo, APIMemoMask_Polygon) == NoError) {
			const std::vector<std::vector<Pont>> k = Konturok (memo);
			if (!k.empty ())
				t.burok = Burok (k[0]);
		}
		ACAPI_DisposeElemMemoHdls (&memo);
	} else if (h > 1e-6) {
		const double o = std::fabs (f.angle) > 1e-6 ? 0.0 : FalEltolas (e, hx, hy, h);
		const double nx = -hy / h;
		const double ny = hx / h;
		const double a = o - f.thickness / 2.0;
		const double b = o + f.thickness / 2.0;
		t.burok = { { f.begC.x + nx * a, f.begC.y + ny * a }, { f.endC.x + nx * a, f.endC.y + ny * a }, { f.endC.x + nx * b, f.endC.y + ny * b }, { f.begC.x + nx * b, f.begC.y + ny * b } };
	}
	t.z0 = szintZ + f.bottomOffset;
	t.z1 = t.z0 + f.height;
	t.van = !t.burok.empty ();
	TestIr (w, t);
	if (std::fabs (f.angle) > 1e-6) {
		std::vector<Pont> iv = { { f.begC.x, f.begC.y } };
		IvPontok (f.begC, f.endC, f.angle, iv);
		iv.push_back ({ f.endC.x, f.endC.y });
		PontokIr (w, "iv", iv);
	}
}

static API_Coord LepcsoPont (const API_Plane3D& s, const API_Coord& c)
{
	API_Coord p;
	p.x = s.basePoint.x + s.axisX.x * c.x + s.axisY.x * c.y;
	p.y = s.basePoint.y + s.axisX.y * c.x + s.axisY.y * c.y;
	return p;
}

static Int32 VonalVege (API_Coord** coords, Int32** pends)
{
	if (coords == nullptr)
		return 0;
	const Int32 n = (Int32) (BMGetHandleSize (reinterpret_cast<GSHandle> (coords)) / sizeof (API_Coord));
	if (pends != nullptr && BMGetHandleSize (reinterpret_cast<GSHandle> (pends)) / sizeof (Int32) > 1 && (*pends)[1] < n)
		return (*pends)[1];
	return n - 1;
}

static void Lepcso (Iro& w, const API_Element& e)
{
	Mezo (w, "id", ElemNev (e.header.guid));
	Egesz (w, "fok", (int) e.stair.stepNum);
	Egesz (w, "jarolap", (int) e.stair.treadNum);
	Szam (w, "m", e.stair.riserHeight);
	Szam (w, "bel", e.stair.treadDepth);
	Szam (w, "kar", e.stair.flightWidth);
	Szam (w, "h", e.stair.totalHeight);
	Szam (w, "z", e.stair.basePlane.basePoint.z);

	API_ElementMemo memo = {};
	if (ACAPI_Element_GetMemo (e.header.guid, &memo, APIMemoMask_All) == NoError) {
		// járóvonal: pontok és a szakaszok fajtája (0 lépcsőfok, 1 pihenő)
		const API_StairPolylineData& v = memo.stairWalkingLine;
		const Int32 vege = VonalVege (v.coords, v.pends);
		w.Key ("jv");
		w.StartArray ();
		for (Int32 i = 1; i <= vege; ++i) {
			const API_Coord p = LepcsoPont (e.stair.basePlane, (*v.coords)[i]);
			PontIr (w, p.x, p.y);
		}
		w.EndArray ();
		w.Key ("jvt");
		w.StartArray ();
		const Int32 nEl = v.edgeData == nullptr ? 0 : (Int32) (BMGetPtrSize (reinterpret_cast<GSPtr> (v.edgeData)) / sizeof (API_StairPolylineEdgeData));
		for (Int32 i = 1; i < vege; ++i)
			w.Int (i < nEl && v.edgeData[i].segmentType != APIST_StepsSegment ? 1 : 0);
		w.EndArray ();
		// a pihenő járólapok száma: a járóvonal nem mindig jelöli külön a pihenőt
		if (memo.stairTreads != nullptr) {
			const UInt32 n = (UInt32) (BMGetPtrSize (reinterpret_cast<GSPtr> (memo.stairTreads)) / sizeof (API_StairTreadType));
			int piheno = 0;
			// járólaponként a közepe, a szerepe (1 pihenő) és a sorszáma: ebből jönnek a karok és a pihenők
			w.Key ("jl");
			w.StartArray ();
			for (UInt32 i = 0; i < n; ++i) {
				const bool pih = memo.stairTreads[i].role == APISR_Landing;
				piheno += pih ? 1 : 0;
				API_Elem_Head fej = memo.stairTreads[i].head;
				API_Box3D b = {};
				if (ACAPI_Element_CalcBounds (&fej, &b) != NoError || b.xMax <= b.xMin || b.yMax <= b.yMin)
					continue;
				w.StartArray ();
				w.Double (std::round ((b.xMin + b.xMax) * 500.0) / 1000.0);
				w.Double (std::round ((b.yMin + b.yMax) * 500.0) / 1000.0);
				w.Int (pih ? 1 : 0);
				w.Int ((int) memo.stairTreads[i].sequenceNumber);
				w.EndArray ();
			}
			w.EndArray ();
			Egesz (w, "pihdb", piheno);
		}
		for (int o = 0; o < 2; ++o) {
			const API_StairBoundaryData& b = memo.stairBoundary[o];
			const Int32 bv = VonalVege (b.coords, b.pends);
			w.Key (o == 0 ? "bal" : "jobb");
			w.StartArray ();
			for (Int32 i = 1; i <= bv; ++i) {
				const API_Coord p = LepcsoPont (e.stair.basePlane, (*b.coords)[i]);
				PontIr (w, p.x, p.y);
			}
			w.EndArray ();
		}
	}
	ACAPI_DisposeElemMemoHdls (&memo);
}

static void Korlat (Iro& w, const API_Element& e, double szintZ)
{
	Szam (w, "z", szintZ + e.railing.bottomOffset);
	Szam (w, "mag", e.railing.defSegment.height);
	API_ElementMemo memo = {};
	if (ACAPI_Element_GetMemo (e.header.guid, &memo, APIMemoMask_Polygon | APIMemoMask_RailingSegment | APIMemoMask_RailingNode) == NoError) {
		w.Key ("v");
		w.StartArray ();
		if (memo.coords != nullptr) {
			const Int32 n = std::min ((Int32) (BMGetHandleSize (reinterpret_cast<GSHandle> (memo.coords)) / sizeof (API_Coord)) - 1, (Int32) e.railing.nVertices);
			for (Int32 i = 1; i <= n; ++i)
				PontIr (w, (*memo.coords)[i].x, (*memo.coords)[i].y);
		}
		w.EndArray ();
		w.Key ("mk");			// szakaszonkénti magasság
		w.StartArray ();
		if (memo.railingSegments != nullptr) {
			const UInt32 n = std::min ((UInt32) (BMGetPtrSize (reinterpret_cast<GSPtr> (memo.railingSegments)) / sizeof (API_RailingSegmentType)), e.railing.nSegments);
			for (UInt32 i = 0; i < n; ++i)
				w.Double (memo.railingSegments[i].visible ? Kerek (memo.railingSegments[i].height) : 0.0);
		}
		w.EndArray ();
		w.Key ("cs");			// csomópontok emelése
		w.StartArray ();
		if (memo.railingNodes != nullptr) {
			const UInt32 n = std::min ((UInt32) (BMGetPtrSize (reinterpret_cast<GSPtr> (memo.railingNodes)) / sizeof (API_RailingNodeType)), e.railing.nNodes);
			for (UInt32 i = 0; i < n; ++i)
				w.Double (Kerek (memo.railingNodes[i].elevation));
		}
		w.EndArray ();
	}
	ACAPI_DisposeElemMemoHdls (&memo);
}

static void Kapcsolat (Iro& w, const API_Guid& g)
{
	API_CWPanelRelation r = {};
	w.Key ("zk");
	w.StartArray ();
	if (ACAPI_Element_GetRelations (g, API_ElemType (API_ZoneID), &r) == NoError) {
		for (const API_Guid& z : { r.fromRoom, r.toRoom }) {
			if (z != APINULLGuid)
				w.String (Utf8 (APIGuidToString (z)).c_str ());
		}
	}
	w.EndArray ();
}

// A nyílászáró könyvtári paraméterei: szabad nyílás, szárny, tok, üveg
static void NyilasPar (Iro& w, const API_Guid& g)
{
	static const std::map<std::string, const char*> kell = {
		{ "ac_egress_width", "tbs" }, { "ac_egress_height", "tbm" }, { "ac_leaf_width", "lap" }, { "gs_SecondLeaf_w", "lap2" },
		{ "gs_leaf_optype_m", "nyit" }, { "gs_list_glassarea", "uveg" }, { "gs_frame_width", "tok" }, { "gs_sash_width", "szarny" },
		{ "gs_sidelight_width_left", "oldb" }, { "gs_sidelight_width_right", "oldj" }
	};
	API_ElementMemo memo = {};
	if (ACAPI_Element_GetMemo (g, &memo, APIMemoMask_AddPars) == NoError && memo.params != nullptr) {
		const Int32 n = (Int32) (BMGetHandleSize (reinterpret_cast<GSHandle> (memo.params)) / sizeof (API_AddParType));
		for (Int32 i = 0; i < n; ++i) {
			const API_AddParType& p = (*memo.params)[i];
			if (p.typeID == APIParT_CString || p.typeMod == API_ParArray)
				continue;
			const auto it = kell.find (p.name);
			if (it != kell.end ())
				Szam (w, it->second, p.value.real);
		}
	}
	ACAPI_DisposeElemMemoHdls (&memo);
}

// Függönyfal: a szakaszok alapvonala és magassága
static void Fuggofal (Iro& w, const API_Element& e)
{
	Szam (w, "v", e.curtainWall.nominalWidth);
	API_Box3D b = {};
	if (ACAPI_Element_CalcBounds (&e.header, &b) == NoError) {
		Szam (w, "z0", b.zMin);
		Szam (w, "z1", b.zMax);
	}
	API_ElementMemo memo = {};
	w.Key ("vo");
	w.StartArray ();
	if (ACAPI_Element_GetMemo (e.header.guid, &memo, APIMemoMask_CWallSegments) == NoError && memo.cWallSegments != nullptr) {
		const UInt32 n = (UInt32) (BMGetPtrSize (reinterpret_cast<GSPtr> (memo.cWallSegments)) / sizeof (API_CWSegmentType));
		for (UInt32 i = 0; i < n; ++i) {
			w.StartArray ();
			PontIr (w, memo.cWallSegments[i].begC.x, memo.cWallSegments[i].begC.y);
			PontIr (w, memo.cWallSegments[i].endC.x, memo.cWallSegments[i].endC.y);
			w.EndArray ();
		}
	}
	w.EndArray ();
	ACAPI_DisposeElemMemoHdls (&memo);
	Test t;
	t.van = b.xMax > b.xMin && b.yMax > b.yMin;
	if (t.van)
		PontokIr (w, "p", { { b.xMin, b.yMin }, { b.xMax, b.yMin }, { b.xMax, b.yMax }, { b.xMin, b.yMax } });
}

// Alaprajzi szintkóta: helye, mért értéke és kiírt szövege
static void Szintkota (Iro& w, const API_Element& e)
{
	w.Key ("k");
	PontIr (w, e.levelDimension.loc.x, e.levelDimension.loc.y);
	if (e.levelDimension.level > -10000.0)
		Szam (w, "m", e.levelDimension.level);
	API_Element x = {};
	GS::UniString szoveg;
	x.header.guid = e.header.guid;
	x.levelDimension.note1.contentUStr = &szoveg;
	if (e.levelDimension.note1.contentType == API_NoteContent_Custom && ACAPI_Element_Get (&x) == NoError) {
		if (szoveg.IsEmpty ())
			szoveg = GS::UniString (e.levelDimension.note1.content);
		Mezo (w, "t", Utf8 (szoveg));
	}
}

// Ablak vagy ajtó (azonos szerkezet)
static void Nyilas (Iro& w, const API_Element& e, const SzintMagassag& szintek)
{
	const API_WindowType& n = e.header.type.typeID == API_DoorID ? reinterpret_cast<const API_WindowType&> (e.door) : e.window;
	Mezo (w, "id", ElemNev (e.header.guid));
	Mezo (w, "nev", KonyvtariNev (n.openingBase.libInd));
	Szam (w, "sze", n.openingBase.width);
	Szam (w, "mag", n.openingBase.height);
	Szam (w, "par", n.lower);
	API_Element fal = {};
	fal.header.guid = n.owner;
	if (ACAPI_Element_Get (&fal) == NoError && fal.header.type.typeID == API_WallID) {
		Azonosito (w, "fal", n.owner);
		const double hx = fal.wall.endC.x - fal.wall.begC.x;
		const double hy = fal.wall.endC.y - fal.wall.begC.y;
		const double h = std::sqrt (hx * hx + hy * hy);
		if (h > 1e-6 && std::fabs (fal.wall.angle) < 1e-6) {
			w.Key ("k");
			PontIr (w, fal.wall.begC.x + hx / h * n.objLoc, fal.wall.begC.y + hy / h * n.objLoc);
			w.Key ("ir");
			PontIr (w, hx / h, hy / h);
		}
		Szam (w, "fv", fal.wall.thickness);
		Szam (w, "z", SzintZ (szintek, fal.header.floorInd) + fal.wall.bottomOffset + n.lower);
	}
	NyilasPar (w, e.header.guid);
	Kapcsolat (w, e.header.guid);
}

static void Terep (Iro& w, const API_Element& e, double szintZ)
{
	const double alap = szintZ + e.mesh.level;
	API_ElementMemo memo = {};
	w.Key ("pt");
	w.StartArray ();
	if (ACAPI_Element_GetMemo (e.header.guid, &memo, APIMemoMask_Polygon | APIMemoMask_MeshPolyZ | APIMemoMask_MeshLevel) == NoError) {
		auto ir = [&] (double x, double y, double z) {
			w.StartArray ();
			w.Double (Kerek (x));
			w.Double (Kerek (y));
			w.Double (Kerek (z));
			w.EndArray ();
		};
		if (memo.coords != nullptr && memo.meshPolyZ != nullptr) {
			const Int32 n = std::min ((Int32) (BMGetHandleSize (reinterpret_cast<GSHandle> (memo.coords)) / sizeof (API_Coord)), (Int32) (BMGetHandleSize (reinterpret_cast<GSHandle> (memo.meshPolyZ)) / sizeof (double)));
			for (Int32 i = 1; i < n; ++i)
				ir ((*memo.coords)[i].x, (*memo.coords)[i].y, alap + (*memo.meshPolyZ)[i]);
		}
		if (memo.meshLevelCoords != nullptr) {
			const Int32 n = (Int32) (BMGetHandleSize (reinterpret_cast<GSHandle> (memo.meshLevelCoords)) / sizeof (API_MeshLevelCoord));
			for (Int32 i = 0; i < n; ++i)
				ir ((*memo.meshLevelCoords)[i].c.x, (*memo.meshLevelCoords)[i].c.y, alap + (*memo.meshLevelCoords)[i].c.z);
		}
	}
	w.EndArray ();
	ACAPI_DisposeElemMemoHdls (&memo);
	KonturokIr (w, e.header.guid);
}

// Terepháló a tereprendezéshez: a kontúrok és a törésvonalak külön, minden pont magassággal; az ív mentén egyenletesen
static void TerepVonalak (Iro& w, const API_Element& e, double szintZ)
{
	const double alap = szintZ + e.mesh.level;
	API_ElementMemo memo = {};
	auto ir = [&] (double x, double y, double z) {
		w.StartArray ();
		w.Double (Kerek (x));
		w.Double (Kerek (y));
		w.Double (Kerek (z));
		w.EndArray ();
	};
	Mezo (w, "lay", AttrNev (API_LayerID, e.header.layer));
	w.Key ("lat");
	w.Bool (ACAPI_Element_Filter (e.header.guid, APIFilt_OnVisLayer));
	const bool van = ACAPI_Element_GetMemo (e.header.guid, &memo, APIMemoMask_Polygon | APIMemoMask_MeshPolyZ | APIMemoMask_MeshLevel) == NoError;
	Int32 nVeg = 0;
	if (van && memo.coords != nullptr && memo.pends != nullptr && memo.meshPolyZ != nullptr)
		nVeg = (Int32) (BMGetHandleSize (reinterpret_cast<GSHandle> (memo.pends)) / sizeof (Int32));
	const Int32 nPont = nVeg == 0 ? 0 : std::min ((Int32) (BMGetHandleSize (reinterpret_cast<GSHandle> (memo.coords)) / sizeof (API_Coord)), (Int32) (BMGetHandleSize (reinterpret_cast<GSHandle> (memo.meshPolyZ)) / sizeof (double)));
	const Int32 nIv = memo.parcs == nullptr ? 0 : (Int32) (BMGetHandleSize (reinterpret_cast<GSHandle> (memo.parcs)) / sizeof (API_PolyArc));
	auto kontur = [&] (Int32 k) {
		w.StartArray ();
		for (Int32 i = (*memo.pends)[k - 1] + 1; i < (*memo.pends)[k] && i + 1 < nPont; ++i) {
			const double z = (*memo.meshPolyZ)[i];
			const double kz = (*memo.meshPolyZ)[i + 1];
			ir ((*memo.coords)[i].x, (*memo.coords)[i].y, alap + z);
			for (Int32 j = 0; j < nIv; ++j) {
				if ((*memo.parcs)[j].begIndex != i)
					continue;
				std::vector<Pont> iv;
				IvPontok ((*memo.coords)[i], (*memo.coords)[i + 1], (*memo.parcs)[j].arcAngle, iv);
				for (size_t n = 0; n < iv.size (); ++n)
					ir (iv[n].x, iv[n].y, alap + z + (kz - z) * (double) (n + 1) / (double) (iv.size () + 1));
			}
		}
		w.EndArray ();
	};
	w.Key ("p3");
	if (nVeg > 1)
		kontur (1);
	else {
		w.StartArray ();
		w.EndArray ();
	}
	w.Key ("ly3");
	w.StartArray ();
	for (Int32 k = 2; k < nVeg; ++k)
		kontur (k);
	w.EndArray ();
	w.Key ("gl");
	w.StartArray ();
	if (van && memo.meshLevelCoords != nullptr) {
		const Int32 n = (Int32) (BMGetHandleSize (reinterpret_cast<GSHandle> (memo.meshLevelCoords)) / sizeof (API_MeshLevelCoord));
		const Int32 nv = memo.meshLevelEnds == nullptr ? 0 : (Int32) (BMGetHandleSize (reinterpret_cast<GSHandle> (memo.meshLevelEnds)) / sizeof (Int32));
		Int32 i = 0;
		for (Int32 v = 0; v <= nv && i < n; ++v) {			// a végek a vonalak utáni első pontot adják; ami kimarad, egyben megy
			const Int32 vege = v < nv ? std::min (n, (*memo.meshLevelEnds)[v]) : n;
			if (vege <= i)
				continue;
			w.StartArray ();
			for (; i < vege; ++i)
				ir ((*memo.meshLevelCoords)[i].c.x, (*memo.meshLevelCoords)[i].c.y, alap + (*memo.meshLevelCoords)[i].c.z);
			w.EndArray ();
		}
	}
	w.EndArray ();
	ACAPI_DisposeElemMemoHdls (&memo);
}

// Telekhatár, építési hely, zöldfelület: 2D vonalak és kitöltések, amelyeket a fólia neve jelöl ki. Rejtett fóliáról is jönnek.
static bool HatarFolia (API_AttributeIndex folia)
{
	const GS::UniString n (AttrNev (API_LayerID, folia).c_str (), CC_UTF8);
	for (const char* s : { "telek", "be\xC3\xA9p\xC3\xADt", "\xC3\xA9p\xC3\xADt\xC3\xA9si hely", "z\xC3\xB6ldfel" }) {
		if (n.Contains (GS::UniString (s, CC_UTF8), GS::UniString::CaseInsensitive))
			return true;
	}
	return false;
}

// Az idegen nevű fóliáról csak a zárt vonallánc jön: ha a telekhatár máshol van, a fólia kiválasztható
static bool ZartVonallanc (const API_Element& e)
{
	if (e.header.type.typeID != API_PolyLineID || e.polyLine.poly.nCoords < 4 || e.polyLine.poly.nCoords > 2000)
		return false;
	API_ElementMemo memo = {};
	bool zart = false;
	if (ACAPI_Element_GetMemo (e.header.guid, &memo, APIMemoMask_Polygon) == NoError && memo.coords != nullptr) {
		const Int32 n = (Int32) (BMGetHandleSize (reinterpret_cast<GSHandle> (memo.coords)) / sizeof (API_Coord)) - 1;
		if (n > 3)
			zart = std::abs ((*memo.coords)[1].x - (*memo.coords)[n].x) < 0.02 && std::abs ((*memo.coords)[1].y - (*memo.coords)[n].y) < 0.02;
	}
	ACAPI_DisposeElemMemoHdls (&memo);
	return zart;
}

static void Hatar (Iro& w, const API_Element& e)
{
	Mezo (w, "lay", AttrNev (API_LayerID, e.header.layer));
	w.Key ("lat");
	w.Bool (ACAPI_Element_Filter (e.header.guid, APIFilt_OnVisLayer));
	if (e.header.type.typeID == API_HatchID) {
		Mezo (w, "tip", "folt");
		KonturokIr (w, e.header.guid);
		return;
	}
	Mezo (w, "tip", "vonal");
	std::vector<Pont> l;
	if (e.header.type.typeID == API_LineID) {
		l.push_back ({ e.line.begC.x, e.line.begC.y });
		l.push_back ({ e.line.endC.x, e.line.endC.y });
	} else {
		API_ElementMemo memo = {};
		if (ACAPI_Element_GetMemo (e.header.guid, &memo, APIMemoMask_Polygon) == NoError && memo.coords != nullptr) {
			const Int32 n = (Int32) (BMGetHandleSize (reinterpret_cast<GSHandle> (memo.coords)) / sizeof (API_Coord)) - 1;
			const Int32 nIv = memo.parcs == nullptr ? 0 : (Int32) (BMGetHandleSize (reinterpret_cast<GSHandle> (memo.parcs)) / sizeof (API_PolyArc));
			for (Int32 i = 1; i <= n; ++i) {
				l.push_back ({ (*memo.coords)[i].x, (*memo.coords)[i].y });
				for (Int32 j = 0; j < nIv && i < n; ++j) {
					if ((*memo.parcs)[j].begIndex == i)
						IvPontok ((*memo.coords)[i], (*memo.coords)[i + 1], (*memo.parcs)[j].arcAngle, l);
				}
			}
		}
		ACAPI_DisposeElemMemoHdls (&memo);
	}
	PontokIr (w, "p", l);
}

// Egy elem adatai a lista kulcsa szerint
static void ElemIr (Iro& w, const std::string& kulcs, const API_Element& e, const SzintMagassag& szintek)
{
	const double szintZ = SzintZ (szintek, e.header.floorInd);
	if (kulcs == "zonak") {
		Mezo (w, "id", ElemNev (e.header.guid));
		Mezo (w, "nev", Utf8 (GS::UniString (e.zone.roomName)));
		Mezo (w, "szam", Utf8 (GS::UniString (e.zone.roomNoStr)));
		Szam (w, "z", szintZ + e.zone.roomBaseLev);
		Szam (w, "mag", e.zone.roomHeight);
		KonturokIr (w, e.header.guid);
	} else if (kulcs == "falak") {
		Fal (w, e, szintZ);
	} else if (kulcs == "oszlopok") {
		Mezo (w, "id", ElemNev (e.header.guid));
		TestIr (w, DobozTest (e.header, e.column.axisRotationAngle));
	} else if (kulcs == "fodemek") {
		Mezo (w, "id", ElemNev (e.header.guid));
		Mezo (w, "lay", AttrNev (API_LayerID, e.header.layer));
		Mezo (w, "nev", e.slab.modelElemStructureType == API_CompositeStructure ? AttrNev (API_CompWallID, e.slab.composite) : AttrNev (API_BuildingMaterialID, e.slab.buildingMaterial));
		const double fent = szintZ + e.slab.level + e.slab.offsetFromTop;
		Szam (w, "z1", fent);
		Szam (w, "z0", fent - e.slab.thickness);
		KonturokIr (w, e.header.guid);
	} else if (kulcs == "tetok" || kulcs == "hejak") {
		TestIr (w, DobozTest (e.header));
	} else if (kulcs == "lepcsok") {
		Lepcso (w, e);
	} else if (kulcs == "korlatok") {
		Korlat (w, e, szintZ);
	} else if (kulcs == "ajtok" || kulcs == "ablakok") {
		Nyilas (w, e, szintek);
	} else if (kulcs == "tetoablakok") {
		Szam (w, "sze", e.skylight.openingBase.width);
		Szam (w, "mag", e.skylight.openingBase.height);
		Kapcsolat (w, e.header.guid);
	} else if (kulcs == "targyak") {
		Mezo (w, "id", ElemNev (e.header.guid));
		Mezo (w, "nev", KonyvtariNev (e.object.libInd));
		w.Key ("k");
		PontIr (w, e.object.pos.x, e.object.pos.y);
		Szam (w, "a", e.object.xRatio);
		Szam (w, "b", e.object.yRatio);
		Szam (w, "z", szintZ + e.object.level);
	} else if (kulcs == "testek") {
		TestIr (w, ElemTest (e.header));
	} else if (kulcs == "fuggofalak") {
		Fuggofal (w, e);
	} else if (kulcs == "szintkotak") {
		Szintkota (w, e);
	} else if (kulcs == "terepmind") {
		TerepVonalak (w, e, szintZ);
	} else if (kulcs == "hatarok") {
		Hatar (w, e);
	} else if (kulcs == "terep") {
		Terep (w, e, szintZ);
	}
}

// Egy adag a kért listából. Rövid ideig dolgozik, hogy az Archicad közben használható maradjon.
GS::UniString GeometriaResz (const GS::UniString& param)
{
	static const struct { const char* nev; API_ElemTypeID tipus; } fajtak[] = {
		{ "zonak", API_ZoneID }, { "falak", API_WallID }, { "oszlopok", API_ColumnID }, { "fodemek", API_SlabID }, { "tetok", API_RoofID }, { "hejak", API_ShellID },
		{ "lepcsok", API_StairID }, { "korlatok", API_RailingID }, { "ajtok", API_DoorID }, { "ablakok", API_WindowID }, { "tetoablakok", API_SkylightID },
		{ "targyak", API_ObjectID }, { "terep", API_MeshID }, { "fuggofalak", API_CurtainWallID }, { "szintkotak", API_LevelDimensionID }, { "terepmind", API_MeshID }
	};
	static GS::Array<API_Guid> lista;
	static std::string listaKulcs;

	const std::string p = Utf8 (param);
	const size_t j1 = p.find ('|');
	const size_t j2 = j1 == std::string::npos ? j1 : p.find ('|', j1 + 1);
	const std::string kulcs = p.substr (0, j1);
	const int tol = j1 == std::string::npos ? 0 : std::atoi (p.substr (j1 + 1).c_str ());

	API_DatabaseInfo eredeti = {};
	API_DatabaseInfo alaprajz = {};
	alaprajz.typeID = APIWind_FloorPlanID;
	// „|mind”: rejtett fóliáról is; az elemhez a fólia neve (fol) és láthatósága (lt) is megy, a választás a felületé
	const bool mind = j2 != std::string::npos && p.substr (j2 + 1) == "mind";
	const bool valtott = ACAPI_Database_GetCurrentDatabase (&eredeti) == NoError && ACAPI_Database_ChangeCurrentDatabase (&alaprajz) == NoError;

	if (tol <= 0 || listaKulcs != kulcs) {
		lista.Clear ();
		listaKulcs = kulcs;
		if (kulcs == "zonak") {				// új futás kezdődik
			nevek.clear ();
			falEltolas.clear ();
		}
		if (kulcs == "testek" && j2 != std::string::npos) {
			for (size_t t = j2 + 1; t < p.size (); ) {
				size_t ig = p.find (',', t);
				if (ig == std::string::npos)
					ig = p.size ();
				lista.Push (APIGuidFromString (p.substr (t, ig - t).c_str ()));
				t = ig + 1;
			}
		} else {
			for (const auto& f : fajtak) {
				if (kulcs == f.nev)
					ACAPI_Element_GetElemList (f.tipus, &lista);
			}
			if (kulcs == "hatarok") {
				for (const API_ElemTypeID t : { API_PolyLineID, API_LineID, API_HatchID }) {
					GS::Array<API_Guid> l;
					ACAPI_Element_GetElemList (t, &l);
					lista.Append (l);
				}
			}
		}
	}

	const SzintMagassag szintek = Szintek ();
	const auto kezdet = std::chrono::steady_clock::now ();
	const UInt32 ossz = lista.GetSize ();
	UInt32 i = (UInt32) std::max (0, tol);

	rapidjson::StringBuffer sb;
	Iro w (sb);
	w.StartObject ();
	w.Key ("elemek");
	w.StartArray ();
	while (i < ossz) {
		const API_Guid g = lista[i++];
		API_Element e = {};
		e.header.guid = g;
		// a tereprendezéshez a rejtett fólián lévő (meglévő) terep is kell
		const bool rejtettIs = mind || kulcs == "terepmind" || kulcs == "hatarok";
		if ((rejtettIs || ACAPI_Element_Filter (g, APIFilt_OnVisLayer)) && ACAPI_Element_Get (&e) == NoError && (kulcs != "hatarok" || HatarFolia (e.header.layer) || (mind && ZartVonallanc (e)))) {
			w.StartObject ();
			Azonosito (w, "g", g);
			Egesz (w, "sz", e.header.floorInd);
			if (mind) {
				Mezo (w, "fol", AttrNev (API_LayerID, e.header.layer));
				w.Key ("lt");
				w.Bool (ACAPI_Element_Filter (g, APIFilt_OnVisLayer));
			}
			ElemIr (w, kulcs, e, szintek);
			w.EndObject ();
		}
		if (std::chrono::duration_cast<std::chrono::milliseconds> (std::chrono::steady_clock::now () - kezdet).count () > 120)
			break;
	}
	w.EndArray ();
	Egesz (w, "kov", i < ossz ? (int) i : -1);
	Egesz (w, "ossz", (int) ossz);
	if (kulcs == "hatarok") {			// az északi irány szöge a modell x tengelyétől, radiánban
		API_PlaceInfo hely = {};
		if (ACAPI_GeoLocation_GetPlaceSets (&hely) == NoError)
			Szam (w, "eszak", hely.north);
	}
	w.EndObject ();

	if (valtott)
		ACAPI_Database_ChangeCurrentDatabase (&eredeti);
	return GS::UniString (sb.GetString (), CC_UTF8);
}

GS::UniString Mutat (const GS::UniString& param)
{
	const std::string p = Utf8 (param);
	const size_t jel = p.find ('|');
	if (jel == std::string::npos)
		return GS::UniString ("#nincs");
	const int szint = std::atoi (p.substr (0, jel).c_str ());

	GS::Array<API_Neig> kijeloles;
	GS::Array<API_Guid> elemek;
	size_t tol = jel + 1;
	while (tol < p.size ()) {
		size_t ig = p.find (',', tol);
		if (ig == std::string::npos)
			ig = p.size ();
		const API_Guid g = APIGuidFromString (p.substr (tol, ig - tol).c_str ());
		API_Elem_Head fej = {};
		fej.guid = g;
		if (g != APINULLGuid && ACAPI_Element_GetHeader (&fej) == NoError) {
			kijeloles.Push (API_Neig (g));
			elemek.Push (g);
		}
		tol = ig + 1;
	}
	if (elemek.IsEmpty ())
		return GS::UniString ("#nincs");

	API_WindowInfo ablak = {};
	ablak.typeID = APIWind_FloorPlanID;
	ACAPI_Window_ChangeWindow (&ablak);
	API_StoryCmdType sz = {};
	sz.action = APIStory_GoTo;
	sz.index = (short) szint;
	ACAPI_ProjectSetting_ChangeStorySettings (&sz);

	ACAPI_Selection_DeselectAll ();
	const GSErrCode err = ACAPI_Selection_Select (kijeloles, true);
	// az elem a látható terület nagyjából harmadát töltse ki, a környezete is látszódjon
	API_Box lap = {};
	bool van = false;
	for (const API_Guid& g : elemek) {
		API_Elem_Head fej = {};
		fej.guid = g;
		API_Box3D b = {};
		if (ACAPI_Element_GetHeader (&fej) != NoError || ACAPI_Element_CalcBounds (&fej, &b) != NoError || b.xMax < b.xMin || b.yMax < b.yMin)
			continue;
		lap.xMin = van ? std::min (lap.xMin, b.xMin) : b.xMin;
		lap.yMin = van ? std::min (lap.yMin, b.yMin) : b.yMin;
		lap.xMax = van ? std::max (lap.xMax, b.xMax) : b.xMax;
		lap.yMax = van ? std::max (lap.yMax, b.yMax) : b.yMax;
		van = true;
	}
	bool kesz = false;
	if (van) {
		const double mx = std::max (4.0, lap.xMax - lap.xMin);
		const double my = std::max (4.0, lap.yMax - lap.yMin);
		lap.xMin -= mx;
		lap.xMax += mx;
		lap.yMin -= my;
		lap.yMax += my;
		kesz = ACAPI_View_SetZoom (&lap) == NoError;
	}
	if (!kesz)
		ACAPI_View_ZoomToElements (&elemek);
	return err == NoError ? GS::UniString () : GS::UniString ("#nincs");
}

}
