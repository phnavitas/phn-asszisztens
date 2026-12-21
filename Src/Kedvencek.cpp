// PHN Asszisztens – kedvencek-ablak megvalósítása.

#include "Kedvencek.hpp"

#include "NativeImage.hpp"
#include "MemoryOChannel.hpp"
#include "HashSet.hpp"

#include <string>

namespace Kedvencek {

static std::string Base64 (const unsigned char* adat, size_t meret)
{
	static const char* abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
	std::string ki;
	ki.reserve (((meret + 2) / 3) * 4);
	size_t i = 0;
	while (i + 2 < meret) {
		unsigned int n = ((unsigned int) adat[i] << 16) | ((unsigned int) adat[i + 1] << 8) | adat[i + 2];
		ki += abc[(n >> 18) & 63];
		ki += abc[(n >> 12) & 63];
		ki += abc[(n >> 6) & 63];
		ki += abc[n & 63];
		i += 3;
	}
	if (i < meret) {
		unsigned int n = (unsigned int) adat[i] << 16;
		if (i + 1 < meret)
			n |= (unsigned int) adat[i + 1] << 8;
		ki += abc[(n >> 18) & 63];
		ki += abc[(n >> 12) & 63];
		ki += (i + 1 < meret) ? abc[(n >> 6) & 63] : '=';
		ki += '=';
	}
	return ki;
}

static const char* TipusKulcs (API_ElemTypeID id)
{
	switch (id) {
		case API_WallID:				return "fal";
		case API_ColumnID:				return "oszlop";
		case API_BeamID:				return "gerenda";
		case API_WindowID:				return "ablak";
		case API_DoorID:				return "ajto";
		case API_ObjectID:				return "targy";
		case API_LampID:				return "lampa";
		case API_SlabID:				return "fodem";
		case API_RoofID:				return "teto";
		case API_MeshID:				return "terep";
		case API_DimensionID:
		case API_RadialDimensionID:
		case API_LevelDimensionID:
		case API_AngleDimensionID:		return "kota";
		case API_TextID:
		case API_LabelID:				return "felirat";
		case API_ZoneID:				return "zona";
		case API_HatchID:				return "kitoltes";
		case API_LineID:
		case API_PolyLineID:
		case API_ArcID:
		case API_CircleID:
		case API_SplineID:				return "vonal";
		case API_CurtainWallID:			return "fuggonyfal";
		case API_ShellID:				return "hej";
		case API_SkylightID:			return "tetoablak";
		case API_MorphID:				return "morf";
		case API_StairID:				return "lepcso";
		case API_RailingID:				return "korlat";
		case API_OpeningID:				return "nyilas";
		default:						return "egyeb";
	}
}

std::vector<Kedvenc> Lista ()
{
	std::vector<Kedvenc> lista;

	API_ToolBoxInfo info = {};
	if (ACAPI_Toolbox_GetToolBoxInfo (&info, true) != NoError || info.data == nullptr)
		return lista;

	GS::HashSet<GS::UniString> marVolt;

	for (Int32 i = 0; i < info.nTools; ++i) {
		const API_ElemType tipus = (*info.data)[i].type;

		short darab = 0;
		GS::Array<API_FavoriteFolderHierarchy> mappak;
		GS::Array<GS::UniString> nevek;
		if (ACAPI_Favorite_GetNum (tipus, &darab, &mappak, &nevek) != NoError)
			continue;

		GS::UniString tipusNev;
		ACAPI_Element_GetElemTypeName (tipus, tipusNev);

		for (UIndex j = 0; j < nevek.GetSize (); ++j) {
			if (marVolt.Contains (nevek[j]))
				continue;
			marVolt.Add (nevek[j]);

			Kedvenc k;
			k.nev = nevek[j];
			k.tipus = tipusNev;
			k.kulcs = TipusKulcs (tipus.typeID);
			if (j < mappak.GetSize ()) {
				for (UIndex m = 0; m < mappak[j].GetSize (); ++m) {
					if (m > 0)
						k.mappa += " / ";
					k.mappa += mappak[j][m];
				}
			}
			lista.push_back (k);
		}
	}

	BMKillHandle (reinterpret_cast<GSHandle*> (&info.data));
	return lista;
}

GS::UniString Elonezet (const GS::UniString& nev, int nezet)
{
	API_ImageViewID nezetId = APIImage_Model2D;
	if (nezet == 1)
		nezetId = APIImage_Model3D;
	else if (nezet == 2)
		nezetId = APIImage_Section;

	NewDisplay::NativeImage kep (160, 120, 32, nullptr, false, 0, true, 1.0);
	if (ACAPI_Favorite_GetPreviewImage (nev, nezetId, &kep) != NoError)
		return GS::UniString ();

	GS::MemoryOChannel csatorna;
	if (!kep.Encode (csatorna, NewDisplay::NativeImage::PNG))
		return GS::UniString ();

	const unsigned char* adat = reinterpret_cast<const unsigned char*> (csatorna.GetDestination ());
	size_t meret = (size_t) csatorna.GetDataSize ();
	if (adat == nullptr || meret == 0)
		return GS::UniString ();

	std::string uri = "data:image/png;base64," + Base64 (adat, meret);
	return GS::UniString (uri.c_str ());
}

GS::UniString Alkalmaz (const GS::UniString& nev, const Profil::Ertekek& profilErtekek)
{
	API_Favorite kedvenc (nev);
	kedvenc.memo.New ();
	kedvenc.properties.New ();
	kedvenc.classifications.New ();
	kedvenc.elemCategoryValues.New ();
	kedvenc.subElements.New ();

	GSErrCode err = ACAPI_Favorite_Get (&kedvenc);
	if (err != NoError)
		return GS::UniString ("#kedvenc_olvasas|") + nev;

	API_Element maszk;
	ACAPI_ELEMENT_MASK_SETFULL (maszk);

	GS::Array<API_SubElement>& al = kedvenc.subElements.Get ();

	// Profilmódosítók (kísérleti): a kedvenc profiljain beállítva kerülnek az alapértékbe.
	GS::UniString profilHiba = Profil::Alkalmaz (kedvenc.element, kedvenc.memo.Get (), profilErtekek);

	err = ACAPI_CallUndoableCommand ("PHN Asszisztens: kedvenc alkalmazasa", [&] () -> GSErrCode {
		GSErrCode e;
		if (al.IsEmpty ())
			e = ACAPI_Element_ChangeDefaults (&kedvenc.element, kedvenc.memo.GetPtr (), &maszk);
		else
			e = ACAPI_Element_ChangeDefaultsExt (&kedvenc.element, kedvenc.memo.GetPtr (), &maszk, al.GetSize (), al.GetContent ());
		if (e != NoError)
			return e;

		for (const GS::Pair<API_Guid, API_Guid>& par : kedvenc.classifications.Get ())
			ACAPI_Element_AddClassificationItemDefault (kedvenc.element.header.type, par.second);
		for (const API_ElemCategoryValue& kat : kedvenc.elemCategoryValues.Get ())
			ACAPI_Category_SetCategoryValueDefault (kedvenc.element.header.type, kat.category, kat);
		if (!kedvenc.properties.Get ().IsEmpty ())
			ACAPI_Element_SetPropertiesOfDefaultElem (kedvenc.element.header.type, kedvenc.properties.Get ());
		return NoError;
	});

	ACAPI_DisposeElemMemoHdls (&kedvenc.memo.Get ());
	for (UIndex i = 0; i < al.GetSize (); ++i)
		ACAPI_DisposeElemMemoHdls (&al[i].memo);

	if (err != NoError)
		return GS::UniString ("#alapertek|") + GS::ValueToUniString ((Int32) err);

	API_ToolBoxItem eszkoz = {};
	eszkoz.type = kedvenc.element.header.type;
	ACAPI_Toolbox_SetToolBoxMode (&eszkoz);

	if (profilHiba.IsEmpty ())
		profilHiba = Profil::Ellenorzes (kedvenc.element.header.type, profilErtekek);
	return profilHiba;
}

}
