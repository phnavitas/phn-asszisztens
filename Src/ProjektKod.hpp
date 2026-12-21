// PHN Asszisztens – a Projektinfó „Projekt kód” mezőjének olvasása és írása.

#ifndef PROJEKTKOD_HPP
#define PROJEKTKOD_HPP

#include "APIEnvir.h"
#include "ACAPinc.h"

namespace ProjektKod {

// A mező értéke (üres, ha nincs kitöltve vagy nincs ilyen mező).
GS::UniString	Olvas ();

// A mező neve, ahogy az Archicad mutatja (pl. „Projekt kód”); üres, ha nem található.
GS::UniString	MezoNeve ();

// Beírja a kódot; hibánál magyar szöveget ad vissza, sikernél üreset.
GS::UniString	Ir (const GS::UniString& kod);

}

#endif
