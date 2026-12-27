// PHN Asszisztens – a bővítmény belépési pontjai.

#include "APIEnvir.h"
#include "ACAPinc.h"
#include "ResourceIds.hpp"
#include "AsszisztensPaletta.hpp"
#include "Munkaido.hpp"
#include "Tervlog.hpp"
#include "Muleiras.hpp"
#include "MuleirasAblak.hpp"
#include "Csarnok.hpp"

static void PalettaKiBe ()
{
	if (AsszisztensPaletta::VanPeldany () && AsszisztensPaletta::Peldany ().IsVisible ()) {
		AsszisztensPaletta::Peldany ().Elrejt ();
	} else {
		AsszisztensPaletta::PeldanyLetrehozasa ();
		AsszisztensPaletta::Peldany ().Mutat ();
	}
}

// Az ablak megnyitása a kért nézeten; ha az oldal még töltődik, a betöltés végén ugrik oda
void NezetNyitasa (const GS::UniString& nezet)
{
	MuleirasAblak::PeldanyLetrehozasa ();
	MuleirasAblak::Peldany ().Mutat ();
	MuleirasAblak::Peldany ().NezetreUgras (nezet);
}

void MuleirasKiBe ()
{
	if (MuleirasAblak::VanPeldany () && MuleirasAblak::Peldany ().IsVisible ()) {
		MuleirasAblak::Peldany ().Elrejt ();
	} else {
		MuleirasAblak::PeldanyLetrehozasa ();
		MuleirasAblak::Peldany ().Mutat ();
	}
}

static GSErrCode __ACENV_CALL ProjektEsemeny (API_NotifyEventID esemeny, Int32 /*param*/)
{
	switch (esemeny) {
		case APINotify_Quit:
			Munkaido::Leallit ();
			Tervlog::Leallit ();
			AsszisztensPaletta::PeldanyMegszuntetese ();
			MuleirasAblak::PeldanyMegszuntetese ();
			break;
		case APINotify_New:
		case APINotify_NewAndReset:
		case APINotify_Open:
		case APINotify_Save:
		case APINotify_Close:
			Munkaido::ProjektFrissitese ();
			if (AsszisztensPaletta::VanPeldany ())
				AsszisztensPaletta::Peldany ().OldalFrissitese ();
			if (esemeny != APINotify_Save) {
				Muleiras::ProjektValtas ();
				if (MuleirasAblak::VanPeldany ())
					MuleirasAblak::Peldany ().ProjektValtozott ();
			}
			break;
		default:
			break;
	}
	return NoError;
}

static GSErrCode __ACENV_CALL MenuKezelo (const API_MenuParams* menuParams)
{
	if (menuParams->menuItemRef.menuResID == ID_PALETTA_MENU &&
		menuParams->menuItemRef.itemIndex == PalettaMenuIndex)
	{
		PalettaKiBe ();
	} else if (menuParams->menuItemRef.menuResID == ID_PALETTA_MENU &&
			   menuParams->menuItemRef.itemIndex == MuleirasMenuIndex)
	{
		MuleirasKiBe ();
	}
	return NoError;
}

API_AddonType CheckEnvironment (API_EnvirParams* envir)
{
	RSGetIndString (&envir->addOnInfo.name, ID_ADDON_INFO, 1, ACAPI_GetOwnResModule ());
	RSGetIndString (&envir->addOnInfo.description, ID_ADDON_INFO, 2, ACAPI_GetOwnResModule ());
	return APIAddon_Preload;
}

GSErrCode RegisterInterface (void)
{
	Csarnok::PontSzolgaltatas ();
	return ACAPI_MenuItem_RegisterMenu (ID_PALETTA_MENU, 0, MenuCode_Palettes, MenuFlag_Default);
}

GSErrCode Initialize (void)
{
	GSErrCode err = ACAPI_MenuItem_InstallMenuHandler (ID_PALETTA_MENU, MenuKezelo);
	if (err != NoError)
		return err;

	err = AsszisztensPaletta::PalettaRegisztralasa ();
	if (err != NoError)
		return err;

	err = MuleirasAblak::AblakRegisztralasa ();
	if (err != NoError)
		return err;

	Csarnok::PontTelepites ();
	ACAPI_ProjectOperation_CatchProjectEvent (APINotify_New | APINotify_NewAndReset | APINotify_Open | APINotify_Save | APINotify_Close | APINotify_Quit, ProjektEsemeny);
	Tervlog::Indit ();
	Munkaido::Indit ();
	return NoError;
}

GSErrCode FreeData (void)
{
	Munkaido::Leallit ();
	Tervlog::Leallit ();
	return NoError;
}
