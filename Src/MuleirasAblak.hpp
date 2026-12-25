// PHN Asszisztens – a műleírás-szerkesztő külön, átméretezhető ablaka.
// Alapja a Graphisoft AC27 DevKit „Browser_Control” példája.

#ifndef MULEIRASABLAK_HPP
#define MULEIRASABLAK_HPP

#include "APIEnvir.h"
#include "ACAPinc.h"
#include "DGModule.hpp"
#include "DGBrowser.hpp"
#include "ResourceIds.hpp"

#define MuleirasMenuIndex 2

class MuleirasAblak final : public DG::Palette,
								 public DG::PanelObserver
{
protected:
	enum {
		BongeszoId = 1
	};

	DG::Browser		bongeszo;

	void BongeszoInditasa ();
	void JSObjektumRegisztralasa ();
	void MenuPipa (bool bekapcsolva);

	virtual void PanelResized (const DG::PanelResizeEvent& ev) override;
	virtual void PanelCloseRequested (const DG::PanelCloseRequestEvent& ev, bool* accepted) override;

	static GSErrCode __ACENV_CALL AblakVezerlo (Int32 paletteId, API_PaletteMessageID messageID, GS::IntPtr param);

	static GS::Ref<MuleirasAblak> peldany;

	MuleirasAblak ();

public:
	virtual ~MuleirasAblak ();

	static bool					VanPeldany ();
	static void					PeldanyLetrehozasa ();
	static MuleirasAblak&	Peldany ();
	static void					PeldanyMegszuntetese ();

	void Mutat ();
	void Elrejt ();

	// Projektnyitás, -zárás után: az oldal az új projekt műleírását tölti be.
	void ProjektValtozott ();

	// A projekt adatlapja (új ablaknál ez a kezdőlap)
	void NezetreUgras (const GS::UniString& nezet);

	static GSErrCode AblakRegisztralasa ();
};

#endif
