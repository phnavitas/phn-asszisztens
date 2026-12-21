// PHN Asszisztens – a paletta megvalósítása.

#include "AsszisztensPaletta.hpp"

static const GS::Guid palettaGuid ("{6B1E3C2A-9D47-4F0B-8E2A-5C7D1F3A9B64}");

GS::Ref<AsszisztensPaletta> AsszisztensPaletta::peldany;

// --- Segédfüggvények ----------------------------------------------------------

static GS::UniString HtmlBetoltese ()
{
	GS::UniString html;
	GSHandle adat = RSLoadResource ('DATA', ACAPI_GetOwnResModule (), ID_PALETTA_HTML);
	if (adat != nullptr) {
		GSSize meret = BMhGetSize (adat);
		html.Append (*adat, meret);
		BMhKill (&adat);
	}
	return html;
}

static GS::Ref<JS::Base> JSErtek (const GS::UniString& szoveg)
{
	return new JS::Value (szoveg);
}

static GS::Ref<JS::Base> JSErtek (bool logikai)
{
	return new JS::Value (logikai);
}

// Az oldal ezt hívja: Archicad-verzió és a megnyitott projekt adatai.
static GS::Ref<JS::Base> ProjektAdatok ()
{
	GS::Ref<JS::Array> tomb = new JS::Array ();

	API_ServerApplicationInfo app;
	ACAPI_GetReleaseNumber (&app);
	GS::UniString verzio = GS::UniString::Printf ("%d.%d (build %d)", (int) app.mainVersion, (int) app.releaseVersion, (int) app.buildNum);

	GS::UniString nev;
	GS::UniString utvonal;
	bool mentetlen = true;
	bool csapatmunka = false;

	API_ProjectInfo projekt;
	if (ACAPI_ProjectOperation_Project (&projekt) == NoError) {
		mentetlen = projekt.untitled;
		csapatmunka = projekt.teamwork;
		if (projekt.projectName != nullptr)
			nev = *projekt.projectName;
		if (projekt.projectPath != nullptr)
			utvonal = *projekt.projectPath;
		else if (projekt.location != nullptr)
			utvonal = projekt.location->ToDisplayText ();
	}

	tomb->AddItem (JSErtek (verzio));
	tomb->AddItem (JSErtek (GS::UniString (ADDON_VERSION)));
	tomb->AddItem (JSErtek (nev));
	tomb->AddItem (JSErtek (utvonal));
	tomb->AddItem (JSErtek (mentetlen));
	tomb->AddItem (JSErtek (csapatmunka));
	return tomb;
}

// --- Projekt-események ---------------------------------------------------------

static GSErrCode __ACENV_CALL ProjektEsemeny (API_NotifyEventID esemeny, Int32 /*param*/)
{
	switch (esemeny) {
		case APINotify_Quit:
			AsszisztensPaletta::PeldanyMegszuntetese ();
			break;
		case APINotify_New:
		case APINotify_Open:
		case APINotify_Close:
			if (AsszisztensPaletta::VanPeldany ())
				AsszisztensPaletta::Peldany ().OldalFrissitese ();
			break;
		default:
			break;
	}
	return NoError;
}

// --- A paletta -------------------------------------------------------------------

AsszisztensPaletta::AsszisztensPaletta () :
	DG::Palette (ACAPI_GetOwnResModule (), ID_PALETTA, ACAPI_GetOwnResModule (), palettaGuid),
	bongeszo (GetReference (), BongeszoId)
{
	ACAPI_ProjectOperation_CatchProjectEvent (APINotify_New | APINotify_Open | APINotify_Close | APINotify_Quit, ProjektEsemeny);
	Attach (*this);
	BeginEventProcessing ();
	BongeszoInditasa ();
}

AsszisztensPaletta::~AsszisztensPaletta ()
{
	EndEventProcessing ();
}

bool AsszisztensPaletta::VanPeldany ()
{
	return peldany != nullptr;
}

void AsszisztensPaletta::PeldanyLetrehozasa ()
{
	if (!VanPeldany ()) {
		peldany = new AsszisztensPaletta ();
		ACAPI_KeepInMemory (true);
	}
}

AsszisztensPaletta& AsszisztensPaletta::Peldany ()
{
	return *peldany;
}

void AsszisztensPaletta::PeldanyMegszuntetese ()
{
	peldany = nullptr;
}

void AsszisztensPaletta::Mutat ()
{
	DG::Palette::Show ();
	MenuPipa (true);
}

void AsszisztensPaletta::Elrejt ()
{
	DG::Palette::Hide ();
	MenuPipa (false);
}

void AsszisztensPaletta::OldalFrissitese ()
{
	bongeszo.ExecuteJS ("if (window.Frissites) { Frissites (); }");
}

void AsszisztensPaletta::BongeszoInditasa ()
{
	bongeszo.LoadHTML (HtmlBetoltese ());
	JSObjektumRegisztralasa ();
}

void AsszisztensPaletta::JSObjektumRegisztralasa ()
{
	JS::Object* phn = new JS::Object ("PHN");

	phn->AddItem (new JS::Function ("ProjektAdatok", [] (GS::Ref<JS::Base>) {
		return ProjektAdatok ();
	}));

	bongeszo.RegisterAsynchJSObject (phn);
}

void AsszisztensPaletta::MenuPipa (bool bekapcsolva)
{
	API_MenuItemRef	itemRef = {};
	GSFlags			itemFlags = {};

	itemRef.menuResID = ID_PALETTA_MENU;
	itemRef.itemIndex = PalettaMenuIndex;

	ACAPI_MenuItem_GetMenuItemFlags (&itemRef, &itemFlags);
	if (bekapcsolva)
		itemFlags |= API_MenuItemChecked;
	else
		itemFlags &= ~API_MenuItemChecked;
	ACAPI_MenuItem_SetMenuItemFlags (&itemRef, &itemFlags);
}

void AsszisztensPaletta::PanelResized (const DG::PanelResizeEvent& ev)
{
	BeginMoveResizeItems ();
	bongeszo.Resize (ev.GetHorizontalChange (), ev.GetVerticalChange ());
	EndMoveResizeItems ();
}

void AsszisztensPaletta::PanelCloseRequested (const DG::PanelCloseRequestEvent&, bool* accepted)
{
	Elrejt ();
	*accepted = true;
}

GSErrCode __ACENV_CALL AsszisztensPaletta::PalettaVezerlo (Int32, API_PaletteMessageID messageID, GS::IntPtr param)
{
	switch (messageID) {
		case APIPalMsg_OpenPalette:
			PeldanyLetrehozasa ();
			Peldany ().Mutat ();
			break;

		case APIPalMsg_ClosePalette:
			if (VanPeldany ())
				Peldany ().Elrejt ();
			break;

		case APIPalMsg_HidePalette_Begin:
			if (VanPeldany () && Peldany ().IsVisible ())
				Peldany ().Elrejt ();
			break;

		case APIPalMsg_HidePalette_End:
			if (VanPeldany () && !Peldany ().IsVisible ())
				Peldany ().Mutat ();
			break;

		case APIPalMsg_DisableItems_Begin:
			if (VanPeldany () && Peldany ().IsVisible ())
				Peldany ().DisableItems ();
			break;

		case APIPalMsg_DisableItems_End:
			if (VanPeldany () && Peldany ().IsVisible ())
				Peldany ().EnableItems ();
			break;

		case APIPalMsg_IsPaletteVisible:
			*(reinterpret_cast<bool*> (param)) = VanPeldany () && Peldany ().IsVisible ();
			break;

		default:
			break;
	}
	return NoError;
}

GSErrCode AsszisztensPaletta::PalettaRegisztralasa ()
{
	return ACAPI_RegisterModelessWindow (
		GS::CalculateHashValue (palettaGuid),
		PalettaVezerlo,
		API_PalEnabled_FloorPlan + API_PalEnabled_Section + API_PalEnabled_Elevation +
		API_PalEnabled_InteriorElevation + API_PalEnabled_3D + API_PalEnabled_Detail +
		API_PalEnabled_Worksheet + API_PalEnabled_Layout + API_PalEnabled_DocumentFrom3D,
		GSGuid2APIGuid (palettaGuid));
}
