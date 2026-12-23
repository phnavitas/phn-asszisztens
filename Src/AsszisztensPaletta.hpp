// PHN Asszisztens – dokkolható paletta, benne beépített böngészővel.
// Alapja a Graphisoft AC27 DevKit „Browser_Control” példája.

#ifndef ASSZISZTENSPALETTA_HPP
#define ASSZISZTENSPALETTA_HPP

#include "APIEnvir.h"
#include "ACAPinc.h"
#include "DGModule.hpp"
#include "DGBrowser.hpp"
#include "ResourceIds.hpp"

#define PalettaMenuIndex 1

class AsszisztensPaletta final : public DG::Palette,
								 public DG::PanelObserver
{
protected:
	enum {
		BongeszoId = 1
	};

	DG::Browser		bongeszo;
	short			nyitottSzel = 360;		// méret az összecsukás előtt
	short			nyitottMag = 520;
	double			skala = 1.0;			// képpont / palettaegység
	int				keretSzel = 0;			// a külső keret többlete a palettához képest (képpont)
	int				keretMag = 0;
	bool			osszecsukva = false;

	void BongeszoInditasa ();
	void JSObjektumRegisztralasa ();
	void MenuPipa (bool bekapcsolva);
	void BongeszoIgazitasa ();

	virtual void PanelResized (const DG::PanelResizeEvent& ev) override;
	virtual void PanelCloseRequested (const DG::PanelCloseRequestEvent& ev, bool* accepted) override;

	static GSErrCode __ACENV_CALL PalettaVezerlo (Int32 paletteId, API_PaletteMessageID messageID, GS::IntPtr param);

	static GS::Ref<AsszisztensPaletta> peldany;

	AsszisztensPaletta ();

public:
	virtual ~AsszisztensPaletta ();

	static bool					VanPeldany ();
	static void					PeldanyLetrehozasa ();
	static AsszisztensPaletta&	Peldany ();
	static void					PeldanyMegszuntetese ();

	void Mutat ();
	void Elrejt ();

	// Összecsukás egysoros sávvá, illetve vissza az előző méretre. Dokkolt palettánál hamis (nem méretezhető).
	bool Osszecsuk (bool ossze);
	GS::UniString OsszecsukasEllenorzese ();

	// A HTML-oldal frissítése (projektnyitás, -zárás után).
	void OldalFrissitese ();

	static GSErrCode PalettaRegisztralasa ();
};

#endif
