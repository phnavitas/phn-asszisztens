// PHN Asszisztens – kedvencek-ablak: lista mappákkal, előnézet, eszköz-alapértékbe töltés.

#ifndef KEDVENCEK_HPP
#define KEDVENCEK_HPP

#include "APIEnvir.h"
#include "ACAPinc.h"

#include <vector>

#include "Profil.hpp"

namespace Kedvencek {

struct Kedvenc {
	GS::UniString	nev;
	GS::UniString	tipus;		// az eszköz helyi neve (pl. Fal, Födém)
	GS::UniString	mappa;		// mappaútvonal " / " elválasztással
	GS::UniString	kulcs;		// ikonkulcs: fal, fodem, teto, oszlop, gerenda, ablak, ajto, targy, ...
};

std::vector<Kedvenc>	Lista ();

// PNG előnézet data URI-ként; nezet: 0 = alaprajz, 1 = 3D, 2 = metszet. Üres, ha nincs.
GS::UniString			Elonezet (const GS::UniString& nev, int nezet);

// A kedvenc beállításait az eszköz alapértékébe tölti, és az eszközt aktiválja.
GS::UniString	Alkalmaz (const GS::UniString& nev, const Profil::Ertekek& profilErtekek = Profil::Ertekek ());	// üres = siker, különben hibaüzenet

}

#endif
