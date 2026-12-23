// PHN Asszisztens – egyedi profilok és profilmódosítók.

#include "Profil.hpp"

#include <algorithm>
#include <cmath>
#include <cstdio>
#include <string>
#include <vector>

#include "ProfileVectorImage.hpp"
#include "ProfileVectorImageOperations.hpp"
#include "ProfileVectorImageParameter.hpp"
#include "EdgeOffsetParameter.hpp"
#include "AssociatedEdgeId.hpp"
#include "HatchEdgeId.hpp"
#include "Anchor.hpp"
#include "DimensionControlTool.hpp"
#include "SyHatchObject.hpp"
#include "ProfileAdditionalInfo.hpp"

#include "document.h"
#include "writer.h"
#include "stringbuffer.h"

namespace Profil {

typedef rapidjson::Writer<rapidjson::StringBuffer> Iro;

static std::string Utf8 (const GS::UniString& u)
{
	return std::string (u.ToCStr (CC_UTF8).Get ());
}

static std::string Azonosito (const PVI::ProfileParameterId& id)
{
	return Utf8 (id.ToUniString ());
}

// --- A profilok megkeresése az elemben ------------------------------------------

struct Hely {
	ProfileVectorImage*	kep = nullptr;
	API_AttributeIndex	attr;
	bool				eredeti = false;		// customOrigProfile (különben stretchedProfile)
};

static void Hozzaad (std::vector<Hely>& h, ProfileVectorImage* orig, ProfileVectorImage* nyujtott, const API_AttributeIndex& attr)
{
	if (orig != nullptr) {
		Hely x;
		x.kep = orig;
		x.attr = attr;
		x.eredeti = true;
		h.push_back (x);
	}
	if (nyujtott != nullptr) {
		Hely x;
		x.kep = nyujtott;
		x.attr = attr;
		h.push_back (x);
	}
}

static std::vector<Hely> Profilok (const API_Element& e, API_ElementMemo& memo)
{
	std::vector<Hely> h;
	switch (e.header.type.typeID) {
		case API_WallID:
			if (e.wall.modelElemStructureType == API_ProfileStructure)
				Hozzaad (h, memo.customOrigProfile, memo.stretchedProfile, e.wall.profileAttr);
			break;

		case API_BeamID:
		case API_ColumnID: {
			bool gerenda = e.header.type.typeID == API_BeamID;
			UInt32 szegmensek = gerenda ? e.beam.nSegments : e.column.nSegments;
			UInt32 profilok = gerenda ? e.beam.nProfiles : e.column.nProfiles;
			if (memo.assemblySegmentProfiles == nullptr)
				break;
			for (UInt32 p = 0; p < profilok; ++p) {
				API_AssemblySegmentProfileData& sp = memo.assemblySegmentProfiles[p];
				UInt32 i = sp.segmentIndex;
				if (i >= szegmensek)
					continue;
				const API_AssemblySegmentData* adat = nullptr;
				if (gerenda && memo.beamSegments != nullptr)
					adat = &memo.beamSegments[i].assemblySegmentData;
				else if (!gerenda && memo.columnSegments != nullptr)
					adat = &memo.columnSegments[i].assemblySegmentData;
				if (adat == nullptr || adat->modelElemStructureType != API_ProfileStructure)
					continue;
				Hozzaad (h, sp.customOrigProfile, sp.stretchedProfile, adat->profileAttr);
			}
			break;
		}

		default:
			break;
	}
	return h;
}

// --- Módosítók ------------------------------------------------------------------

struct Modosito {
	std::string	id;
	GS::UniString nev;
	double		ertek = 0.0;
	bool		vanErtek = false;
	Coord		a;
	Coord		b;
	bool		vanVonal = false;
	std::vector<GS::Guid> retegek;		// azok a rétegek, amelyeknek élét a módosító mozgatja
};

static Coord Vetites (const Coord& p, const Sector& s)
{
	double vx = s.c2.x - s.c1.x;
	double vy = s.c2.y - s.c1.y;
	double l2 = vx * vx + vy * vy;
	if (l2 < 1e-14)
		return s.c1;
	double t = ((p.x - s.c1.x) * vx + (p.y - s.c1.y) * vy) / l2;
	Coord r;
	r.x = s.c1.x + t * vx;
	r.y = s.c1.y + t * vy;
	return r;
}

static void MeretVonal (const ProfileVectorImage& kep, const PVI::ProfileVectorImageParameter& par, Modosito& m)
{
	if (par.GetType () != PVI::ProfileVectorImageParameter::ParameterType::EdgeOffset)
		return;
	GS::Optional<PVI::DimensionControlTool> eszkoz = kep.GetDimensionControlTool (par.GetEdgeOffsetParameter ().GetDimControlToolID ());
	if (!eszkoz.HasValue ())
		return;
	GS::Optional<AnchorGeometry> ga = ProfileVectorImageOperations::ResolveAnchorGeometry (kep, eszkoz->GetBegAnchorID ());
	GS::Optional<AnchorGeometry> gb = ProfileVectorImageOperations::ResolveAnchorGeometry (kep, eszkoz->GetEndAnchorID ());
	if (!ga.HasValue () || !gb.HasValue ())
		return;

	auto kozep = [] (const Sector& s) { Coord c; c.x = (s.c1.x + s.c2.x) / 2.0; c.y = (s.c1.y + s.c2.y) / 2.0; return c; };
	if (ga->isPointAnchor && gb->isPointAnchor) {
		m.a = ga->anchorPoint;
		m.b = gb->anchorPoint;
	} else if (ga->isPointAnchor) {
		m.a = ga->anchorPoint;
		m.b = Vetites (m.a, gb->anchorEdgeSector);
	} else if (gb->isPointAnchor) {
		m.b = gb->anchorPoint;
		m.a = Vetites (m.b, ga->anchorEdgeSector);
	} else {
		m.a = kozep (ga->anchorEdgeSector);
		m.b = Vetites (m.a, gb->anchorEdgeSector);
	}
	m.vanVonal = true;
}

static std::vector<Modosito> Modositok (const ProfileVectorImage& kep, const GS::HashTable<PVI::ProfileParameterId, GS::UniString>* nevek)
{
	std::vector<Modosito> lista;
	kep.GetParameterTable ().EnumerateConst ([&] (const PVI::ProfileParameterId& id, const GS::HashSet<PVI::ProfileParameterSetupId>& beallitasok) {
		if (beallitasok.IsEmpty ())
			return;
		Modosito m;
		m.id = Azonosito (id);
		if (nevek != nullptr) {
			const GS::UniString* n = nullptr;
			if (nevek->Get (id, &n) && n != nullptr)
				m.nev = *n;
		}
		GS::Optional<double> e = ProfileVectorImageOperations::CalculateParameterValue (kep, id);
		if (e.HasValue ()) {
			m.ertek = *e;
			m.vanErtek = true;
		}
		MeretVonal (kep, kep.GetParameterDef (*beallitasok.Begin ()), m);
		beallitasok.Enumerate ([&] (const PVI::ProfileParameterSetupId& sid) {
			const PVI::ProfileVectorImageParameter& par = kep.GetParameterDef (sid);
			if (par.GetType () != PVI::ProfileVectorImageParameter::ParameterType::EdgeOffset)
				return;
			for (const PVI::AssociatedEdge& el : par.GetEdgeOffsetParameter ().GetAssociatedEdges ())
				m.retegek.push_back (el.GetHatchEdgeId ().GetHatchId ());
		});
		lista.push_back (m);
	});
	return lista;
}

// --- Módosító beállítása az élek eltolásával --------------------------------------

struct Mozgatas {
	GS::Guid reteg;		// csak ennek a rétegnek a sarkai mozdulnak, a vele egybeeső szomszédoké nem
	Coord	honnan;
	double	dx;
	double	dy;
};

struct Geometria {
	GS::Array<Coord>		pontok;
	GS::Array<PolyArcRec>	ivek;
	GS::Array<UInt32>		vegek;
};

static std::vector<Geometria> Mentes (ProfileVectorImage& kep)
{
	std::vector<Geometria> g;
	ProfileVectorImageOperations::EnumerateHatchObjectsNotConst (kep, [&] (HatchObject& h) {
		Geometria x;
		x.pontok = h.GetCoords ();
		x.ivek = h.GetArcs ();
		x.vegek = h.GetSubPolyEnds ();
		g.push_back (x);
	});
	return g;
}

static void Visszaallitas (ProfileVectorImage& kep, const std::vector<Geometria>& g)
{
	size_t i = 0;
	ProfileVectorImageOperations::EnumerateHatchObjectsNotConst (kep, [&] (HatchObject& h) {
		if (i < g.size ())
			h.SetPolygonGeometry (g[i].pontok, g[i].ivek, g[i].vegek);
		++i;
	});
}

static bool Egyezik (const Coord& a, const Coord& b)
{
	return std::fabs (a.x - b.x) < 1e-7 && std::fabs (a.y - b.y) < 1e-7;
}

// Ha egy oldal több, egy egyenesbe eső élből áll, de a módosítóhoz csak az egyik tartozik, a folytatása is
// vele mozdul; különben a közös sarok elmozdulna, a túlsó vége nem, és a réteg ékké torzulna.
static std::vector<Mozgatas> RetegMozgatasai (HatchObject& h, const std::vector<Mozgatas>& mozgatasok)
{
	std::vector<Mozgatas> l;
	for (const Mozgatas& m : mozgatasok) {
		if (m.reteg == h.GetUniqueId ())
			l.push_back (m);
	}
	if (l.empty ())
		return l;

	const GS::Array<Coord> p = h.GetCoords ();
	const GS::Array<UInt32> vegek = h.GetSubPolyEnds ();
	auto felvesz = [&] (const Mozgatas& minta, const Coord& hova) {
		for (const Mozgatas& m : l) {
			if (Egyezik (m.honnan, hova) && std::fabs (m.dx - minta.dx) < 1e-9 && std::fabs (m.dy - minta.dy) < 1e-9)
				return false;
		}
		Mozgatas uj = minta;
		uj.honnan = hova;
		l.push_back (uj);
		return true;
	};
	for (bool valtozott = true; valtozott; ) {
		valtozott = false;
		for (UIndex i = 1; i + 1 < p.GetSize (); ++i) {
			bool konturVege = false;
			for (UInt32 v : vegek)
				konturVege = konturVege || v == i;
			double ex = p[i + 1].x - p[i].x;
			double ey = p[i + 1].y - p[i].y;
			double eh = std::sqrt (ex * ex + ey * ey);
			if (konturVege || eh < 1e-9)
				continue;
			for (size_t k = 0; k < l.size (); ++k) {
				const Mozgatas m = l[k];
				double dh = std::sqrt (m.dx * m.dx + m.dy * m.dy);
				if (std::fabs (ex * m.dx + ey * m.dy) > 1e-6 * eh * dh)
					continue;
				if (Egyezik (m.honnan, p[i]))
					valtozott = felvesz (m, p[i + 1]) || valtozott;
				else if (Egyezik (m.honnan, p[i + 1]))
					valtozott = felvesz (m, p[i]) || valtozott;
			}
		}
	}
	return l;
}

static void Eltolas (ProfileVectorImage& kep, const std::vector<Mozgatas>& mozgatasok, double elojel)
{
	ProfileVectorImageOperations::EnumerateHatchObjectsNotConst (kep, [&] (HatchObject& h) {
		const std::vector<Mozgatas> sajat = RetegMozgatasai (h, mozgatasok);
		if (sajat.empty ())
			return;
		GS::Array<Coord> p = h.GetCoords ();
		bool valtozott = false;
		for (UIndex i = 1; i < p.GetSize (); ++i) {		// a 0. elem nem csúcs
			// Két mozgó él közös sarka mindkét irányban elmozdul; azonos irányban csak egyszer.
			const Coord eredeti = p[i];
			std::vector<Coord> volt;
			for (const Mozgatas& m : sajat) {
				if (!Egyezik (eredeti, m.honnan))
					continue;
				Coord d;
				d.x = m.dx;
				d.y = m.dy;
				bool marVolt = false;
				for (const Coord& v : volt)
					marVolt = marVolt || Egyezik (v, d);
				if (marVolt)
					continue;
				volt.push_back (d);
				p[i].x += elojel * d.x;
				p[i].y += elojel * d.y;
				valtozott = true;
			}
		}
		if (valtozott)
			h.SetPolygonGeometry (p, h.GetArcs (), h.GetSubPolyEnds ());
	});
}

// Egy módosító értékének beállítása egy profilképen. true, ha a visszamért érték egyezik.
static bool Beallit (ProfileVectorImage& kep, const PVI::ProfileParameterId& id, double cel)
{
	GS::Optional<double> most = ProfileVectorImageOperations::CalculateParameterValue (kep, id);
	if (!most.HasValue ())
		return false;
	double delta = cel - *most;
	if (std::fabs (delta) < 1e-6)
		return true;

	std::vector<Mozgatas> mozgatasok;
	const GS::HashSet<PVI::ProfileParameterSetupId>& beallitasok = kep.GetSetupIDs (id);
	beallitasok.Enumerate ([&] (const PVI::ProfileParameterSetupId& sid) {
		const PVI::ProfileVectorImageParameter& par = kep.GetParameterDef (sid);
		if (par.GetType () != PVI::ProfileVectorImageParameter::ParameterType::EdgeOffset)
			return;
		for (const PVI::AssociatedEdge& el : par.GetEdgeOffsetParameter ().GetAssociatedEdges ()) {
			GS::Optional<Sector> s = ProfileVectorImageOperations::GetEdge (kep, el.GetHatchEdgeId ());
			if (!s.HasValue ())
				continue;
			double vx = s->c2.x - s->c1.x;
			double vy = s->c2.y - s->c1.y;
			double l = std::sqrt (vx * vx + vy * vy);
			if (l < 1e-9)
				continue;
			// jobbra mutató normális; a bal oldali élek ellentétes irányba mozognak
			double nx = vy / l;
			double ny = -vx / l;
			double irany = (el.GetDirectionFlag () == PVI::AssociatedEdge::DirectionFlag::Right) ? 1.0 : -1.0;
			Mozgatas m1 = { el.GetHatchEdgeId ().GetHatchId (), s->c1, irany * nx * delta, irany * ny * delta };
			Mozgatas m2 = { el.GetHatchEdgeId ().GetHatchId (), s->c2, irany * nx * delta, irany * ny * delta };
			mozgatasok.push_back (m1);
			mozgatasok.push_back (m2);
		}
	});
	if (mozgatasok.empty ())
		return false;

	std::vector<Geometria> mentett = Mentes (kep);
	for (double elojel : { 1.0, -1.0 }) {
		Eltolas (kep, mozgatasok, elojel);
		GS::Optional<double> uj = ProfileVectorImageOperations::CalculateParameterValue (kep, id);
		if (uj.HasValue () && std::fabs (*uj - cel) < 1e-5)
			return true;
		Visszaallitas (kep, mentett);
	}
	return false;
}

static bool ErtekekBeallitasa (ProfileVectorImage& kep, const Ertekek& ertekek)
{
	std::vector<PVI::ProfileParameterId> idk;
	kep.GetParameterTable ().EnumerateConst ([&] (const PVI::ProfileParameterId& id, const GS::HashSet<PVI::ProfileParameterSetupId>&) {
		idk.push_back (id);
	});
	// A méretek egymásra hatnak (a falvastagság a mellette lévő réteg vastagságát is), ezért addig megyünk
	// körbe, amíg minden méret egyszerre a kért értéken áll.
	for (int kor = 0; kor < 8; ++kor) {
		bool mindJo = true;
		for (const PVI::ProfileParameterId& id : idk) {
			auto it = ertekek.find (Azonosito (id));
			if (it == ertekek.end ())
				continue;
			GS::Optional<double> most = ProfileVectorImageOperations::CalculateParameterValue (kep, id);
			if (most.HasValue () && std::fabs (*most - it->second) < 1e-5)
				continue;
			mindJo = false;
			Beallit (kep, id, it->second);
		}
		if (mindJo)
			return true;
	}
	return false;
}

// --- Attribútum adatai ------------------------------------------------------------

struct AttrAdat {
	GS::UniString	nev;
	GS::HashTable<PVI::ProfileParameterId, GS::UniString> modositoNevek;
};

static AttrAdat Attributum (const API_AttributeIndex& index)
{
	AttrAdat a;
	API_Attribute attr = {};
	attr.header.typeID = API_ProfileID;
	attr.header.index = index;
	attr.header.uniStringNamePtr = &a.nev;
	ACAPI_Attribute_Get (&attr);

	API_AttributeDefExt defs = {};
	if (ACAPI_Attribute_GetDefExt (API_ProfileID, index, &defs) == NoError) {
		if (defs.profile_vectorImageParameterNames != nullptr)
			a.modositoNevek = *defs.profile_vectorImageParameterNames;
		ACAPI_DisposeAttrDefsHdlsExt (&defs);
	}
	return a;
}

// --- Hiányzó módosítók pótlása a profil-attribútumból ---------------------------------

static UInt32 ModositoSzam (const ProfileVectorImage* kep)
{
	UInt32 n = 0;
	if (kep != nullptr)
		kep->GetParameterTable ().EnumerateConst ([&] (const PVI::ProfileParameterId&, const GS::HashSet<PVI::ProfileParameterSetupId>&) { ++n; });
	return n;
}

// Az Archicad az elem saját profilját csak akkor adja módosítókkal, ha azt már átírták. Alapértéken a saját
// profil hiányzik, a nyújtottban pedig nincsenek módosítók: ilyenkor az attribútum profiljának másolata lesz
// a saját profil. Ha a nyújtottat el kell dobni (alkalmazáskor), az Archicad számolja újra.
static void EgyPotlasa (ProfileVectorImage*& orig, ProfileVectorImage*& nyujtott, const API_AttributeIndex& index, bool nyujtottTorlese)
{
	if (ModositoSzam (orig) == 0) {
		API_AttributeDefExt defs = {};
		if (ACAPI_Attribute_GetDefExt (API_ProfileID, index, &defs) == NoError) {
			if (ModositoSzam (defs.profile_vectorImageItems) > 0) {
				if (orig == nullptr)
					orig = new ProfileVectorImage ();
				*orig = *defs.profile_vectorImageItems;
			}
			ACAPI_DisposeAttrDefsHdlsExt (&defs);
		}
	}
	if (nyujtottTorlese && orig != nullptr && nyujtott != nullptr) {
		delete nyujtott;
		nyujtott = nullptr;
	}
}

static void Potlas (API_Element& e, API_ElementMemo& memo, bool nyujtottTorlese)
{
	if (e.header.type.typeID == API_WallID) {
		if (e.wall.modelElemStructureType == API_ProfileStructure)
			EgyPotlasa (memo.customOrigProfile, memo.stretchedProfile, e.wall.profileAttr, nyujtottTorlese);
		return;
	}
	bool gerenda = e.header.type.typeID == API_BeamID;
	if (!gerenda && e.header.type.typeID != API_ColumnID)
		return;

	UInt32 szegmensek = gerenda ? e.beam.nSegments : e.column.nSegments;
	auto szegmens = [&] (UInt32 i) -> const API_AssemblySegmentData* {
		if (gerenda)
			return memo.beamSegments != nullptr ? &memo.beamSegments[i].assemblySegmentData : nullptr;
		return memo.columnSegments != nullptr ? &memo.columnSegments[i].assemblySegmentData : nullptr;
	};

	// Ha a szegmensekhez egyáltalán nem jött profil, helyet foglalunk nekik.
	if (memo.assemblySegmentProfiles == nullptr) {
		std::vector<UInt32> profilos;
		for (UInt32 i = 0; i < szegmensek; ++i) {
			const API_AssemblySegmentData* a = szegmens (i);
			if (a != nullptr && a->modelElemStructureType == API_ProfileStructure)
				profilos.push_back (i);
		}
		if (profilos.empty ())
			return;
		memo.assemblySegmentProfiles = reinterpret_cast<API_AssemblySegmentProfileData*> (
			BMAllocatePtr ((GSSize) (profilos.size () * sizeof (API_AssemblySegmentProfileData)), ALLOCATE_CLEAR, 0));
		if (memo.assemblySegmentProfiles == nullptr)
			return;
		for (size_t i = 0; i < profilos.size (); ++i)
			memo.assemblySegmentProfiles[i].segmentIndex = profilos[i];
		if (gerenda)
			e.beam.nProfiles = (UInt32) profilos.size ();
		else
			e.column.nProfiles = (UInt32) profilos.size ();
	}

	UInt32 profilok = gerenda ? e.beam.nProfiles : e.column.nProfiles;
	for (UInt32 p = 0; p < profilok; ++p) {
		API_AssemblySegmentProfileData& sp = memo.assemblySegmentProfiles[p];
		if (sp.segmentIndex >= szegmensek)
			continue;
		const API_AssemblySegmentData* a = szegmens (sp.segmentIndex);
		if (a != nullptr && a->modelElemStructureType == API_ProfileStructure)
			EgyPotlasa (sp.customOrigProfile, sp.stretchedProfile, a->profileAttr, nyujtottTorlese);
	}
}

// --- JSON-leírás --------------------------------------------------------------------

static void Pont (Iro& w, const Coord& c)
{
	w.StartArray ();
	w.Double (c.x);
	w.Double (c.y);
	w.EndArray ();
}

// A réteg építőanyagának felületszíne "#rrggbb" alakban; üres, ha nem olvasható.
static std::string AnyagSzin (const API_AttributeIndex& epitoanyag)
{
	API_Attribute a = {};
	a.header.typeID = API_BuildingMaterialID;
	a.header.index = epitoanyag;
	if (ACAPI_Attribute_Get (&a) != NoError)
		return std::string ();
	API_Attribute f = {};
	f.header.typeID = API_MaterialID;
	f.header.index = a.buildingMaterial.cutMaterial;
	if (ACAPI_Attribute_Get (&f) != NoError)
		return std::string ();
	auto bajt = [] (double v) { return (int) std::lround (std::min (1.0, std::max (0.0, v)) * 255.0); };
	char szoveg[8];
	std::snprintf (szoveg, sizeof (szoveg), "#%02x%02x%02x", bajt (f.material.surfaceRGB.f_red), bajt (f.material.surfaceRGB.f_green), bajt (f.material.surfaceRGB.f_blue));
	return std::string (szoveg);
}

static void KepLeirasa (Iro& w, const ProfileVectorImage& kep, const GS::HashTable<PVI::ProfileParameterId, GS::UniString>& nevek)
{
	std::vector<GS::Guid> sorrend;
	w.Key ("skinek");
	w.StartArray ();
	kep.GetConstHatchObjects ().EnumerateValuesConst ([&] (const HatchObject& h) {
		const GS::Array<Coord>& p = h.GetCoords ();
		const GS::Array<UInt32>& vegek = h.GetSubPolyEnds ();
		if (p.GetSize () < 3)
			return;
		const char* tipus = "egyeb";
		if (h.HasCoreProfileItem ())
			tipus = "mag";
		else if (h.HasProfileInfo () && h.GetProfileItem ().IsFinish ())
			tipus = "burkolat";

		w.StartObject ();
		w.Key ("t");
		w.String (tipus);
		sorrend.push_back (h.GetUniqueId ());
		if (h.IsBuildingMaterialHatch ()) {
			std::string szin = AnyagSzin (ACAPI_CreateAttributeIndex (h.GetBuildMatIdx ().ToGSAttributeIndex ()));
			if (!szin.empty ()) {
				w.Key ("c");
				w.String (szin.c_str ());
			}
		}
		w.Key ("k");
		w.StartArray ();
		UInt32 elozo = 0;
		auto kontur = [&] (UInt32 tol, UInt32 ig) {
			w.StartArray ();
			for (UInt32 i = tol; i <= ig && i < p.GetSize (); ++i)
				Pont (w, p[i]);
			w.EndArray ();
		};
		if (vegek.IsEmpty ()) {
			kontur (1, (UInt32) p.GetSize () - 1);
		} else {
			for (UInt32 v : vegek) {
				if (v > elozo + 1)
					kontur (elozo + 1, v);
				elozo = v;
			}
		}
		w.EndArray ();
		w.EndObject ();
	});
	w.EndArray ();

	w.Key ("mod");
	w.StartArray ();
	for (const Modosito& m : Modositok (kep, &nevek)) {
		w.StartObject ();
		w.Key ("id");
		w.String (m.id.c_str ());
		std::string n = Utf8 (m.nev);
		w.Key ("nev");
		w.String (n.c_str ());
		if (m.vanErtek) {
			w.Key ("ertek");
			w.Double (m.ertek);
		}
		if (m.vanVonal) {
			w.Key ("a");
			Pont (w, m.a);
			w.Key ("b");
			Pont (w, m.b);
		}
		w.Key ("s");
		w.StartArray ();
		for (size_t i = 0; i < sorrend.size (); ++i) {
			if (std::find (m.retegek.begin (), m.retegek.end (), sorrend[i]) != m.retegek.end ())
				w.Int ((int) i);
		}
		w.EndArray ();
		w.EndObject ();
	}
	w.EndArray ();
}

// --- Nyilvános függvények --------------------------------------------------------

Ertekek ErtekekBeolvasasa (const GS::UniString& json)
{
	Ertekek e;
	std::string s = Utf8 (json);
	if (s.empty ())
		return e;
	rapidjson::Document d;
	d.Parse (s.c_str ());
	if (d.HasParseError () || !d.IsObject ())
		return e;
	for (auto it = d.MemberBegin (); it != d.MemberEnd (); ++it) {
		if (it->value.IsNumber ())
			e[std::string (it->name.GetString (), it->name.GetStringLength ())] = it->value.GetDouble ();
	}
	return e;
}

GS::UniString Leiras (const GS::UniString& kedvencNev, const Ertekek& ertekek)
{
	API_Favorite kedvenc (kedvencNev);
	kedvenc.memo.New ();
	if (ACAPI_Favorite_Get (&kedvenc) != NoError)
		return GS::UniString ();

	GS::UniString eredmeny;
	Potlas (kedvenc.element, kedvenc.memo.Get (), false);
	std::vector<Hely> helyek = Profilok (kedvenc.element, kedvenc.memo.Get ());

	// Az elsőt mutatjuk: az elem saját (módosítóértékes) profilja, ha van; különben a nyújtott.
	if (!helyek.empty ()) {
		Hely& h = helyek.front ();
		AttrAdat attr = Attributum (h.attr);
		ProfileVectorImage kep = *h.kep;
		bool beallitva = ertekek.empty () ? true : ErtekekBeallitasa (kep, ertekek);

		rapidjson::StringBuffer sb;
		Iro w (sb);
		w.StartObject ();
		std::string nev = Utf8 (attr.nev);
		w.Key ("profil");
		w.String (nev.c_str ());
		w.Key ("szegmensek");
		w.Int ((int) helyek.size ());
		w.Key ("beallithato");
		w.Bool (beallitva);
		ProfileVectorImageOperations::Dimensions m = ProfileVectorImageOperations::CalculateBuildingDimensions (kep);
		w.Key ("szel");
		w.Double (m.width);
		w.Key ("mag");
		w.Double (m.height);
		KepLeirasa (w, kep, attr.modositoNevek);
		w.EndObject ();
		eredmeny = GS::UniString (sb.GetString (), CC_UTF8);
	}

	ACAPI_DisposeElemMemoHdls (&kedvenc.memo.Get ());
	return eredmeny;
}

GS::UniString Alkalmaz (API_Element& elem, API_ElementMemo& memo, const Ertekek& ertekek)
{
	if (ertekek.empty ())
		return GS::UniString ();
	Potlas (elem, memo, true);
	std::vector<Hely> helyek = Profilok (elem, memo);
	if (helyek.empty ())
		return GS::UniString ("#profil_nincs");
	bool ok = true;
	for (Hely& h : helyek) {
		if (!ErtekekBeallitasa (*h.kep, ertekek))
			ok = false;
	}
	return ok ? GS::UniString () : GS::UniString ("#profil_beallitas");
}

GS::UniString Ellenorzes (const API_ElemType& tipus, const Ertekek& ertekek)
{
	if (ertekek.empty ())
		return GS::UniString ();

	API_Element elem = {};
	API_ElementMemo memo = {};
	elem.header.type = tipus;
	if (ACAPI_Element_GetDefaults (&elem, &memo) != NoError)
		return GS::UniString ("#profil_ellenorzes");

	bool ok = true;
	UInt32 mert = 0;
	std::vector<Hely> helyek = Profilok (elem, memo);
	for (Hely& h : helyek) {
		if (!h.eredeti && helyek.size () > 1)
			continue;		// a saját profilt mérjük, ha van
		h.kep->GetParameterTable ().EnumerateConst ([&] (const PVI::ProfileParameterId& id, const GS::HashSet<PVI::ProfileParameterSetupId>&) {
			auto it = ertekek.find (Azonosito (id));
			if (it == ertekek.end ())
				return;
			++mert;
			GS::Optional<double> v = ProfileVectorImageOperations::CalculateParameterValue (*h.kep, id);
			if (!v.HasValue () || std::fabs (*v - it->second) > 1e-4)
				ok = false;
		});
	}
	ACAPI_DisposeElemMemoHdls (&memo);
	return (ok && mert > 0) ? GS::UniString () : GS::UniString ("#profil_nem_vette_at");
}

}
