// PHN Asszisztens – tervellenőrzés: a modell mértani adatai és a talált elemek megmutatása.
// Csak olvas és kijelöl, a modellt nem módosítja. A vizsgálat az oldalon fut (MuleirasTervell.js).

#ifndef TERV_HPP
#define TERV_HPP

#include "APIEnvir.h"
#include "ACAPinc.h"

namespace Terv {

// Zónák, falak, oszlopok, födémek, tetők, lépcsők, korlátok, nyílások, tárgyak, terep (JSON, méterben, a projekt nullpontjától)
GS::UniString	Geometria ();

// Paraméter: "szint|GUID,GUID,...". Alaprajzra vált, kijelöl, ráközelít. "" = siker, "#nincs" = nem található
GS::UniString	Mutat (const GS::UniString& param);

}

#endif
