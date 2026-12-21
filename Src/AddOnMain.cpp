// PHN Asszisztens – a bővítmény belépési pontjai.

#include "APIEnvir.h"
#include "ACAPinc.h"
#include "ResourceIds.hpp"
#include "AsszisztensPaletta.hpp"

static void PalettaKiBe ()
{
	if (AsszisztensPaletta::VanPeldany () && AsszisztensPaletta::Peldany ().IsVisible ()) {
		AsszisztensPaletta::Peldany ().Elrejt ();
	} else {
		AsszisztensPaletta::PeldanyLetrehozasa ();
		AsszisztensPaletta::Peldany ().Mutat ();
	}
}

static GSErrCode __ACENV_CALL MenuKezelo (const API_MenuParams* menuParams)
{
	if (menuParams->menuItemRef.menuResID == ID_PALETTA_MENU &&
		menuParams->menuItemRef.itemIndex == PalettaMenuIndex)
	{
		PalettaKiBe ();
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
	return ACAPI_MenuItem_RegisterMenu (ID_PALETTA_MENU, 0, MenuCode_Palettes, MenuFlag_Default);
}

GSErrCode Initialize (void)
{
	GSErrCode err = ACAPI_MenuItem_InstallMenuHandler (ID_PALETTA_MENU, MenuKezelo);
	if (err != NoError)
		return err;

	return AsszisztensPaletta::PalettaRegisztralasa ();
}

GSErrCode FreeData (void)
{
	return NoError;
}
