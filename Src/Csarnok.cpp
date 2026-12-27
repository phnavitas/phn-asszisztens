#include "Csarnok.hpp"
#include "TerepRajz.hpp"
#include "Muleiras.hpp"

#include "ProfileVectorImage.hpp"
#include "ProfileVectorImageOperations.hpp"
#include "Box2DData.h"

#include <algorithm>
#include <cmath>
#include <cstdlib>
#include <cstring>
#include <map>
#include <set>
#include <string>
#include <utility>
#include <vector>

#include "document.h"
#include "writer.h"
#include "stringbuffer.h"

namespace Csarnok {

typedef rapidjson::Value Ertek;
typedef rapidjson::Writer<rapidjson::StringBuffer> Iro;

static const char* const Jel = "PHN-CSARNOK";
static const double Pi = 3.14159265358979323846;

static std::string Utf8 (const GS::UniString& u)
{
	return std::string (u.ToCStr (CC_UTF8).Get ());
}

static GS::UniString Hiba (const char* kod, GSErrCode err)
{
	return GS::UniString ((std::string (kod) + "|" + std::to_string ((int) err)).c_str ());
}

static double Num (const Ertek& v, const char* nev, double alap)
{
	const auto it = v.FindMember (nev);
	return it != v.MemberEnd () && it->value.IsNumber () ? it->value.GetDouble () : alap;
}

static std::string Szov (const Ertek& v, const char* nev)
{
	const auto it = v.FindMember (nev);
	return it != v.MemberEnd () && it->value.IsString () ? std::string (it->value.GetString ()) : std::string ();
}

static const Ertek* Tomb (const Ertek& v, const char* nev)
{
	const auto it = v.FindMember (nev);
	return it != v.MemberEnd () && it->value.IsArray () ? &it->value : nullptr;
}

static bool Pont (const Ertek* v, double* c, rapidjson::SizeType n)
{
	if (v == nullptr || !v->IsArray () || v->Size () < n)
		return false;
	for (rapidjson::SizeType i = 0; i < n; ++i) {
		if (!(*v)[i].IsNumber ())
			return false;
		c[i] = (*v)[i].GetDouble ();
	}
	return true;
}

static void Kiir (Iro& w, const char* kulcs, const std::string& s)
{
	if (kulcs != nullptr)
		w.Key (kulcs);
	w.String (s.c_str (), (rapidjson::SizeType) s.size ());
}

// Egy attribútumfajta bejárása a nevekkel
template <class F>
static void Bejar (API_AttrTypeID tip, F f)
{
	std::vector<API_AttributeIndex> l;
	ACAPI_Attribute_EnumerateAttributesByType (tip, [&] (API_Attribute& a) { l.push_back (a.header.index); });
	for (const API_AttributeIndex& i : l) {
		GS::UniString nev;
		API_Attribute b = {};
		b.header.typeID = tip;
		b.header.index = i;
		b.header.uniStringNamePtr = &nev;
		if (ACAPI_Attribute_Get (&b) == NoError)
			f (b, Utf8 (nev));
	}
}

static std::map<short, double> Szintek (Iro* w)
{
	std::map<short, double> ki;
	API_StoryInfo si = {};
	if (ACAPI_ProjectSetting_GetStorySettings (&si) == NoError && si.data != nullptr) {
		for (short i = 0; i <= si.lastStory - si.firstStory; ++i) {
			const API_StoryType& s = (*si.data)[i];
			ki[s.index] = s.level;
			if (w != nullptr) {
				w->StartObject ();
				w->Key ("i");
				w->Int (s.index);
				w->Key ("z");
				w->Double (s.level);
				Kiir (*w, "n", Utf8 (GS::UniString (s.uName)));
				w->EndObject ();
			}
		}
		BMKillHandle (reinterpret_cast<GSHandle*> (&si.data));
	}
	return ki;
}

static void Kedvencek (Iro& w, const char* kulcs, API_ElemTypeID tip)
{
	w.Key (kulcs);
	w.StartArray ();
	short db = 0;
	GS::Array<GS::UniString> nevek;
	if (ACAPI_Favorite_GetNum (API_ElemType (tip), &db, nullptr, &nevek) == NoError) {
		for (const GS::UniString& n : nevek)
			Kiir (w, nullptr, Utf8 (n));
	}
	w.EndArray ();
}

GS::UniString Keszlet ()
{
	rapidjson::StringBuffer sb;
	Iro w (sb);
	w.StartObject ();

	w.Key ("profil");
	w.StartArray ();
	Bejar (API_ProfileID, [&] (const API_Attribute& a, const std::string& nev) {
		if (!a.profile.wallType && !a.profile.beamType && !a.profile.coluType)
			return;
		w.StartObject ();
		Kiir (w, "n", nev);
		w.Key ("f");
		w.Bool (a.profile.wallType);
		w.Key ("g");
		w.Bool (a.profile.beamType);
		w.Key ("o");
		w.Bool (a.profile.coluType);
		API_AttributeDefExt defs = {};
		if (ACAPI_Attribute_GetDefExt (API_ProfileID, a.header.index, &defs) == NoError) {
			if (defs.profile_vectorImageItems != nullptr) {
				Box2DData b (0.0, 0.0, 0.0, 0.0);
				ProfileVectorImageOperations::CalculateBounds (*defs.profile_vectorImageItems, &b);
				if (!b.IsEmpty () && std::isfinite (b.GetWidth ()) && std::isfinite (b.GetHeight ()) && std::abs (b.GetMinX ()) < 1e4) {
					w.Key ("x0");
					w.Double (b.GetMinX ());
					w.Key ("x1");
					w.Double (b.GetMaxX ());
					w.Key ("h");
					w.Double (b.GetHeight ());
				}
			}
			ACAPI_DisposeAttrDefsHdlsExt (&defs);
		}
		w.EndObject ();
	});
	w.EndArray ();

	w.Key ("reteg");
	w.StartArray ();
	Bejar (API_CompWallID, [&] (const API_Attribute& a, const std::string& nev) {
		w.StartObject ();
		Kiir (w, "n", nev);
		w.Key ("v");
		w.Double (a.compWall.totalThick);
		w.Key ("f");
		w.Bool ((a.header.flags & APICWall_ForWall) != 0);
		w.Key ("l");
		w.Bool ((a.header.flags & APICWall_ForSlab) != 0);
		w.Key ("t");
		w.Bool ((a.header.flags & APICWall_ForRoof) != 0);
		w.EndObject ();
	});
	w.EndArray ();

	w.Key ("anyag");
	w.StartArray ();
	Bejar (API_BuildingMaterialID, [&] (const API_Attribute&, const std::string& nev) { Kiir (w, nullptr, nev); });
	w.EndArray ();

	w.Key ("fel");			// csak ami a bevilágításhoz kell
	w.StartArray ();
	Bejar (API_MaterialID, [&] (const API_Attribute&, const std::string& nev) {
		if (nev.find ("olikarb") != std::string::npos || nev.find ("tl\xC3\xA1tsz\xC3\xB3") != std::string::npos)
			Kiir (w, nullptr, nev);
	});
	w.EndArray ();

	Kedvencek (w, "ajto", API_DoorID);
	Kedvencek (w, "ablak", API_WindowID);

	w.Key ("szint");
	w.StartArray ();
	Szintek (&w);
	w.EndArray ();
	w.EndObject ();
	return GS::UniString (sb.GetString (), CC_UTF8);
}

// --- Elemek --------------------------------------------------------------------------------------------------------------

struct Keszen {
	std::map<std::string, API_AttributeIndex> profil, reteg, anyag, felulet;
	std::map<short, double> szint;
	std::map<std::string, TerepRajz::ValasztottReteg> folia;
	std::set<std::string> hova, helyett;
};

static bool Index (const std::map<std::string, API_AttributeIndex>& m, const std::string& nev, API_AttributeIndex& ki)
{
	const auto it = m.find (nev);
	if (nev.empty () || it == m.end ())
		return false;
	ki = it->second;
	return true;
}

static void Folia (API_Element& e, const Ertek& v, Keszen& k)
{
	const std::string kert = Szov (v, "fo");
	const std::string kulcs = kert.empty () ? "\n" + std::to_string ((int) e.header.type.typeID) : kert;
	auto it = k.folia.find (kulcs);
	if (it == k.folia.end ())
		it = k.folia.emplace (kulcs, TerepRajz::RetegValaszt (kert, e.header.layer, false)).first;
	e.header.layer = it->second.index;
	k.hova.insert (it->second.nev);
	if (!it->second.helyett.empty ())
		k.helyett.insert (it->second.helyett);
}

// A home-szint; a magasságok a hívótól abszolút értékek
static double Szint (API_Element& e, const Ertek& v, const Keszen& k)
{
	short i = (short) Num (v, "sz", 0.0);
	if (k.szint.count (i) == 0)
		i = k.szint.count (0) != 0 || k.szint.empty () ? (short) 0 : k.szint.begin ()->first;
	e.header.floorInd = i;
	return k.szint.count (i) != 0 ? k.szint.at (i) : 0.0;
}

// Pillér és gerenda keresztmetszete: { pr: profil, b, h } vagy { an: anyag, b, h, kor }
static GSErrCode Metszet (const Ertek& v, const Keszen& k, API_AssemblySegmentData& s)
{
	const std::string pr = Szov (v, "pr");
	const double b = Num (v, "b", 0.0), h = Num (v, "h", 0.0);
	s.isHomogeneous = true;
	if (!pr.empty ()) {
		if (!Index (k.profil, pr, s.profileAttr))
			return APIERR_BADNAME;
		s.modelElemStructureType = API_ProfileStructure;
		s.profileType = APISect_Poly;
		s.circleBased = false;
	} else {
		if (!Index (k.anyag, Szov (v, "an"), s.buildingMaterial))
			return APIERR_BADNAME;
		s.modelElemStructureType = API_BasicStructure;
		s.profileType = APISect_Normal;
		s.circleBased = Num (v, "kor", 0.0) > 0.5;
	}
	if (b > 0.0 && h > 0.0) {
		s.isWidthAndHeightLinked = false;
		s.nominalWidth = b;
		s.nominalHeight = h;
	}
	return NoError;
}

// Az eszköz alapbeállításához tartozó, átalakított profil nem kerülhet az új elembe
static void ProfilUrit (API_ElementMemo& memo, UInt32& nProfil)
{
	if (memo.assemblySegmentProfiles != nullptr) {
		for (UInt32 i = 0; i < nProfil; ++i) {
			delete memo.assemblySegmentProfiles[i].customOrigProfile;
			delete memo.assemblySegmentProfiles[i].stretchedProfile;
			memo.assemblySegmentProfiles[i].customOrigProfile = nullptr;
			memo.assemblySegmentProfiles[i].stretchedProfile = nullptr;
		}
		BMKillPtr (reinterpret_cast<GSPtr*> (&memo.assemblySegmentProfiles));
		memo.assemblySegmentProfiles = nullptr;
	}
	nProfil = 0;
}

static GSErrCode Pillar (const Ertek& v, Keszen& k, API_Element& e, API_ElementMemo& memo)
{
	e.header.type = API_ColumnID;
	GSErrCode err = ACAPI_Element_GetDefaults (&e, &memo);
	if (err != NoError || memo.columnSegments == nullptr)
		return err != NoError ? err : APIERR_GENERAL;
	Folia (e, v, k);
	const double z = Szint (e, v, k), z0 = Num (v, "z0", 0.0), z1 = Num (v, "z1", 3.0);
	if (z1 - z0 < 0.01)
		return APIERR_BADPARS;
	e.column.origoPos.x = Num (v, "x", 0.0);
	e.column.origoPos.y = Num (v, "y", 0.0);
	e.column.bottomOffset = z0 - z;
	e.column.topOffset = 0.0;
	e.column.relativeTopStory = 0;
	e.column.height = z1 - z0;
	e.column.isSlanted = false;
	e.column.slantAngle = Pi / 2.0;
	e.column.isFlipped = false;
	e.column.coreAnchor = APIAnc_MM;
	e.column.axisRotationAngle = Num (v, "f", 0.0);
	for (UInt32 i = 0; i < e.column.nSegments; ++i) {
		err = Metszet (v, k, memo.columnSegments[i].assemblySegmentData);
		if (err != NoError)
			return err;
		memo.columnSegments[i].venType = APIVeneer_Core;
		memo.columnSegments[i].venThick = 0.0;
	}
	ProfilUrit (memo, e.column.nProfiles);
	return NoError;
}

static GSErrCode Rud (const Ertek& v, Keszen& k, API_Element& e, API_ElementMemo& memo)
{
	double a[3], b[3];
	if (!Pont (Tomb (v, "a"), a, 3) || !Pont (Tomb (v, "v"), b, 3))
		return APIERR_BADPARS;
	const double t = std::hypot (b[0] - a[0], b[1] - a[1]);
	if (t < 0.01)
		return APIERR_BADPARS;
	e.header.type = API_BeamID;
	GSErrCode err = ACAPI_Element_GetDefaults (&e, &memo);
	if (err != NoError || memo.beamSegments == nullptr)
		return err != NoError ? err : APIERR_GENERAL;
	Folia (e, v, k);
	const double z = Szint (e, v, k), f = std::atan2 (b[2] - a[2], t);
	e.beam.begC.x = a[0];
	e.beam.begC.y = a[1];
	e.beam.endC.x = b[0];
	e.beam.endC.y = b[1];
	e.beam.level = a[2] - z;
	e.beam.offset = 0.0;
	e.beam.beamShape = API_StraightBeam;
	e.beam.curveAngle = 0.0;
	e.beam.verticalCurveHeight = 0.0;
	e.beam.anchorPoint = APIAnc_MM;
	e.beam.isFlipped = false;
	e.beam.isSlanted = std::abs (f) > 1e-6;
	e.beam.slantAngle = e.beam.isSlanted ? f : 0.0;
	double pf = std::fmod (Num (v, "pf", 0.0), 2.0 * Pi);
	e.beam.profileAngle = pf < 0.0 ? pf + 2.0 * Pi : pf;
	for (UInt32 i = 0; i < e.beam.nSegments; ++i) {
		err = Metszet (v, k, memo.beamSegments[i].assemblySegmentData);
		if (err != NoError)
			return err;
	}
	if (memo.assemblySegmentCuts != nullptr) {
		for (UInt32 i = 0; i < e.beam.nCuts; ++i)
			memo.assemblySegmentCuts[i].cutType = APIAssemblySegmentCut_Vertical;
	}
	ProfilUrit (memo, e.beam.nProfiles);
	return NoError;
}

// A külső fal vonala a belső síkon fut. Profilos falnál a vonal a profil kezdőpontja (tükrözve a külső oldal jobbra esik),
// rétegrendes és egyrétegű falnál a belső felület, a fal a haladási iránytól balra van.
static GSErrCode Fal (const Ertek& v, Keszen& k, API_Element& e, API_ElementMemo& memo)
{
	double a[2], b[2];
	if (!Pont (Tomb (v, "a"), a, 2) || !Pont (Tomb (v, "v"), b, 2) || std::hypot (b[0] - a[0], b[1] - a[1]) < 0.01)
		return APIERR_BADPARS;
	e.header.type = API_WallID;
	GSErrCode err = ACAPI_Element_GetDefaults (&e, &memo);
	if (err != NoError)
		return err;
	Folia (e, v, k);
	const double z = Szint (e, v, k), z0 = Num (v, "z0", 0.0), z1 = Num (v, "z1", 3.0), vtg = Num (v, "vt", 0.1);
	if (z1 - z0 < 0.01)
		return APIERR_BADPARS;
	e.wall.type = APIWtyp_Normal;
	e.wall.begC.x = a[0];
	e.wall.begC.y = a[1];
	e.wall.endC.x = b[0];
	e.wall.endC.y = b[1];
	e.wall.angle = 0.0;
	e.wall.offset = 0.0;
	e.wall.bottomOffset = z0 - z;
	e.wall.topOffset = 0.0;
	e.wall.relativeTopStory = 0;
	e.wall.height = z1 - z0;
	e.wall.slantAlpha = Pi / 2.0;
	e.wall.slantBeta = Pi / 2.0;
	const std::string pr = Szov (v, "pr"), ko = Szov (v, "ko");
	if (!pr.empty ()) {
		if (!Index (k.profil, pr, e.wall.profileAttr))
			return APIERR_BADNAME;
		e.wall.modelElemStructureType = API_ProfileStructure;
		e.wall.profileType = APISect_Poly;
		e.wall.referenceLineLocation = APIWallRefLine_Outside;
		e.wall.flipped = Num (v, "tuk", 0.0) > 0.5;
	} else {
		if (!ko.empty ()) {
			if (!Index (k.reteg, ko, e.wall.composite))
				return APIERR_BADNAME;
			e.wall.modelElemStructureType = API_CompositeStructure;
		} else {
			if (!Index (k.anyag, Szov (v, "an"), e.wall.buildingMaterial))
				return APIERR_BADNAME;
			e.wall.modelElemStructureType = API_BasicStructure;
		}
		e.wall.profileType = APISect_Normal;
		e.wall.referenceLineLocation = APIWallRefLine_Inside;
		e.wall.flipped = false;
		e.wall.thickness = vtg;
		e.wall.thickness1 = vtg;
	}
	delete memo.customOrigProfile;
	delete memo.stretchedProfile;
	memo.customOrigProfile = nullptr;
	memo.stretchedProfile = nullptr;
	return NoError;
}

// Külső körvonal (p) és lyukak (ly) a memóba
static GSErrCode Sokszog (const Ertek& v, API_Polygon& poly, API_ElementMemo& memo)
{
	std::vector<std::vector<API_Coord>> gy;
	auto Gyuru = [&] (const Ertek& l) -> bool {
		std::vector<API_Coord> g;
		for (rapidjson::SizeType i = 0; l.IsArray () && i < l.Size (); ++i) {
			double c[2];
			if (!Pont (&l[i], c, 2))
				return false;
			API_Coord p = {};
			p.x = c[0];
			p.y = c[1];
			g.push_back (p);
		}
		if (g.size () < 3)
			return false;
		g.push_back (g.front ());
		gy.push_back (g);
		return true;
	};
	const Ertek* p = Tomb (v, "p");
	const Ertek* ly = Tomb (v, "ly");
	if (p == nullptr || !Gyuru (*p))
		return APIERR_BADPARS;
	for (rapidjson::SizeType i = 0; ly != nullptr && i < ly->Size (); ++i) {
		if (!Gyuru ((*ly)[i]))
			return APIERR_BADPARS;
	}
	Int32 n = 0;
	for (const auto& g : gy)
		n += (Int32) g.size ();
	poly.nCoords = n;
	poly.nSubPolys = (Int32) gy.size ();
	poly.nArcs = 0;
	memo.coords = reinterpret_cast<API_Coord**> (BMAllocateHandle ((n + 1) * sizeof (API_Coord), ALLOCATE_CLEAR, 0));
	memo.pends = reinterpret_cast<Int32**> (BMAllocateHandle ((poly.nSubPolys + 1) * sizeof (Int32), ALLOCATE_CLEAR, 0));
	if (memo.coords == nullptr || memo.pends == nullptr)
		return APIERR_MEMFULL;
	Int32 c = 0;
	for (size_t i = 0; i < gy.size (); ++i) {
		for (const API_Coord& q : gy[i])
			(*memo.coords)[++c] = q;
		(*memo.pends)[i + 1] = c;
	}
	return NoError;
}

static GSErrCode Lemez (const Ertek& v, Keszen& k, API_Element& e, API_ElementMemo& memo)
{
	e.header.type = API_SlabID;
	GSErrCode err = ACAPI_Element_GetDefaults (&e, nullptr);
	if (err != NoError)
		return err;
	Folia (e, v, k);
	const double z = Szint (e, v, k);
	const std::string ko = Szov (v, "ko");
	e.slab.referencePlaneLocation = APISlabRefPlane_Top;
	e.slab.offsetFromTop = 0.0;
	e.slab.level = Num (v, "z", 0.0) - z;
	e.slab.thickness = Num (v, "vt", 0.2);
	if (!ko.empty ()) {
		if (!Index (k.reteg, ko, e.slab.composite))
			return APIERR_BADNAME;
		e.slab.modelElemStructureType = API_CompositeStructure;
	} else {
		if (!Index (k.anyag, Szov (v, "an"), e.slab.buildingMaterial))
			return APIERR_BADNAME;
		e.slab.modelElemStructureType = API_BasicStructure;
	}
	return Sokszog (v, e.slab.poly, memo);
}

// Egysíkú tető: az alapvonal (a → v) az eresznél, a sík tőle balra emelkedik; a vonatkozási sík a tető alja
static GSErrCode Teto (const Ertek& v, Keszen& k, API_Element& e, API_ElementMemo& memo)
{
	double a[2], b[2];
	if (!Pont (Tomb (v, "a"), a, 2) || !Pont (Tomb (v, "v"), b, 2))
		return APIERR_BADPARS;
	e.header.type = API_RoofID;
	e.roof.roofClass = API_PlaneRoofID;
	GSErrCode err = ACAPI_Element_GetDefaults (&e, nullptr);
	if (err != NoError)
		return err;
	e.roof.roofClass = API_PlaneRoofID;
	Folia (e, v, k);
	const double z = Szint (e, v, k);
	API_ShellBaseType& s = e.roof.shellBase;
	const std::string ko = Szov (v, "ko");
	if (!ko.empty ()) {
		if (!Index (k.reteg, ko, s.composite))
			return APIERR_BADNAME;
		s.modelElemStructureType = API_CompositeStructure;
	} else {
		if (!Index (k.anyag, Szov (v, "an"), s.buildingMaterial))
			return APIERR_BADNAME;
		s.modelElemStructureType = API_BasicStructure;
	}
	s.thickness = Num (v, "vt", 0.12);
	s.level = Num (v, "z", 0.0) - z;
	s.edgeTrim.sideType = APIEdgeTrim_Vertical;
	s.edgeTrim.sideAngle = Pi / 2.0;
	API_AttributeIndex fel = {};
	if (Index (k.felulet, Szov (v, "fe"), fel)) {
		s.topMat = fel;
		s.sidMat = fel;
		s.botMat = fel;
	}
	e.roof.u.planeRoof.baseLine.c1.x = a[0];
	e.roof.u.planeRoof.baseLine.c1.y = a[1];
	e.roof.u.planeRoof.baseLine.c2.x = b[0];
	e.roof.u.planeRoof.baseLine.c2.y = b[1];
	e.roof.u.planeRoof.posSign = true;
	e.roof.u.planeRoof.angle = Num (v, "fok", 0.1);
	return Sokszog (v, e.roof.u.planeRoof.poly, memo);
}

static void ParSzam (API_AddParType** p, const char* nev, double ert)
{
	const Int32 n = p == nullptr ? 0 : (Int32) (BMGetHandleSize (reinterpret_cast<GSHandle> (p)) / sizeof (API_AddParType));
	for (Int32 i = 0; i < n; ++i) {
		if (std::strcmp ((*p)[i].name, nev) == 0 && (*p)[i].typeMod == API_ParSimple)
			(*p)[i].value.real = ert;
	}
}

static void ParSzoveg (API_AddParType** p, const char* nev, const std::string& ert)
{
	const Int32 n = p == nullptr ? 0 : (Int32) (BMGetHandleSize (reinterpret_cast<GSHandle> (p)) / sizeof (API_AddParType));
	for (Int32 i = 0; i < n; ++i) {
		if (std::strcmp ((*p)[i].name, nev) == 0 && (*p)[i].typeID == APIParT_CString)
			GS::ucscpy ((*p)[i].value.uStr, GS::UniString (ert.substr (0, 20).c_str (), CC_UTF8).ToUStr ());
	}
}

static API_ElemType RacsTipus ()
{
	return API_ElemType (API_ObjectID, APIVarId_GridElement);
}

static GSErrCode Racs (const Ertek& v, Keszen& k, API_Element& e, API_ElementMemo& memo)
{
	double a[2], b[2];
	if (!Pont (Tomb (v, "a"), a, 2) || !Pont (Tomb (v, "v"), b, 2))
		return APIERR_BADPARS;
	e.header.type = RacsTipus ();
	GSErrCode err = ACAPI_Element_GetDefaults (&e, &memo);
	if (err != NoError)
		return err;
	Folia (e, v, k);
	Szint (e, v, k);
	e.object.pos.x = a[0];
	e.object.pos.y = a[1];
	e.object.angle = std::atan2 (b[1] - a[1], b[0] - a[0]);
	ParSzam (memo.params, "AC_Length", std::hypot (b[0] - a[0], b[1] - a[1]));
	ParSzoveg (memo.params, "AC_MarkerText_1", Szov (v, "nev"));
	return NoError;
}

// Nyílászáró kedvencből; ha nincs megadva vagy nem tehető le, az eszköz alapbeállításából
static GSErrCode Nyilas (const Ertek& v, const API_Guid& fal)
{
	const API_ElemTypeID tip = Num (v, "ajto", 0.0) > 0.5 ? API_DoorID : API_WindowID;
	const double b = Num (v, "b", 1.0), h = Num (v, "h", 1.0);
	auto Beallit = [&] (API_Element& e, API_ElementMemo& memo) {
		e.window.owner = fal;
		e.window.objLoc = Num (v, "hol", 0.0);
		e.window.fixPoint = APIHoleAnchor_CenterFix;
		e.window.lower = Num (v, "alj", 0.0);
		e.window.openingBase.width = b;
		e.window.openingBase.height = h;
		ParSzam (memo.params, "A", b);
		ParSzam (memo.params, "B", h);
	};
	GSErrCode err = APIERR_BADNAME;
	const std::string kn = Szov (v, "kedv");
	if (!kn.empty ()) {
		API_Favorite kedv (GS::UniString (kn.c_str (), CC_UTF8));
		kedv.memo.New ();
		kedv.subElements.New ();
		err = ACAPI_Favorite_Get (&kedv);
		if (err == NoError && kedv.element.header.type.typeID != tip)
			err = APIERR_BADELEMENTTYPE;
		GS::Array<API_SubElement>& al = kedv.subElements.Get ();
		if (err == NoError) {
			Beallit (kedv.element, kedv.memo.Get ());
			err = al.IsEmpty () ? ACAPI_Element_Create (&kedv.element, kedv.memo.GetPtr ()) : ACAPI_Element_CreateExt (&kedv.element, kedv.memo.GetPtr (), al.GetSize (), al.GetContent ());
		}
		ACAPI_DisposeElemMemoHdls (&kedv.memo.Get ());
		for (UIndex i = 0; i < al.GetSize (); ++i)
			ACAPI_DisposeElemMemoHdls (&al[i].memo);
		if (err == NoError)
			return NoError;
	}
	API_Element e = {};
	API_ElementMemo memo = {};
	API_SubElement jel = {};
	e.header.type = tip;
	jel.subType = APISubElement_MainMarker;
	err = ACAPI_Element_GetDefaultsExt (&e, &memo, 1UL, &jel);
	if (err == NoError) {
		Beallit (e, memo);
		err = ACAPI_Element_CreateExt (&e, &memo, 1UL, &jel);
	}
	ACAPI_DisposeElemMemoHdls (&memo);
	ACAPI_DisposeElemMemoHdls (&jel.memo);
	if (err != NoError) {			// jelölő nélkül is letehető
		e = {};
		memo = {};
		e.header.type = tip;
		err = ACAPI_Element_GetDefaults (&e, &memo);
		if (err == NoError) {
			Beallit (e, memo);
			err = ACAPI_Element_Create (&e, &memo);
		}
		ACAPI_DisposeElemMemoHdls (&memo);
	}
	return err;
}

static void Torles (const API_Guid& g)
{
	GS::Array<API_Guid> ez;
	ez.Push (g);
	ACAPI_Element_Delete (ez);
}

GS::UniString Epit (const GS::UniString& param)
{
	const std::string s = Utf8 (param);
	const size_t jel = s.find ('\n');
	if (jel == std::string::npos)
		return GS::UniString ("#hibas");
	if (std::atoi (s.substr (0, jel).c_str ()) != Muleiras::ProjektSorszam ())
		return GS::UniString ("#masik_projekt");
	rapidjson::Document d;
	d.Parse (s.c_str () + jel + 1);
	const Ertek* l = !d.HasParseError () && d.IsObject () ? Tomb (d, "l") : nullptr;
	if (l == nullptr || l->Size () == 0 || l->Size () > 5000)
		return GS::UniString ("#hibas");

	API_WindowInfo ablak = {};
	ablak.typeID = APIWind_FloorPlanID;
	const GSErrCode valt = ACAPI_Window_ChangeWindow (&ablak);
	API_DatabaseInfo most = {};
	if (ACAPI_Database_GetCurrentDatabase (&most) != NoError || most.typeID != APIWind_FloorPlanID)
		return Hiba ("#valtas", valt);

	Keszen k;
	Bejar (API_ProfileID, [&] (const API_Attribute& a, const std::string& n) { k.profil.emplace (n, a.header.index); });
	Bejar (API_CompWallID, [&] (const API_Attribute& a, const std::string& n) { k.reteg.emplace (n, a.header.index); });
	Bejar (API_BuildingMaterialID, [&] (const API_Attribute& a, const std::string& n) { k.anyag.emplace (n, a.header.index); });
	Bejar (API_MaterialID, [&] (const API_Attribute& a, const std::string& n) { k.felulet.emplace (n, a.header.index); });
	k.szint = Szintek (nullptr);

	int db = 0, hiba = 0, nyil = 0, torolt = 0, maradt = 0;
	GSErrCode elsoHiba = NoError;
	std::map<std::pair<std::string, int>, int> rossz;
	auto Rossz = [&] (const std::string& t, GSErrCode h) {
		++hiba;
		++rossz[{ t, (int) h }];
		if (elsoHiba == NoError)
			elsoHiba = h;
	};

	const GSErrCode err = ACAPI_CallUndoableCommand (GS::UniString ("PHN Asszisztens: csarnok", CC_UTF8), [&] () -> GSErrCode {
		GS::Array<API_Guid> regi;
		std::set<std::string> volt;
		const API_ElemType tipusok[] = { API_ElemType (API_WallID), API_ElemType (API_ColumnID), API_ElemType (API_BeamID), API_ElemType (API_SlabID), API_ElemType (API_RoofID), API_ElemType (API_ObjectID), RacsTipus () };
		for (const API_ElemType& t : tipusok) {
			GS::Array<API_Guid> osszes;
			ACAPI_Element_GetElemList (t, &osszes);
			for (const API_Guid& g : osszes) {
				if (TerepRajz::Jelolt (g, Jel) && volt.insert (Utf8 (APIGuidToString (g))).second)
					regi.Push (g);
			}
		}
		TerepRajz::RegiTorol (regi, torolt, maradt);

		std::vector<API_Guid> uj (l->Size (), APINULLGuid);
		for (rapidjson::SizeType i = 0; i < l->Size (); ++i) {
			const Ertek& v = (*l)[i];
			if (!v.IsObject ())
				continue;
			const std::string t = Szov (v, "t");
			API_Element e = {};
			API_ElementMemo memo = {};
			GSErrCode h = t == "pil" ? Pillar (v, k, e, memo) : t == "rud" ? Rud (v, k, e, memo) : t == "fal" ? Fal (v, k, e, memo) : t == "lem" ? Lemez (v, k, e, memo)
				: t == "teto" ? Teto (v, k, e, memo) : t == "racs" ? Racs (v, k, e, memo) : APIERR_BADPARS;
			if (h == NoError) {
				h = ACAPI_Element_Create (&e, &memo);
				if (h == NoError) {
					h = TerepRajz::Jelol (e.header.guid, Jel);
					if (h != NoError)				// jelölés nélkül a következő frissítés nem találná meg
						Torles (e.header.guid);
				}
			}
			ACAPI_DisposeElemMemoHdls (&memo);
			if (h != NoError) {
				Rossz (t, h);
				continue;
			}
			++db;
			uj[i] = e.header.guid;
			const std::string id = Szov (v, "id");
			if (!id.empty ()) {
				const GS::UniString u (id.c_str (), CC_UTF8);
				ACAPI_Element_ChangeElementInfoString (&e.header.guid, &u);
			}
			const Ertek* ny = t == "fal" ? Tomb (v, "ny") : nullptr;
			for (rapidjson::SizeType j = 0; ny != nullptr && j < ny->Size (); ++j) {
				h = (*ny)[j].IsObject () ? Nyilas ((*ny)[j], e.header.guid) : APIERR_BADPARS;
				if (h == NoError)
					++nyil;
				else
					Rossz ("nyil", h);
			}
		}
		// a fal tető fölé nyúló része
		for (rapidjson::SizeType i = 0; i < l->Size (); ++i) {
			const Ertek* vag = (*l)[i].IsObject () ? Tomb ((*l)[i], "vag") : nullptr;
			for (rapidjson::SizeType j = 0; vag != nullptr && uj[i] != APINULLGuid && j < vag->Size (); ++j) {
				const int c = (*vag)[j].IsInt () ? (*vag)[j].GetInt () : -1;
				if (c < 0 || c >= (int) uj.size () || uj[c] == APINULLGuid)
					continue;
				const GSErrCode h = ACAPI_Element_SolidLink_Create (uj[i], uj[c], APISolid_SubstUp, APISolidFlag_SkipPolygonHoles);
				if (h != NoError)
					Rossz ("vagas", h);
			}
		}
		return db == 0 ? (elsoHiba != NoError ? elsoHiba : APIERR_GENERAL) : NoError;		// hiba esetén az előző csarnok megmarad
	});
	if (err != NoError)
		return Hiba ("#rajz", err);

	rapidjson::StringBuffer sb;
	Iro w (sb);
	w.StartObject ();
	const struct { const char* n; int v; } szamok[] = { { "db", db }, { "nyil", nyil }, { "torolt", torolt }, { "maradt", maradt }, { "hiba", hiba }, { "kod", (int) elsoHiba } };
	for (const auto& x : szamok) {
		w.Key (x.n);
		w.Int (x.v);
	}
	w.Key ("rossz");
	w.StartArray ();
	for (const auto& r : rossz) {
		w.StartObject ();
		Kiir (w, "t", r.first.first);
		w.Key ("kod");
		w.Int (r.first.second);
		w.Key ("n");
		w.Int (r.second);
		w.EndObject ();
	}
	w.EndArray ();
	w.Key ("reteg");
	w.StartArray ();
	for (const std::string& n : k.hova)
		Kiir (w, nullptr, n);
	w.EndArray ();
	w.Key ("helyett");
	w.StartArray ();
	for (const std::string& n : k.helyett)
		Kiir (w, nullptr, n);
	w.EndArray ();
	w.EndObject ();
	return GS::UniString (sb.GetString (), CC_UTF8);
}

}
