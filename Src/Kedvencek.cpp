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

GS::UniString Alkalmaz (const GS::UniString& nev)
{
	API_Favorite kedvenc (nev);
	kedvenc.memo = API_ElementMemo ();
	kedvenc.subElements = GS::Array<API_SubElement> ();

	GSErrCode err = ACAPI_Favorite_Get (&kedvenc);
	if (err != NoError)
		return GS::UniString ("A kedvenc nem olvasható be: ") + nev;

	API_ElementMemo memo = kedvenc.memo.Get ();
	GS::Array<API_SubElement> al = kedvenc.subElements.Get ();

	if (al.IsEmpty ())
		err = ACAPI_Element_ChangeDefaults (&kedvenc.element, &memo, nullptr);
	else
		err = ACAPI_Element_ChangeDefaultsExt (&kedvenc.element, &memo, nullptr, al.GetSize (), al.GetContent ());

	ACAPI_DisposeElemMemoHdls (&memo);
	for (UIndex i = 0; i < al.GetSize (); ++i)
		ACAPI_DisposeElemMemoHdls (&al[i].memo);

	if (err != NoError)
		return GS::UniString::Printf ("Az alapérték nem állítható be (hibakód: %d).", (int) err);

	API_ToolBoxItem eszkoz = {};
	eszkoz.type = kedvenc.element.header.type;
	ACAPI_Toolbox_SetToolBoxMode (&eszkoz);

	return GS::UniString ();
}

}
