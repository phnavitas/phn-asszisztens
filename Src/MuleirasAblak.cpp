// PHN Asszisztens – a műleírás-szerkesztő ablaka.

#include "MuleirasAblak.hpp"
#include "Muleiras.hpp"
#include "Rajz.hpp"
#include "TerepRajz.hpp"
#include "Tervlap.hpp"
#include "Csarnok.hpp"
#include "Kepek.hpp"
#include "Terv.hpp"
#include "Tervlog.hpp"
#include "ProjektKod.hpp"

static const GS::Guid ablakGuid ("{3E8D5B71-24C6-4A9E-B0F3-7D1C92E4A6B8}");

GS::Ref<MuleirasAblak> MuleirasAblak::peldany;
static GS::UniString kertNezet;			// a nyitóoldalról kért nézet, amíg az oldal át nem veszi

static GS::Ref<JS::Base> JSErtek (const GS::UniString& szoveg)
{
	return new JS::Value (szoveg);
}

static GS::UniString JSSzoveg (GS::Ref<JS::Base> param)
{
	GS::Ref<JS::Value> ertek = GS::DynamicCast<JS::Value> (param);
	if (ertek != nullptr && ertek->GetType () == JS::Value::STRING)
		return ertek->GetString ();
	// a számként átadott érték (például a projekt sorszáma) se vesszen el
	if (ertek != nullptr && ertek->GetType () == JS::Value::INTEGER)
		return GS::ValueToUniString (ertek->GetInteger ());
	if (ertek != nullptr && ertek->GetType () == JS::Value::DOUBLE)
		return GS::ValueToUniString ((Int32) ertek->GetDouble ());
	return GS::UniString ();
}

MuleirasAblak::MuleirasAblak () :
	DG::Palette (ACAPI_GetOwnResModule (), ID_MULEIRAS, ACAPI_GetOwnResModule (), ablakGuid),
	bongeszo (GetReference (), BongeszoId)
{
	Attach (*this);
	BeginEventProcessing ();
	BongeszoInditasa ();
}

MuleirasAblak::~MuleirasAblak ()
{
	EndEventProcessing ();
}

bool MuleirasAblak::VanPeldany ()
{
	return peldany != nullptr;
}

void MuleirasAblak::PeldanyLetrehozasa ()
{
	if (!VanPeldany ()) {
		peldany = new MuleirasAblak ();
		ACAPI_KeepInMemory (true);
	}
}

MuleirasAblak& MuleirasAblak::Peldany ()
{
	return *peldany;
}

void MuleirasAblak::PeldanyMegszuntetese ()
{
	peldany = nullptr;
}

void MuleirasAblak::Mutat ()
{
	DG::Palette::Show ();
	MenuPipa (true);
}

void MuleirasAblak::Elrejt ()
{
	DG::Palette::Hide ();
	MenuPipa (false);
}

void MuleirasAblak::ProjektValtozott ()
{
	bongeszo.ExecuteJS ("if (window.ProjektValtozott) { ProjektValtozott (); }");
}

void MuleirasAblak::NezetreUgras (const GS::UniString& nezet)
{
	kertNezet = nezet;
	bongeszo.ExecuteJS ("if (window.NezetNyit) { NezetNyit (); }");
}

void MuleirasAblak::BongeszoInditasa ()
{
	JSObjektumRegisztralasa ();
	GS::UniString cim = Muleiras::OldalCime ();
	if (cim.IsEmpty ())
		bongeszo.LoadHTML ("<p>A szerkeszto fajljai nem irhatok ki (%APPDATA%/PHN Asszisztens).</p>");
	else
		bongeszo.LoadURL (cim);
}

void MuleirasAblak::JSObjektumRegisztralasa ()
{
	JS::Object* mle = new JS::Object ("MLE");

	mle->AddItem (new JS::Function ("Betoltes", [] (GS::Ref<JS::Base>) { return JSErtek (Muleiras::Betoltes ()); }));
	mle->AddItem (new JS::Function ("Mentes", [] (GS::Ref<JS::Base> p) { return JSErtek (Muleiras::Mentes (JSSzoveg (p))); }));
	mle->AddItem (new JS::Function ("Adatok", [] (GS::Ref<JS::Base>) { return JSErtek (Muleiras::Adatok ()); }));
	mle->AddItem (new JS::Function ("GeometriaResz", [] (GS::Ref<JS::Base> p) { return JSErtek (Terv::GeometriaResz (JSSzoveg (p))); }));
	mle->AddItem (new JS::Function ("Rajzlapok", [] (GS::Ref<JS::Base> p) { return JSErtek (Rajz::Lapok (JSSzoveg (p))); }));
	mle->AddItem (new JS::Function ("Mutat", [] (GS::Ref<JS::Base> p) { return JSErtek (Terv::Mutat (JSSzoveg (p))); }));
	mle->AddItem (new JS::Function ("TerepRajz", [] (GS::Ref<JS::Base> p) { return JSErtek (TerepRajz::Rajzol (JSSzoveg (p))); }));
	mle->AddItem (new JS::Function ("TervlapMesterek", [] (GS::Ref<JS::Base> p) { return JSErtek (Tervlap::Mesterek (JSSzoveg (p))); }));
	mle->AddItem (new JS::Function ("TervlapTesz", [] (GS::Ref<JS::Base> p) { return JSErtek (Tervlap::Tesz (JSSzoveg (p))); }));
	// "": a mentett kulcs; "torles": törlés; más: mentés ("ok" vagy "hiba")
	mle->AddItem (new JS::Function ("ElbaKulcs", [] (GS::Ref<JS::Base> p) {
		const GS::UniString be = JSSzoveg (p);
		if (be.IsEmpty ())
			return JSErtek (GS::UniString (Tervlog::ElbaKulcs ().c_str (), CC_UTF8));
		const std::string k = be == GS::UniString ("torles") ? std::string () : std::string (be.ToCStr (CC_UTF8).Get ());
		return JSErtek (GS::UniString (Tervlog::ElbaKulcsMentese (k) ? "ok" : "hiba"));
	}));
	mle->AddItem (new JS::Function ("ElbaAr", [] (GS::Ref<JS::Base> p) { return JSErtek (GS::UniString (Tervlog::ElbaAr (std::string (JSSzoveg (p).ToCStr (CC_UTF8).Get ())).c_str (), CC_UTF8)); }));
	mle->AddItem (new JS::Function ("Foliak", [] (GS::Ref<JS::Base>) { return JSErtek (TerepRajz::Foliak ()); }));
	mle->AddItem (new JS::Function ("Tomegek", [] (GS::Ref<JS::Base> p) { return JSErtek (TerepRajz::Tomegek (JSSzoveg (p))); }));
	mle->AddItem (new JS::Function ("KozmuTargyak", [] (GS::Ref<JS::Base> p) { return JSErtek (TerepRajz::KozmuTargyak (JSSzoveg (p))); }));
	mle->AddItem (new JS::Function ("CsarnokKeszlet", [] (GS::Ref<JS::Base>) { return JSErtek (Csarnok::Keszlet ()); }));
	mle->AddItem (new JS::Function ("CsarnokAllapot", [] (GS::Ref<JS::Base> p) { return JSErtek (Csarnok::Allapot (JSSzoveg (p))); }));
	mle->AddItem (new JS::Function ("CsarnokPont", [] (GS::Ref<JS::Base> p) { return JSErtek (Csarnok::Pont (JSSzoveg (p))); }));
	mle->AddItem (new JS::Function ("CsarnokEpit", [] (GS::Ref<JS::Base> p) { return JSErtek (Csarnok::Epit (JSSzoveg (p))); }));
	mle->AddItem (new JS::Function ("KertNezet", [] (GS::Ref<JS::Base>) { const GS::UniString n = kertNezet; kertNezet.Clear (); return JSErtek (n); }));
	mle->AddItem (new JS::Function ("Megnyit", [] (GS::Ref<JS::Base> p) { return JSErtek (Muleiras::Megnyit (JSSzoveg (p))); }));
	mle->AddItem (new JS::Function ("InfoMentes", [] (GS::Ref<JS::Base> p) { return JSErtek (Muleiras::InfoMentes (JSSzoveg (p))); }));
	mle->AddItem (new JS::Function ("AblakKep", [] (GS::Ref<JS::Base>) { return JSErtek (Muleiras::AblakKep ()); }));
	mle->AddItem (new JS::Function ("FajlMentes", [] (GS::Ref<JS::Base> p) { return JSErtek (Muleiras::FajlMentes (JSSzoveg (p))); }));
	mle->AddItem (new JS::Function ("DxfBe", [] (GS::Ref<JS::Base> p) { return JSErtek (Muleiras::DxfBe (JSSzoveg (p))); }));
	mle->AddItem (new JS::Function ("HrszKeres", [] (GS::Ref<JS::Base> p) { return JSErtek (Muleiras::HrszKeres (JSSzoveg (p))); }));
	mle->AddItem (new JS::Function ("Foto", [] (GS::Ref<JS::Base> p) { return JSErtek (Kepek::Foto (JSSzoveg (p))); }));
	mle->AddItem (new JS::Function ("Orto", [] (GS::Ref<JS::Base> p) { return JSErtek (Kepek::Orto (JSSzoveg (p))); }));
	mle->AddItem (new JS::Function ("Csempe", [] (GS::Ref<JS::Base> p) { return JSErtek (Kepek::Csempe (JSSzoveg (p))); }));
	mle->AddItem (new JS::Function ("Betu", [] (GS::Ref<JS::Base> p) { return JSErtek (Muleiras::Betu (JSSzoveg (p))); }));
	mle->AddItem (new JS::Function ("Sablonok", [] (GS::Ref<JS::Base>) { return JSErtek (Muleiras::Sablonok ()); }));
	mle->AddItem (new JS::Function ("SablonMentes", [] (GS::Ref<JS::Base> p) { return JSErtek (Muleiras::SablonMentes (JSSzoveg (p))); }));

	mle->AddItem (new JS::Function ("Tervezok", [] (GS::Ref<JS::Base>) { return JSErtek (GS::UniString (Tervlog::Tervezok ().c_str (), CC_UTF8)); }));
	mle->AddItem (new JS::Function ("TervezokFrissitese", [] (GS::Ref<JS::Base>) { Tervlog::TervezokKerese (std::string (ProjektKod::Olvas ().ToCStr (CC_UTF8).Get ())); return JSErtek (GS::UniString ()); }));

	bongeszo.RegisterAsynchJSObject (mle);
}

void MuleirasAblak::MenuPipa (bool bekapcsolva)
{
	API_MenuItemRef	itemRef = {};
	GSFlags			itemFlags = {};

	itemRef.menuResID = ID_PALETTA_MENU;
	itemRef.itemIndex = MuleirasMenuIndex;

	ACAPI_MenuItem_GetMenuItemFlags (&itemRef, &itemFlags);
	if (bekapcsolva)
		itemFlags |= API_MenuItemChecked;
	else
		itemFlags &= ~API_MenuItemChecked;
	ACAPI_MenuItem_SetMenuItemFlags (&itemRef, &itemFlags);
}

void MuleirasAblak::PanelResized (const DG::PanelResizeEvent& ev)
{
	BeginMoveResizeItems ();
	bongeszo.Resize (ev.GetHorizontalChange (), ev.GetVerticalChange ());
	EndMoveResizeItems ();
}

void MuleirasAblak::PanelCloseRequested (const DG::PanelCloseRequestEvent&, bool* accepted)
{
	Elrejt ();
	*accepted = true;
}

GSErrCode __ACENV_CALL MuleirasAblak::AblakVezerlo (Int32, API_PaletteMessageID messageID, GS::IntPtr param)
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

GSErrCode MuleirasAblak::AblakRegisztralasa ()
{
	return ACAPI_RegisterModelessWindow (
		GS::CalculateHashValue (ablakGuid),
		AblakVezerlo,
		API_PalEnabled_FloorPlan + API_PalEnabled_Section + API_PalEnabled_Elevation +
		API_PalEnabled_InteriorElevation + API_PalEnabled_3D + API_PalEnabled_Detail +
		API_PalEnabled_Worksheet + API_PalEnabled_Layout + API_PalEnabled_DocumentFrom3D,
		GSGuid2APIGuid (ablakGuid));
}
