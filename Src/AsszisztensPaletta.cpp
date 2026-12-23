// PHN Asszisztens – a paletta megvalósítása.

#include "AsszisztensPaletta.hpp"
#include "ProjektKod.hpp"
#include "Tervlog.hpp"
#include "Munkaido.hpp"
#include "Kedvencek.hpp"
#include "Keret.hpp"

#include <cstdlib>

static const GS::Guid palettaGuid ("{6B1E3C2A-9D47-4F0B-8E2A-5C7D1F3A9B64}");

// Az összecsukott sáv mérete; ilyen alacsony ablaknál az oldal magától a sávot mutatja
static const short KisSzel = 210;
static const short KisMag = 34;

GS::Ref<AsszisztensPaletta> AsszisztensPaletta::peldany;

void AdatlapNyitasa ();		// AddOnMain.cpp
void MuleirasKiBe ();		// AddOnMain.cpp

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

static GS::UniString JSSzoveg (GS::Ref<JS::Base> param)
{
	GS::Ref<JS::Value> ertek = GS::DynamicCast<JS::Value> (param);
	if (ertek != nullptr && ertek->GetType () == JS::Value::STRING)
		return ertek->GetString ();
	return GS::UniString ();
}

static void NevEsJson (const GS::UniString& p, GS::UniString& nev, GS::UniString& json)
{
	UIndex jel = p.FindFirst ('\n');
	if (jel == MaxUIndex) {
		nev = p;
		json.Clear ();
	} else {
		nev = p.GetSubstring (0, jel);
		json = p.GetSubstring (jel + 1, p.GetLength () - jel - 1);
	}
}

// Kedvencek: [[név, típus, mappa], ...]
static GS::Ref<JS::Base> KedvencLista ()
{
	GS::Ref<JS::Array> tomb = new JS::Array ();
	for (const Kedvencek::Kedvenc& k : Kedvencek::Lista ()) {
		GS::Ref<JS::Array> sor = new JS::Array ();
		sor->AddItem (JSErtek (k.nev));
		sor->AddItem (JSErtek (k.tipus));
		sor->AddItem (JSErtek (k.mappa));
		sor->AddItem (JSErtek (k.kulcs));
		tomb->AddItem (sor);
	}
	return tomb;
}

// Munkaidő: [mér-e most, projekt, folyamatban mp, napló útvonal, [[projekt, ma mp, hét mp], ...]]
static GS::Ref<JS::Base> MunkaidoAdatok ()
{
	Munkaido::Allapot a = Munkaido::AllapotLekerese ();

	GS::Ref<JS::Array> lista = new JS::Array ();
	for (const Munkaido::ProjektOsszeg& o : a.osszegek) {
		GS::Ref<JS::Array> sor = new JS::Array ();
		sor->AddItem (JSErtek (o.projekt));
		sor->AddItem (new JS::Value (o.maMp));
		sor->AddItem (new JS::Value (o.hetMp));
		lista->AddItem (sor);
	}

	GS::Ref<JS::Array> tomb = new JS::Array ();
	tomb->AddItem (JSErtek (a.aktiv));
	tomb->AddItem (JSErtek (a.projekt));
	tomb->AddItem (new JS::Value (a.folyamatbanMp));
	tomb->AddItem (JSErtek (a.naploUtvonal));
	tomb->AddItem (lista);
	return tomb;
}

static GS::UniString U8 (const std::string& s)
{
	return GS::UniString (s.c_str (), CC_UTF8);
}

// Tervlog: [összekötve, párosítás, kód, név, üzenet, hiba, fut, utolsó szinkron (epoch),
//           feltöltetlen, fájl projektkódja, kódmező neve, javasolt kód, [[kód, név]], url, van mentett projekt]
static GS::Ref<JS::Base> TervlogAdatok ()
{
	Tervlog::Allapot t = Tervlog::AllapotLekerese ();

	GS::UniString utvonal;
	bool vanProjekt = false;
	API_ProjectInfo projekt;
	if (ACAPI_ProjectOperation_Project (&projekt) == NoError && !projekt.untitled) {
		vanProjekt = true;
		if (projekt.projectPath != nullptr)
			utvonal = *projekt.projectPath;
		else if (projekt.location != nullptr)
			utvonal = projekt.location->ToDisplayText ();
	}

	GS::Ref<JS::Array> lista = new JS::Array ();
	for (const Tervlog::Projekt& p : t.projektek) {
		GS::Ref<JS::Array> sor = new JS::Array ();
		sor->AddItem (JSErtek (U8 (p.kod)));
		sor->AddItem (JSErtek (U8 (p.nev)));
		lista->AddItem (sor);
	}

	GS::Ref<JS::Array> tomb = new JS::Array ();
	tomb->AddItem (JSErtek (t.osszekotve));
	tomb->AddItem (JSErtek (t.parositas));
	tomb->AddItem (JSErtek (U8 (t.kodMutat)));
	tomb->AddItem (JSErtek (U8 (t.nev)));
	tomb->AddItem (JSErtek (U8 (t.uzenet)));
	tomb->AddItem (JSErtek (t.hiba));
	tomb->AddItem (JSErtek (t.fut));
	tomb->AddItem (new JS::Value ((double) t.utolsoSzinkron));
	tomb->AddItem (new JS::Value ((double) t.feltoltetlen));
	tomb->AddItem (JSErtek (vanProjekt ? ProjektKod::Olvas () : GS::UniString ()));
	tomb->AddItem (JSErtek (ProjektKod::MezoNeve ()));
	tomb->AddItem (JSErtek (vanProjekt ? U8 (Tervlog::JavasoltKod (std::string (utvonal.ToCStr (CC_UTF8).Get ()))) : GS::UniString ()));
	tomb->AddItem (lista);
	tomb->AddItem (JSErtek (U8 (t.url)));
	tomb->AddItem (JSErtek (vanProjekt));
	return tomb;
}

// --- A paletta -------------------------------------------------------------------

AsszisztensPaletta::AsszisztensPaletta () :
	DG::Palette (ACAPI_GetOwnResModule (), ID_PALETTA, ACAPI_GetOwnResModule (), palettaGuid),
	bongeszo (GetReference (), BongeszoId)
{
	SetMinClientSize (KisSzel, KisMag);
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

bool AsszisztensPaletta::Osszecsuk (bool ossze)
{
	if (IsDocked ())
		return false;

	const Keret::Meretek elotte = Keret::Meres (GetWindow (), ACAPI_GetMainWindow ());
	if (ossze && GetClientHeight () > 3 * KisMag) {
		nyitottSzel = GetClientWidth ();
		nyitottMag = GetClientHeight ();
		if (elotte.jo && elotte.belsoMag > 0) {
			skala = (double) elotte.belsoMag / nyitottMag;
			if (skala < 0.5 || skala > 5.0)
				skala = 1.0;
			keretSzel = elotte.szel - elotte.belsoSzel;
			keretMag = elotte.mag - elotte.belsoMag;
		}
	}
	const short celSzel = ossze ? KisSzel : nyitottSzel;
	const short celMag = ossze ? KisMag : nyitottMag;
	osszecsukva = ossze;
	SetClientSize (celSzel, celMag);

	// A külső keret nem mindig követi a palettát: ilyenkor azt is méretezzük
	if (elotte.jo) {
		const int kSzel = (int) (celSzel * skala + 0.5) + keretSzel;
		const int kMag = (int) (celMag * skala + 0.5) + keretMag;
		const Keret::Meretek utana = Keret::Meres (GetWindow (), ACAPI_GetMainWindow ());
		if (utana.jo && (std::abs (utana.mag - kMag) > 3 || std::abs (utana.szel - kSzel) > 3))
			Keret::Atmeretez (GetWindow (), kSzel, kMag);
	}
	BongeszoIgazitasa ();
	return true;
}

// Ha a méretváltásról nem jött (vagy kétszer jött) esemény, a böngésző méretét a palettáéhoz igazítjuk.
void AsszisztensPaletta::BongeszoIgazitasa ()
{
	const short dSzel = GetClientWidth () - bongeszo.GetWidth ();
	const short dMag = GetClientHeight () - bongeszo.GetHeight ();
	if (dSzel != 0 || dMag != 0)
		bongeszo.Resize (dSzel, dMag);
}

// A méretváltás után kevéssel hívja az oldal. Üres, ha a keret összement; különben az ablakok leírása.
GS::UniString AsszisztensPaletta::OsszecsukasEllenorzese ()
{
	BongeszoIgazitasa ();
	const Keret::Meretek m = Keret::Meres (GetWindow (), ACAPI_GetMainWindow ());
	if (!osszecsukva || !m.jo || m.mag <= (int) (KisMag * skala) + keretMag + 40)
		return GS::UniString ();
	return GS::UniString (Keret::Leiras (GetWindow ()).c_str (), CC_UTF8);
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

	phn->AddItem (new JS::Function ("Munkaido", [] (GS::Ref<JS::Base>) {
		return MunkaidoAdatok ();
	}));

	phn->AddItem (new JS::Function ("NaploMegnyitasa", [] (GS::Ref<JS::Base>) {
		return JSErtek (Munkaido::NaploMegnyitasa ());
	}));

	phn->AddItem (new JS::Function ("Kedvencek", [] (GS::Ref<JS::Base>) {
		return KedvencLista ();
	}));

	// Paraméter: "nézet|név" (nézet: 0 alaprajz, 1 3D, 2 metszet)
	phn->AddItem (new JS::Function ("Elonezet", [] (GS::Ref<JS::Base> param) {
		GS::UniString p = JSSzoveg (param);
		int nezet = 0;
		GS::UniString nev = p;
		UIndex jel = p.FindFirst ('|');
		if (jel != MaxUIndex) {
			GS::UniString elso = p.GetSubstring (0, jel);
			nezet = (elso == "1") ? 1 : ((elso == "2") ? 2 : 0);
			nev = p.GetSubstring (jel + 1, p.GetLength () - jel - 1);
		}
		return JSErtek (Kedvencek::Elonezet (nev, nezet));
	}));

	// Paraméter: "név" vagy "név\n{profilmódosítók JSON}"
	phn->AddItem (new JS::Function ("KedvencAlkalmazasa", [] (GS::Ref<JS::Base> param) {
		GS::UniString nev, json;
		NevEsJson (JSSzoveg (param), nev, json);
		return JSErtek (Kedvencek::Alkalmaz (nev, Profil::ErtekekBeolvasasa (json)));
	}));

	// A kedvenc profiljának leírása (JSON); paraméter mint fent. Üres, ha nincs egyedi profil.
	phn->AddItem (new JS::Function ("ProfilLeiras", [] (GS::Ref<JS::Base> param) {
		GS::UniString nev, json;
		NevEsJson (JSSzoveg (param), nev, json);
		return JSErtek (Profil::Leiras (nev, Profil::ErtekekBeolvasasa (json)));
	}));

	// Paraméter: "1" = összecsukás, "0" = kinyitás
	phn->AddItem (new JS::Function ("Osszecsuk", [] (GS::Ref<JS::Base> param) {
		return JSErtek (Peldany ().Osszecsuk (JSSzoveg (param) == "1"));
	}));

	phn->AddItem (new JS::Function ("OsszecsukasEllenorzese", [] (GS::Ref<JS::Base>) {
		return JSErtek (Peldany ().OsszecsukasEllenorzese ());
	}));

	phn->AddItem (new JS::Function ("AdatlapMegnyitasa", [] (GS::Ref<JS::Base>) {
		AdatlapNyitasa ();
		return JSErtek (GS::UniString ());
	}));
	phn->AddItem (new JS::Function ("MuleirasMegnyitasa", [] (GS::Ref<JS::Base>) {
		MuleirasKiBe ();
		return JSErtek (true);
	}));

	phn->AddItem (new JS::Function ("Tervlog", [] (GS::Ref<JS::Base>) {
		return TervlogAdatok ();
	}));

	phn->AddItem (new JS::Function ("TervlogParositas", [] (GS::Ref<JS::Base>) {
		Tervlog::ParositasInditasa ();
		return JSErtek (true);
	}));

	phn->AddItem (new JS::Function ("TervlogMegszakitas", [] (GS::Ref<JS::Base>) {
		Tervlog::ParositasMegszakitasa ();
		return JSErtek (true);
	}));

	phn->AddItem (new JS::Function ("TervlogLevalasztas", [] (GS::Ref<JS::Base>) {
		Tervlog::Levalasztas ();
		return JSErtek (true);
	}));

	phn->AddItem (new JS::Function ("TervlogSzinkron", [] (GS::Ref<JS::Base>) {
		Tervlog::SzinkronKerese ();
		return JSErtek (true);
	}));

	// A Projektinfó „Projekt kód” mezőjének kitöltése; hibánál hibakódot ad vissza.
	phn->AddItem (new JS::Function ("ProjektKodBeirasa", [] (GS::Ref<JS::Base> param) {
		GS::UniString hiba = ProjektKod::Ir (JSSzoveg (param));
		if (hiba.IsEmpty ())
			Munkaido::KodFrissitese ();
		return JSErtek (hiba);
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
