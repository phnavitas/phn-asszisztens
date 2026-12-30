#include "Csarnok.hpp"
#include "TerepRajz.hpp"
#include "Muleiras.hpp"

#include "ProfileVectorImage.hpp"
#include "ProfileVectorImageOperations.hpp"
#include "ProfileAdditionalInfo.hpp"
#include "SyHatchObject.hpp"
#include "SyHatch.hpp"
#include "VectorImageIterator.hpp"
#include "API_AttributeIndexUtils.hpp"
#include "Box2DData.h"

#include <algorithm>
#include <cmath>
#include <cstdlib>
#include <cstring>
#include <initializer_list>
#include <locale>
#include <map>
#include <set>
#include <sstream>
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
					w.Key ("y0");
					w.Double (b.GetMinY ());
					w.Key ("h");
					w.Double (b.GetHeight ());
					w.Key ("ny");
					const PVI::StretchData& zona = defs.profile_vectorImageItems->GetStretchData ();
					w.Bool (zona.HasVerticalZone ());
					if (zona.HasVerticalZone ()) {
						w.Key ("hmin");			// ennél alacsonyabbra nem nyomható össze
						w.Double (b.GetHeight () - zona.GetStretchZoneHeight ());
					}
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
// Az eszköz alapbeállításából örökölt felületfelülírás nem maradhat: a felületet az építőanyag, a rétegrend vagy a profil adja
static void Felulet (std::initializer_list<API_OverriddenAttribute*> l)
{
	for (API_OverriddenAttribute* a : l)
		a->hasValue = false;
}

// A festett acelvaz felulete: a projekt elso, a RAL-szamot a neveben viselo felulete; ha nincs ilyen, az epitoanyage marad
static void RalFelulet (const Ertek& v, const Keszen& k, std::initializer_list<API_OverriddenAttribute*> l)
{
	const std::string ral = Szov (v, "ral");
	if (ral.empty ())
		return;
	const std::pair<const std::string, API_AttributeIndex>* jo = nullptr;
	for (const auto& f : k.felulet) {
		const size_t p = f.first.find (ral);
		if (p == std::string::npos || p < 3 || f.first.substr (0, p).find ("RAL") == std::string::npos || f.first.find ("anel") != std::string::npos || f.first.find ("rap") != std::string::npos)
			continue;
		if (jo == nullptr || f.first.size () < jo->first.size ())
			jo = &f;
	}
	if (jo == nullptr)
		return;
	for (API_OverriddenAttribute* a : l)
		*a = jo->second;
}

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
		Felulet ({ &memo.columnSegments[i].extrusionSurfaceMaterial, &memo.columnSegments[i].endsMaterial });
		RalFelulet (v, k, { &memo.columnSegments[i].extrusionSurfaceMaterial, &memo.columnSegments[i].endsMaterial });
		memo.columnSegments[i].venType = APIVeneer_Core;
		memo.columnSegments[i].venThick = 0.0;
	}
	ProfilUrit (memo, e.column.nProfiles);
	return NoError;
}

// Egydarabos, változó magasságú gerenda: két szegmens, az egyik a gerincig magasodik, a másik onnan csökken; az alsó síkja vízszintes
static GSErrCode Nyereg (const Ertek& v, API_Element& e, API_ElementMemo& memo)
{
	const double b = Num (v, "b", 0.3), h = Num (v, "h", 0.6), h2 = Num (v, "h2", 0.0), arany = std::min (0.95, std::max (0.05, Num (v, "ar", 0.5)));
	API_BeamSegmentType* sz = reinterpret_cast<API_BeamSegmentType*> (BMAllocatePtr (2 * sizeof (API_BeamSegmentType), ALLOCATE_CLEAR, 0));
	API_AssemblySegmentCutData* va = reinterpret_cast<API_AssemblySegmentCutData*> (BMAllocatePtr (3 * sizeof (API_AssemblySegmentCutData), ALLOCATE_CLEAR, 0));
	API_AssemblySegmentSchemeData* se = reinterpret_cast<API_AssemblySegmentSchemeData*> (BMAllocatePtr (2 * sizeof (API_AssemblySegmentSchemeData), ALLOCATE_CLEAR, 0));
	if (sz == nullptr || va == nullptr || se == nullptr)
		return APIERR_MEMFULL;
	for (int i = 0; i < 2; ++i) {
		sz[i] = memo.beamSegments[0];
		if (i > 0)
			sz[i].head.guid = APINULLGuid;
		API_AssemblySegmentData& a = sz[i].assemblySegmentData;
		a.isHomogeneous = false;
		a.isWidthAndHeightLinked = false;
		a.isEndWidthAndHeightLinked = false;
		a.nominalWidth = a.endWidth = b;
		a.nominalHeight = i == 0 ? h : h2;
		a.endHeight = i == 0 ? h2 : h;
		se[i].lengthType = APIAssemblySegment_Proportional;
		se[i].lengthProportion = i == 0 ? arany : 1.0 - arany;
	}
	for (int i = 0; i < 3; ++i)
		va[i].cutType = APIAssemblySegmentCut_Vertical;
	BMKillPtr (reinterpret_cast<GSPtr*> (&memo.beamSegments));
	if (memo.assemblySegmentCuts != nullptr)
		BMKillPtr (reinterpret_cast<GSPtr*> (&memo.assemblySegmentCuts));
	if (memo.assemblySegmentSchemes != nullptr)
		BMKillPtr (reinterpret_cast<GSPtr*> (&memo.assemblySegmentSchemes));
	memo.beamSegments = sz;
	memo.assemblySegmentCuts = va;
	memo.assemblySegmentSchemes = se;
	e.beam.nSegments = 2;
	e.beam.nCuts = 3;
	e.beam.nSchemes = 2;
	e.beam.anchorPoint = APIAnc_MB;
	return NoError;
}

// Az Archicad létrehozáskor nem mindig tartja meg a szegmensek arányát, ezért a kész gerendán ellenőrizzük
static GSErrCode Aranyok (const API_Guid& g, double arany)
{
	API_Element e = {};
	e.header.guid = g;
	GSErrCode err = ACAPI_Element_Get (&e);
	if (err != NoError || e.beam.nSegments != 2)
		return err != NoError ? err : APIERR_GENERAL;
	API_ElementMemo memo = {};
	const auto maszk = APIMemoMask_BeamSegment | APIMemoMask_AssemblySegmentScheme;
	err = ACAPI_Element_GetMemo (g, &memo, maszk);
	if (err == NoError && memo.assemblySegmentSchemes != nullptr) {
		API_AssemblySegmentSchemeData* s = memo.assemblySegmentSchemes;
		if (s[0].lengthType != APIAssemblySegment_Proportional || std::abs (s[0].lengthProportion - arany) > 1e-6 || std::abs (s[1].lengthProportion - (1.0 - arany)) > 1e-6) {
			s[0].lengthType = s[1].lengthType = APIAssemblySegment_Proportional;
			s[0].lengthProportion = arany;
			s[1].lengthProportion = 1.0 - arany;
			API_Element maszkE = {};
			ACAPI_ELEMENT_MASK_CLEAR (maszkE);
			err = ACAPI_Element_Change (&e, &maszkE, &memo, maszk, true);
		}
	}
	ACAPI_DisposeElemMemoHdls (&memo);
	return err;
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
		API_BeamSegmentType& b = memo.beamSegments[i];
		Felulet ({ &b.leftMaterial, &b.topMaterial, &b.rightMaterial, &b.bottomMaterial, &b.endsMaterial });
		RalFelulet (v, k, { &b.leftMaterial, &b.topMaterial, &b.rightMaterial, &b.bottomMaterial, &b.endsMaterial });
	}
	if (memo.assemblySegmentCuts != nullptr) {
		for (UInt32 i = 0; i < e.beam.nCuts; ++i)
			memo.assemblySegmentCuts[i].cutType = std::abs (f) > Pi / 4.0 ? APIAssemblySegmentCut_Horizontal : APIAssemblySegmentCut_Vertical;		// meredek rúdnál a függőleges vágás a végét messzire kihúzná
	}
	ProfilUrit (memo, e.beam.nProfiles);
	const double hv = Num (v, "hv", 0.0);		// egyenletesen vékonyodó gerenda (a kiékelés gerince): a tengely az alsó éle, hv a végmagasság
	if (hv > 0.0) {
		if (e.beam.nSegments != 1)
			return APIERR_GENERAL;
		API_AssemblySegmentData& s = memo.beamSegments[0].assemblySegmentData;
		s.isHomogeneous = false;
		s.isWidthAndHeightLinked = s.isEndWidthAndHeightLinked = false;
		s.endWidth = s.nominalWidth;
		s.endHeight = hv;
		e.beam.anchorPoint = APIAnc_MB;
	}
	return Num (v, "h2", 0.0) > 0.0 ? Nyereg (v, e, memo) : NoError;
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
	Felulet ({ &e.wall.refMat, &e.wall.oppMat, &e.wall.sidMat });
	const std::string pr = Szov (v, "pr"), ko = Szov (v, "ko");
	if (!pr.empty ()) {
		if (!Index (k.profil, pr, e.wall.profileAttr))
			return APIERR_BADNAME;
		e.wall.modelElemStructureType = API_ProfileStructure;
		e.wall.profileType = APISect_Poly;
		e.wall.referenceLineLocation = APIWallRefLine_Outside;
		e.wall.flipped = Num (v, "tuk", 0.0) > 0.5;
		if (Num (v, "sv", 0.0) > 0.5) {		// szélességében nyújtható profil: a névleges vastagsággal
			e.wall.thickness = vtg;
			e.wall.thickness1 = vtg;
		}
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
	Felulet ({ &e.slab.topMat, &e.slab.sideMat, &e.slab.botMat });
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
	if (!ko.empty () && Index (k.reteg, ko, s.composite)) {
		s.modelElemStructureType = API_CompositeStructure;
	} else {				// ha a rétegrend nem jött létre, a tartalék anyagból egyrétegű
		if (!Index (k.anyag, Szov (v, "an"), s.buildingMaterial))
			return APIERR_BADNAME;
		s.modelElemStructureType = API_BasicStructure;
	}
	s.thickness = Num (v, "vt", 0.12);
	s.level = Num (v, "z", 0.0) - z;
	s.edgeTrim.sideType = APIEdgeTrim_Vertical;
	s.edgeTrim.sideAngle = Pi / 2.0;
	Felulet ({ &s.topMat, &s.sidMat, &s.botMat });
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

static double ParErtek (API_AddParType** p, const char* nev)
{
	const Int32 n = p == nullptr ? 0 : (Int32) (BMGetHandleSize (reinterpret_cast<GSHandle> (p)) / sizeof (API_AddParType));
	for (Int32 i = 0; i < n; ++i) {
		if (std::strcmp ((*p)[i].name, nev) == 0 && (*p)[i].typeMod == API_ParSimple)
			return (*p)[i].value.real;
	}
	return 0.0;
}

// A letett nyílászáró falnyílása (ac_wallhole_*): a kapuk tokja a fal mögé takar, ezért a lyuk kisebb a névleges méretnél
static bool Falnyilas (const API_Guid& g, double& b, double& h)
{
	API_Element e = {};
	e.header.guid = g;
	API_ParamOwnerType o = {};
	o.libInd = -1;
	o.guid = g;
	if (ACAPI_Element_Get (&e) != NoError)
		return false;
	o.type = e.header.type;
	if (ACAPI_LibraryPart_OpenParameters (&o) != NoError)
		return false;
	API_GetParamsType p = {};
	const bool jo = ACAPI_LibraryPart_GetActParameters (&p) == NoError;
	ACAPI_LibraryPart_CloseParameters ();
	if (jo) {
		b = ParErtek (p.params, "ac_wallhole_width");
		h = ParErtek (p.params, "ac_wallhole_height");
		ACAPI_DisposeAddParHdl (&p.params);
	}
	return jo && b > 0.1 && h > 0.1;
}

// Az A és a B átírása után a könyvtári elem számolt méretei (tok, szárny, falnyílás) a kedvenc régi méretén maradnának:
// a paraméterszkripttel újraszámoltatjuk őket. lyuk: a falnyílás legyen pontosan b x h, ne a névleges méret.
static GSErrCode Meretez (const API_Guid& g, double b, double h, bool lyuk)
{
	API_Element e = {}, maszk = {};
	e.header.guid = g;
	GSErrCode err = ACAPI_Element_Get (&e);
	if (err != NoError)
		return err;
	API_ParamOwnerType o = {};
	o.libInd = -1;
	o.guid = g;
	o.type = e.header.type;
	err = ACAPI_LibraryPart_OpenParameters (&o);
	if (err != NoError)
		return err;
	double a[2] = { b, h };
	const char* const nev[2] = { "A", "B" };
	const char* const ny[2] = { "ac_wallhole_width", "ac_wallhole_height" };
	API_GetParamsType p = {};
	for (int kor = 0; kor < 2; ++kor) {
		for (int i = 0; i < 2 && err == NoError; ++i) {
			API_ChangeParamType c = {};
			CHTruncate (nev[i], c.name, sizeof (c.name));
			if (kor == 0) {			// előbb más érték, hogy az azonos szám is változásnak számítson
				c.realValue = a[i] + 0.1;
				err = ACAPI_LibraryPart_ChangeAParameter (&c);
			}
			c.realValue = a[i];
			if (err == NoError)
				err = ACAPI_LibraryPart_ChangeAParameter (&c);
		}
		if (err == NoError)
			err = ACAPI_LibraryPart_GetActParameters (&p);
		if (err != NoError || kor == 1 || !lyuk)
			break;
		bool jo = true;
		for (int i = 0; i < 2; ++i) {
			const double v = ParErtek (p.params, ny[i]), cel = i == 0 ? b : h;
			if (v > 0.1 && std::abs (v - cel) > 0.0005 && std::abs (v - cel) < 0.5) {
				a[i] += cel - v;
				jo = false;
			}
		}
		if (jo)
			break;
		ACAPI_DisposeAddParHdl (&p.params);
		p = {};
	}
	ACAPI_LibraryPart_CloseParameters ();
	if (err == NoError) {
		API_ElementMemo memo = {};
		memo.params = p.params;
		ACAPI_ELEMENT_MASK_CLEAR (maszk);
		e.window.openingBase.width = a[0];
		e.window.openingBase.height = a[1];
		ACAPI_ELEMENT_MASK_SET (maszk, API_WindowType, openingBase.width);
		ACAPI_ELEMENT_MASK_SET (maszk, API_WindowType, openingBase.height);
		err = ACAPI_Element_Change (&e, &maszk, &memo, APIMemoMask_AddPars, true);
	}
	if (p.params != nullptr)
		ACAPI_DisposeAddParHdl (&p.params);
	return err;
}

// Nyílászáró kedvencből; ha nincs megadva vagy nem tehető le, az eszköz alapbeállításából
static GSErrCode Nyilas (const Ertek& v, const API_Guid& fal)
{
	const API_ElemTypeID tip = Num (v, "ajto", 0.0) > 0.5 ? API_DoorID : API_WindowID;
	const double b = Num (v, "b", 1.0), h = Num (v, "h", 1.0), ft = Num (v, "ft", 0.0);
	auto Beallit = [&] (API_Element& e, API_ElementMemo& memo) {
		e.window.owner = fal;
		e.window.objLoc = Num (v, "hol", 0.0);
		e.window.fixPoint = APIHoleAnchor_CenterFix;
		e.window.lower = Num (v, "alj", 0.0);
		e.window.openingBase.width = b;
		e.window.openingBase.height = h;
		if (ft > 0.0) {			// a kedvencek tokja vastag falhoz van beállítva: vékony falban a fal síkján kívülre esne
			const double legf = (std::max) (0.0, ft / 2.0 - 0.03);
			e.window.revealDepthLocation = APIWDRevealDepth_Side;
			e.window.revealDepthOffset = (std::min) ((std::max) (0.0, e.window.revealDepthOffset), legf);
		}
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
		if (err == NoError) {
			Meretez (kedv.element.header.guid, b, h, Num (v, "lyuk", 0.0) > 0.5);
			return NoError;
		}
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
	if (err == NoError)
		Meretez (e.header.guid, b, h, Num (v, "lyuk", 0.0) > 0.5);
	return err;
}

// --- Kézi módosítás felismerése ----------------------------------------------------------------------------------------------
// Az elemhez kötött adat: jel, 0, kulcs, sortörés, a létrehozás bélyege, sortörés, ujjlenyomat. Ha a mostani ujjlenyomat más, az elemet kézzel módosították.

struct Cimke {
	std::string kulcs, belyeg, ujj;
};

static bool Olvas (const API_Guid& g, Cimke& c)
{
	API_Elem_Head fej = {};
	fej.guid = g;
	API_ElementUserData u = {};
	const GSErrCode err = ACAPI_Element_GetUserData (&fej, &u);
	const GSSize n = (GSSize) std::strlen (Jel) + 1;
	const GSSize m = err == NoError && u.dataHdl != nullptr ? BMGetHandleSize (u.dataHdl) : 0;
	const bool ez = m >= n && std::memcmp (*u.dataHdl, Jel, (size_t) n) == 0;
	if (ez && m > n) {
		std::string s (reinterpret_cast<const char*> (*u.dataHdl) + n, (size_t) (m - n));
		s = s.substr (0, s.find ('\0'));
		const size_t a = s.find ('\n'), b = a == std::string::npos ? a : s.find ('\n', a + 1);
		if (b != std::string::npos)
			c = { s.substr (0, a), s.substr (a + 1, b - a - 1), s.substr (b + 1) };
	}
	if (u.dataHdl != nullptr)
		BMKillHandle (&u.dataHdl);
	return ez;
}

static GSErrCode Rogzit (const API_Guid& g, const Cimke& c)
{
	const std::string s = std::string (Jel) + '\0' + c.kulcs + "\n" + c.belyeg + "\n" + c.ujj + '\0';
	API_Elem_Head fej = {};
	fej.guid = g;
	API_ElementUserData u = {};
	u.dataVersion = 1;
	u.platformSign = GS::Act_Platform_Sign;
	u.flags = 0;							// a kézzel másolt elem már nem a csarnoké
	u.dataHdl = BMhAllClear ((GSSize) s.size ());
	if (u.dataHdl == nullptr)
		return APIERR_MEMFULL;
	std::memcpy (*u.dataHdl, s.data (), s.size ());
	const GSErrCode err = ACAPI_Element_SetUserData (&fej, &u);
	BMKillHandle (&u.dataHdl);
	return err;
}

static std::string Sz (double v)			// tizedmilliméterre
{
	const long long n = std::llround (v * 10000.0);
	return std::to_string (n) + ";";
}

static std::string Ix (const API_AttributeIndex& i)
{
	return std::to_string (i.ToInt32_Deprecated ()) + ";";
}

static std::string Szegmens (const API_AssemblySegmentData& s)
{
	const bool pr = s.modelElemStructureType == API_ProfileStructure;
	return (pr ? "p" : "a") + Ix (pr ? s.profileAttr : s.buildingMaterial) + Sz (s.nominalWidth) + Sz (s.nominalHeight) + (s.circleBased ? "k;" : "");
}

static std::string Szerkezet (API_ModelElemStructureType t, const API_AttributeIndex& anyag, const API_AttributeIndex& reteg, const API_AttributeIndex& profil)
{
	return t == API_ProfileStructure ? "p" + Ix (profil) : t == API_CompositeStructure ? "r" + Ix (reteg) : "a" + Ix (anyag);
}

static std::string Alak (const API_ElementMemo& memo)
{
	if (memo.coords == nullptr)
		return "";
	const Int32 n = (Int32) (BMGetHandleSize (reinterpret_cast<GSHandle> (memo.coords)) / sizeof (API_Coord));
	unsigned long long h = 1469598103934665603ULL;
	for (Int32 i = 1; i < n; ++i) {
		for (const double v : { (*memo.coords)[i].x, (*memo.coords)[i].y }) {
			h ^= (unsigned long long) std::llround (v * 1000.0);
			h *= 1099511628211ULL;
		}
	}
	return std::to_string (n) + ";" + std::to_string (h);
}

// A felhasználó által állítható adatok, mezőnként: h hely, m méret, s szerkezet, a alak, n nyílások, f fólia
static std::string Ujjlenyomat (const API_Guid& g)
{
	API_Element e = {};
	e.header.guid = g;
	if (ACAPI_Element_Get (&e) != NoError)
		return "";
	API_ElementMemo memo = {};
	std::string h = std::to_string ((int) e.header.floorInd) + ";", m, s, a, n;
	switch (e.header.type.typeID) {
		case API_ColumnID:
			h += Sz (e.column.origoPos.x) + Sz (e.column.origoPos.y) + Sz (e.column.bottomOffset);
			m = Sz (e.column.height) + Sz (e.column.axisRotationAngle) + (e.column.isSlanted ? Sz (e.column.slantAngle) : "");
			if (ACAPI_Element_GetMemo (g, &memo, APIMemoMask_ColumnSegment) == NoError && memo.columnSegments != nullptr) {
				for (UInt32 i = 0; i < e.column.nSegments; ++i)
					s += Szegmens (memo.columnSegments[i].assemblySegmentData);
			}
			break;
		case API_BeamID:
			h += Sz (e.beam.begC.x) + Sz (e.beam.begC.y) + Sz (e.beam.level) + Sz (e.beam.endC.x) + Sz (e.beam.endC.y);
			m = (e.beam.isSlanted ? Sz (e.beam.slantAngle) : "0;") + Sz (e.beam.profileAngle) + Sz (e.beam.offset);
			if (ACAPI_Element_GetMemo (g, &memo, APIMemoMask_BeamSegment) == NoError && memo.beamSegments != nullptr) {
				for (UInt32 i = 0; i < e.beam.nSegments; ++i)
					s += Szegmens (memo.beamSegments[i].assemblySegmentData);
			}
			break;
		case API_WallID:
			h += Sz (e.wall.begC.x) + Sz (e.wall.begC.y) + Sz (e.wall.bottomOffset) + Sz (e.wall.endC.x) + Sz (e.wall.endC.y);
			m = Sz (e.wall.height) + Sz (e.wall.thickness) + Sz (e.wall.offset) + (e.wall.flipped ? "t;" : "");
			s = Szerkezet (e.wall.modelElemStructureType, e.wall.buildingMaterial, e.wall.composite, e.wall.profileAttr);
			for (const API_ElemTypeID t : { API_WindowID, API_DoorID }) {
				GS::Array<API_Guid> l;
				std::vector<std::string> ny;
				ACAPI_Grouping_GetConnectedElements (g, API_ElemType (t), &l);
				for (const API_Guid& x : l) {
					API_Element o = {};
					o.header.guid = x;
					if (ACAPI_Element_Get (&o) == NoError)
						ny.push_back (std::string (t == API_DoorID ? "d" : "w") + Sz (o.window.objLoc) + Sz (o.window.openingBase.width) + Sz (o.window.openingBase.height) + Sz (o.window.lower));
				}
				std::sort (ny.begin (), ny.end ());
				for (const std::string& x : ny)
					n += x;
			}
			break;
		case API_SlabID:
			m = Sz (e.slab.level) + Sz (e.slab.thickness);
			s = Szerkezet (e.slab.modelElemStructureType, e.slab.buildingMaterial, e.slab.composite, e.slab.composite);
			if (ACAPI_Element_GetMemo (g, &memo, APIMemoMask_Polygon) == NoError)
				a = Alak (memo);
			break;
		case API_RoofID:
			m = Sz (e.roof.shellBase.level) + Sz (e.roof.shellBase.thickness) + (e.roof.roofClass == API_PlaneRoofID ? Sz (e.roof.u.planeRoof.angle) : "");
			s = Szerkezet (e.roof.shellBase.modelElemStructureType, e.roof.shellBase.buildingMaterial, e.roof.shellBase.composite, e.roof.shellBase.composite);
			if (ACAPI_Element_GetMemo (g, &memo, APIMemoMask_Polygon) == NoError)
				a = Alak (memo);
			break;
		case API_ObjectID:
			h += Sz (e.object.pos.x) + Sz (e.object.pos.y) + Sz (e.object.angle);
			if (ACAPI_Element_GetMemo (g, &memo, APIMemoMask_AddPars) == NoError && memo.params != nullptr) {
				const Int32 db = (Int32) (BMGetHandleSize (reinterpret_cast<GSHandle> (memo.params)) / sizeof (API_AddParType));
				for (Int32 i = 0; i < db; ++i) {
					const API_AddParType& p = (*memo.params)[i];
					if (std::strcmp (p.name, "AC_Length") == 0)
						m = Sz (p.value.real);
					else if (std::strcmp (p.name, "AC_MarkerText_1") == 0 && p.typeID == APIParT_CString)
						s = Utf8 (GS::UniString (p.value.uStr));
				}
			}
			break;
		default:
			break;
	}
	ACAPI_DisposeElemMemoHdls (&memo);
	return "h" + h + "|m" + m + "|s" + s + "|a" + a + "|n" + n + "|f" + Ix (e.header.layer);
}

// Rétegrend létrehozása tetőhöz, ha ilyen nevű még nincs; a tollakat, vonaltípust a projekt egy meglévő rétegrendjéről veszi
static GSErrCode UjReteg (const Ertek& v, Keszen& k)
{
	const std::string nev = Szov (v, "n");
	const Ertek* r = Tomb (v, "r");
	if (nev.empty () || r == nullptr || r->Size () == 0 || r->Size () > 12)
		return APIERR_BADPARS;
	if (k.reteg.count (nev) != 0)
		return NoError;
	const short n = (short) r->Size ();
	short toll = 1, vonalToll = 1;
	API_AttributeIndex vonal = {};
	bool vanVonal = false;
	for (const auto& m : k.reteg) {
		API_AttributeDefExt minta = {};
		if (ACAPI_Attribute_GetDefExt (API_CompWallID, m.second, &minta) != NoError)
			continue;
		if (minta.cwall_compItems != nullptr && minta.cwall_compLItems != nullptr) {
			toll = (*minta.cwall_compItems)[0].framePen;
			vonal = (*minta.cwall_compLItems)[0].ltypeInd;
			vonalToll = (*minta.cwall_compLItems)[0].linePen;
			vanVonal = true;
		}
		ACAPI_DisposeAttrDefsHdlsExt (&minta);
		if (vanVonal)
			break;
	}
	if (!vanVonal)
		return APIERR_GENERAL;
	API_Attribute a = {};
	API_AttributeDefExt d = {};
	GS::UniString u (nev.c_str (), CC_UTF8);
	a.header.typeID = API_CompWallID;
	a.header.flags = APICWall_ForRoof | APICWall_ForSlab | APICWall_ForShell;
	a.header.uniStringNamePtr = &u;
	d.cwall_compItems = reinterpret_cast<API_CWallComponent**> (BMAllocateHandle (n * sizeof (API_CWallComponent), ALLOCATE_CLEAR, 0));
	d.cwall_compLItems = reinterpret_cast<API_CWallLineComponent**> (BMAllocateHandle ((n + 1) * sizeof (API_CWallLineComponent), ALLOCATE_CLEAR, 0));
	GSErrCode err = d.cwall_compItems == nullptr || d.cwall_compLItems == nullptr ? APIERR_MEMFULL : NoError;
	double ossz = 0.0;
	for (short i = 0; err == NoError && i < n; ++i) {
		const Ertek& s = (*r)[(rapidjson::SizeType) i];
		API_CWallComponent& c = (*d.cwall_compItems)[i];
		if (!s.IsArray () || s.Size () < 3 || !s[0u].IsString () || !s[1u].IsNumber () || !s[2u].IsNumber () || !Index (k.anyag, s[0u].GetString (), c.buildingMaterial)) {
			err = APIERR_BADNAME;
			break;
		}
		c.framePen = toll;
		c.fillThick = s[1u].GetDouble ();
		c.flagBits = s[2u].GetDouble () > 0.5 ? APICWallComp_Core : 0;
		ossz += c.fillThick;
	}
	for (short i = 0; err == NoError && i <= n; ++i) {
		(*d.cwall_compLItems)[i].ltypeInd = vonal;
		(*d.cwall_compLItems)[i].linePen = vonalToll;
	}
	a.compWall.nComps = n;
	a.compWall.totalThick = ossz;
	if (err == NoError)
		err = ACAPI_Attribute_CreateExt (&a, &d);
	ACAPI_DisposeAttrDefsHdlsExt (&d);
	if (err == NoError)
		k.reteg.emplace (nev, a.header.index);
	return err;
}

// Meglévő profil másolata más építőanyaggal: { n: név, an: építőanyag, forras: a minta neve }. Az eredeti változatlan marad.
static GSErrCode ProfilMasolat (const Ertek& v, const std::string& nev, const std::string& forras, Keszen& k)
{
	API_AttributeIndex anyag = {}, minta = {};
	if (nev.empty ())
		return APIERR_BADPARS;
	if (k.profil.count (nev) != 0)
		return NoError;
	if (!Index (k.anyag, Szov (v, "an"), anyag) || !Index (k.profil, forras, minta))
		return APIERR_BADNAME;
	API_AttributeDefExt m = {}, d = {};
	GSErrCode err = ACAPI_Attribute_GetDefExt (API_ProfileID, minta, &m);
	if (err != NoError)
		return err;
	API_Attribute a = {};
	GS::UniString u (nev.c_str (), CC_UTF8);
	a.header.typeID = API_ProfileID;
	a.header.uniStringNamePtr = &u;
	a.profile.beamType = true;
	a.profile.coluType = true;
	UInt32 db = 0;
	try {
		d.profile_vectorImageItems = new ProfileVectorImage ();
		if (m.profile_vectorImageItems != nullptr) {
			for (ConstProfileVectorImageIterator it (*m.profile_vectorImageItems); !it.IsEOI () && err == NoError; ++it) {
				if (it->item_Typ != SyHatch)
					continue;
				const HatchObject& eredeti = it;
				HatchObject h (eredeti);
				h.SetBuildMatIdx (API2AC_AttrIndex (anyag));
				Sy_HatchType ref;
				err = d.profile_vectorImageItems->AddHatch (ref, h);
				++db;
			}
		}
	} catch (const GS::Exception&) {
		err = APIERR_GENERAL;
	}
	if (err == NoError)
		err = db > 0 ? ACAPI_Attribute_CreateExt (&a, &d) : APIERR_BADPARS;
	ACAPI_DisposeAttrDefsHdlsExt (&m);
	ACAPI_DisposeAttrDefsHdlsExt (&d);
	if (err == NoError)
		k.profil.emplace (nev, a.header.index);
	return err;
}

// Saját profil gerendához, pillérhez (lemezszegés, vasbeton tartó): { n: név, an: építőanyag, p: [[x, y], …] }.
// Csak egyszer jön létre; ha a projektben már van ilyen nevű, az marad.
static GSErrCode UjProfil (const Ertek& v, Keszen& k)
{
	const std::string nev = Szov (v, "n");
	const Ertek* p = Tomb (v, "p");
	API_AttributeIndex anyag = {};
	const std::string forras = Szov (v, "forras");
	if (!forras.empty ())
		return ProfilMasolat (v, nev, forras, k);
	if (nev.empty () || p == nullptr || p->Size () < 3 || p->Size () > 60)
		return APIERR_BADPARS;
	if (k.profil.count (nev) != 0)
		return NoError;
	if (!Index (k.anyag, Szov (v, "an"), anyag))
		return APIERR_BADNAME;

	// a körvonal előtt egy üres kezdőpont áll, a végén az első pont ismétlődik
	GS::Array<Coord> pontok;
	GS::Array<PolyArcRec> ivek;
	GS::Array<UInt32> vegek;
	pontok.Push (Coord (0.0, 0.0));
	vegek.Push (0);
	for (rapidjson::SizeType i = 0; i < p->Size (); ++i) {
		double c[2];
		if (!Pont (&(*p)[i], c, 2))
			return APIERR_BADPARS;
		pontok.Push (Coord (c[0], c[1]));
	}
	const Coord elso = pontok[1];
	pontok.Push (elso);
	vegek.Push ((UInt32) (pontok.GetSize () - 1));
	const Ertek* ly = Tomb (v, "ly");			// zártszelvény belső körvonala, a külsővel ellentétes körüljárással
	if (ly != nullptr && ly->Size () >= 3 && ly->Size () <= 60) {
		const UInt32 kezd = pontok.GetSize ();
		for (rapidjson::SizeType i = 0; i < ly->Size (); ++i) {
			double c[2];
			if (!Pont (&(*ly)[i], c, 2))
				return APIERR_BADPARS;
			pontok.Push (Coord (c[0], c[1]));
		}
		const Coord lyelso = pontok[kezd];
		pontok.Push (lyelso);
		vegek.Push ((UInt32) (pontok.GetSize () - 1));
	}

	GSErrCode err = NoError;
	API_Attribute a = {};
	API_AttributeDefExt d = {};
	GS::UniString u (nev.c_str (), CC_UTF8);
	a.header.typeID = API_ProfileID;
	a.header.uniStringNamePtr = &u;
	a.profile.beamType = true;
	a.profile.coluType = true;
	try {
		HatchObject h;
		h.SetPolygonGeometry (pontok, ivek, vegek);
		h.SetBuildMatIdx (API2AC_AttrIndex (anyag));
		h.buildMatFlags = SyHatchFlag_BuildingMaterialHatch;
		h.SetContPen (VBAttr::ExtendedPen ((short) 1));
		h.SetContVis (true);
		ProfileItem elem;
		elem.SetCore (true);
		elem.SetFinish (false);
		elem.SetVisibleCutEndLines (true);
		std::vector<ProfileEdgeData> elek (pontok.GetSize ());
		for (ProfileEdgeData& e : elek) {
			e.SetVisibleLine (true);
			e.SetSurfaceFromBuildMat (true);
		}
		HatchProfileData adat;
		adat.SetProfileItem (elem);
		adat.SetProfileEdgeData (elek);
		h.SetProfileData (std::move (adat));
		d.profile_vectorImageItems = new ProfileVectorImage ();
		Sy_HatchType ref;
		err = d.profile_vectorImageItems->AddHatch (ref, h);
	} catch (const GS::Exception&) {
		err = APIERR_GENERAL;
	}
	if (err == NoError)
		err = ACAPI_Attribute_CreateExt (&a, &d);
	ACAPI_DisposeAttrDefsHdlsExt (&d);
	if (err == NoError)
		k.profil.emplace (nev, a.header.index);
	return err;
}

static API_ElemType RacsTipus ();

// Több csarnok: az elsőnek a kulcsa magában áll, a többié elé a sorszám kerül („2|P0h”). Igaz, ha az elem ezé a csarnoké; ekkor a kulcsból a sorszám lekerül.
static bool Eze (Cimke& c, int csarnok)
{
	const size_t v = c.kulcs.find ('|');
	const int kie = v == std::string::npos ? 1 : std::atoi (c.kulcs.substr (0, v).c_str ());
	if (kie != csarnok)
		return false;
	if (v != std::string::npos)
		c.kulcs = c.kulcs.substr (v + 1);
	return true;
}

static std::string Kulcs (const std::string& ku, int csarnok)
{
	return csarnok > 1 ? std::to_string (csarnok) + "|" + ku : ku;
}

// Az összes csarnok minden eleme, típusonként
static std::vector<API_Guid> Sajatok ()
{
	std::vector<API_Guid> ki;
	std::set<std::string> volt;
	const API_ElemType tipusok[] = { API_ElemType (API_WallID), API_ElemType (API_ColumnID), API_ElemType (API_BeamID), API_ElemType (API_SlabID), API_ElemType (API_RoofID), API_ElemType (API_ObjectID), RacsTipus () };
	for (const API_ElemType& t : tipusok) {
		GS::Array<API_Guid> osszes;
		ACAPI_Element_GetElemList (t, &osszes);
		for (const API_Guid& g : osszes) {
			if (TerepRajz::Jelolt (g, Jel) && volt.insert (Utf8 (APIGuidToString (g))).second)
				ki.push_back (g);
		}
	}
	return ki;
}

// A módosított fal nagy nyílásainak (kapuk) tényleges falnyílása: helye; szélesség; magasság; a fal mentén
static std::string Lyukak (const API_Guid& fal)
{
	std::string s;
	GS::Array<API_Guid> l;
	ACAPI_Grouping_GetConnectedElements (fal, API_ElemType (API_DoorID), &l);
	for (const API_Guid& x : l) {
		API_Element o = {};
		o.header.guid = x;
		double b = 0.0, h = 0.0;
		if (ACAPI_Element_Get (&o) == NoError && o.window.openingBase.width > 1.8 && Falnyilas (x, b, h))
			s += Sz (o.window.objLoc) + Sz (b) + Sz (h);
	}
	return s;
}

GS::UniString Allapot (const GS::UniString& param)
{
	const int csarnok = std::max (1, std::atoi (Utf8 (param).c_str ()));
	// az elemek az alaprajz adatbázisában vannak; a felhasználó ablaka közben nem vált
	API_DatabaseInfo elozo = {}, alaprajz = {};
	const bool volt = ACAPI_Database_GetCurrentDatabase (&elozo) == NoError;
	alaprajz.typeID = APIWind_FloorPlanID;
	const bool valtott = volt && elozo.typeID != APIWind_FloorPlanID;
	if (valtott && ACAPI_Database_ChangeCurrentDatabase (&alaprajz) != NoError)
		return GS::UniString ("#valtas");

	struct Kezi {
		Cimke c;
		std::string most, guid;
		int szint;
		std::string lyuk;
	};
	std::vector<Kezi> kezi;
	std::vector<std::string> kulcsok;
	std::string belyeg;
	int ossz = 0, regi = 0;
	for (const API_Guid& g : Sajatok ()) {
		Cimke c;
		Olvas (g, c);
		if (!Eze (c, csarnok))
			continue;
		++ossz;
		if (c.kulcs.empty ()) {
			++regi;
			continue;
		}
		kulcsok.push_back (c.kulcs);
		if (c.belyeg.size () > belyeg.size () || (c.belyeg.size () == belyeg.size () && c.belyeg > belyeg))
			belyeg = c.belyeg;
		const std::string most = Ujjlenyomat (g);
		if (most == c.ujj)
			continue;
		API_Elem_Head fej = {};
		fej.guid = g;
		ACAPI_Element_GetHeader (&fej);
		kezi.push_back ({ c, most, Utf8 (APIGuidToString (g)), (int) fej.floorInd, fej.type == API_WallID ? Lyukak (g) : std::string () });
	}
	if (valtott)
		ACAPI_Database_ChangeCurrentDatabase (&elozo);

	rapidjson::StringBuffer sb;
	Iro w (sb);
	w.StartObject ();
	w.Key ("ossz");
	w.Int (ossz);
	w.Key ("regi");
	w.Int (regi);
	Kiir (w, "belyeg", belyeg);
	w.Key ("k");
	w.StartArray ();
	for (const std::string& k : kulcsok)
		Kiir (w, nullptr, k);
	w.EndArray ();
	w.Key ("m");
	w.StartArray ();
	for (const Kezi& k : kezi) {
		w.StartObject ();
		Kiir (w, "k", k.c.kulcs);
		Kiir (w, "r", k.c.ujj);
		Kiir (w, "u", k.most);
		Kiir (w, "g", k.guid);
		if (!k.lyuk.empty ())
			Kiir (w, "ly", k.lyuk);
		w.Key ("sz");
		w.Int (k.szint);
		w.EndObject ();
	}
	w.EndArray ();
	w.EndObject ();
	return GS::UniString (sb.GetString (), CC_UTF8);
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
	const bool torles = l != nullptr && Num (d, "torles", 0.0) > 0.5;		// a csarnok minden eleme törlődik, a kézzel módosított is
	if (l == nullptr || (l->Size () == 0) != torles || l->Size () > 5000)
		return GS::UniString ("#hibas");
	const int csarnok = std::max (1, (int) Num (d, "cs", 1.0));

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

	const std::string belyeg = Szov (d, "belyeg");
	std::set<std::string> csere;
	const Ertek* cs = Tomb (d, "csere");
	for (rapidjson::SizeType i = 0; cs != nullptr && i < cs->Size (); ++i) {
		if ((*cs)[i].IsString ())
			csere.insert ((*cs)[i].GetString ());
	}

	std::map<std::string, API_Guid> marad;			// kézzel módosított, a helyén hagyott elemek
	std::vector<std::string> kesz;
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
		for (const API_Guid& g : Sajatok ()) {
			Cimke c;
			Olvas (g, c);
			if (!Eze (c, csarnok))
				continue;
			if (!torles && !c.kulcs.empty () && csere.count (c.kulcs) == 0 && Ujjlenyomat (g) != c.ujj && marad.emplace (c.kulcs, g).second)
				continue;
			regi.Push (g);
		}
		TerepRajz::RegiTorol (regi, torolt, maradt);
		if (torles)
			return NoError;

		const Ertek* ujr = Tomb (d, "uj");
		for (rapidjson::SizeType i = 0; ujr != nullptr && i < ujr->Size (); ++i) {
			const GSErrCode h = (*ujr)[i].IsObject () ? UjReteg ((*ujr)[i], k) : APIERR_BADPARS;
			if (h != NoError)
				Rossz ("reteg", h);
		}
		const Ertek* ujp = Tomb (d, "ujp");
		for (rapidjson::SizeType i = 0; ujp != nullptr && i < ujp->Size (); ++i) {
			const GSErrCode h = (*ujp)[i].IsObject () ? UjProfil ((*ujp)[i], k) : APIERR_BADPARS;
			if (h != NoError)
				Rossz ("profil", h);
		}

		std::vector<API_Guid> uj (l->Size (), APINULLGuid);
		for (rapidjson::SizeType i = 0; i < l->Size (); ++i) {
			const Ertek& v = (*l)[i];
			if (!v.IsObject ())
				continue;
			const std::string t = Szov (v, "t"), ku = Szov (v, "ku");
			const auto megvan = marad.find (ku);
			if (!ku.empty () && megvan != marad.end ()) {
				uj[i] = megvan->second;
				continue;
			}
			API_Element e = {};
			API_ElementMemo memo = {};
			GSErrCode h = t == "pil" ? Pillar (v, k, e, memo) : t == "rud" ? Rud (v, k, e, memo) : t == "fal" ? Fal (v, k, e, memo) : t == "lem" ? Lemez (v, k, e, memo)
				: t == "teto" ? Teto (v, k, e, memo) : t == "racs" ? Racs (v, k, e, memo) : APIERR_BADPARS;
			if (h == NoError) {
				h = ACAPI_Element_Create (&e, &memo);
				if (h == NoError) {
					h = t == "rud" && Num (v, "h2", 0.0) > 0.0 ? Aranyok (e.header.guid, std::min (0.95, std::max (0.05, Num (v, "ar", 0.5)))) : NoError;
					if (h == NoError)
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
			kesz.push_back (ku);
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
		// vágások: a fal tető fölé nyúló része, a keret sarkai; vag: a vágó elem fölötti, vagle: az alatta lévő rész esik le
		for (const char* mezo : { "vag", "vagle" })
		for (rapidjson::SizeType i = 0; i < l->Size (); ++i) {
			const Ertek* vag = (*l)[i].IsObject () ? Tomb ((*l)[i], mezo) : nullptr;
			for (rapidjson::SizeType j = 0; vag != nullptr && uj[i] != APINULLGuid && j < vag->Size (); ++j) {
				const int c = (*vag)[j].IsInt () ? (*vag)[j].GetInt () : -1;
				if (c < 0 || c >= (int) uj.size () || uj[c] == APINULLGuid)
					continue;
				const std::string kf = Szov ((*l)[i], "ku"), kt = Szov ((*l)[(rapidjson::SizeType) c], "ku");
				if (marad.count (kf) != 0 && marad.count (kt) != 0)
					continue;				// mindkettő a helyén maradt, a köztük lévő vágás is megvan
				const GSErrCode h = ACAPI_Element_SolidLink_Create (uj[i], uj[c], mezo[3] == '\0' ? APISolid_SubstUp : APISolid_SubstDown, APISolidFlag_SkipPolygonHoles);
				if (h != NoError)
					Rossz ("vagas", h);
			}
		}
		// a kész elemek ujjlenyomata: ehhez képest látszik később a kézi módosítás
		for (rapidjson::SizeType i = 0; i < l->Size (); ++i) {
			const std::string ku = (*l)[i].IsObject () ? Szov ((*l)[i], "ku") : std::string ();
			if (!ku.empty () && uj[i] != APINULLGuid && marad.count (ku) == 0)
				Rogzit (uj[i], { Kulcs (ku, csarnok), belyeg, Ujjlenyomat (uj[i]) });
		}
		return db == 0 && marad.empty () ? (elsoHiba != NoError ? elsoHiba : APIERR_GENERAL) : NoError;		// hiba esetén az előző csarnok megmarad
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
	w.Key ("marad");
	w.StartArray ();
	for (const auto& m : marad)
		Kiir (w, nullptr, m.first);
	w.EndArray ();
	w.Key ("kesz");
	w.StartArray ();
	for (const std::string& n : kesz)
		Kiir (w, nullptr, n);
	w.EndArray ();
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

// --- Lehelyezési pont az alaprajzon --------------------------------------------------------------------------------------------
// A bekérés az Archicad fő eseményhurkából fut (saját parancs), mert a böngészőablak hívásából nem indítható biztonságosan. Az ablak közben az eredményt kérdezgeti.

static const GSType PontParancs = 'CSPT';
static std::string pontEredmeny;			// üres: nincs kérés; "?": vár a kattintásra; "x;y" vagy "x;y;szög"; "-": megszakítva; "#…": hiba
static bool pontIrany = false;

static void Felirat (char* hova, size_t n, const char* szoveg)
{
	const std::string t = GS::UniString (szoveg, CC_UTF8).ToCStr ().Get ();
	const size_t m = std::min (n - 1, t.size ());
	std::memcpy (hova, t.data (), m);
	hova[m] = '\0';
}

static GSErrCode PontKeres ()
{
	API_WindowInfo ablak = {};
	ablak.typeID = APIWind_FloorPlanID;
	ACAPI_Window_ChangeWindow (&ablak);
	API_DatabaseInfo most = {};
	if (ACAPI_Database_GetCurrentDatabase (&most) != NoError || most.typeID != APIWind_FloorPlanID) {
		pontEredmeny = "#valtas";
		return NoError;
	}
	API_GetPointType p = {};
	Felirat (p.prompt, sizeof (p.prompt), "Kattints a csarnok lehelyez\xC3\xA9si pontj\xC3\xA1ra");
	GSErrCode err = ACAPI_UserInput_GetPoint (&p);
	if (err != NoError) {
		pontEredmeny = "-";
		return NoError;
	}
	std::ostringstream ki;
	ki.imbue (std::locale::classic ());
	ki.precision (12);
	ki << p.pos.x << ';' << p.pos.y;
	if (pontIrany) {
		API_GetLineType v = {};
		Felirat (v.prompt, sizeof (v.prompt), "Kattints a csarnok hossz\xC3\xA1nak ir\xC3\xA1ny\xC3\xA1ra");
		v.startCoord = p.pos;
		err = ACAPI_UserInput_GetLine (&v);
		if (err != NoError) {
			pontEredmeny = "-";
			return NoError;
		}
		const double dx = v.pos.x - p.pos.x, dy = v.pos.y - p.pos.y;
		if (std::sqrt (dx * dx + dy * dy) > 0.01)
			ki << ';' << std::atan2 (dy, dx) * 180.0 / Pi;
	}
	pontEredmeny = ki.str ();
	return NoError;
}

static GSErrCode __ACENV_CALL PontKezelo (GSHandle, GSPtr, bool)
{
	try {
		return PontKeres ();
	} catch (...) {
		pontEredmeny = "#hiba";
		return NoError;
	}
}

GSErrCode PontSzolgaltatas ()
{
	return ACAPI_AddOnAddOnCommunication_RegisterSupportedService (PontParancs, 1L);
}

GSErrCode PontTelepites ()
{
	return ACAPI_AddOnIntegration_InstallModulCommandHandler (PontParancs, 1L, PontKezelo);
}

GS::UniString Pont (const GS::UniString& param)
{
	const std::string s = Utf8 (param);
	if (s == "?") {
		const std::string e = pontEredmeny;
		if (e != "?")
			pontEredmeny.clear ();
		return GS::UniString (e.c_str (), CC_UTF8);
	}
	if (pontEredmeny == "?")
		return GS::UniString ("?");				// már vár egy kattintásra
	pontIrany = s == "irany";
	API_ModulID en = {};
	en.developerID = 1177770567;				// az AddOnFix.grc 'MDID' azonosítói
	en.localID = 1976976781;
	pontEredmeny = "?";
	const GSErrCode err = ACAPI_AddOnAddOnCommunication_CallFromEventLoop (&en, PontParancs, 1L, nullptr, false, nullptr);
	if (err != NoError) {
		pontEredmeny.clear ();
		return Hiba ("#pont", err);
	}
	return GS::UniString ("?");
}

}
