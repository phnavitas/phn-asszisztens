// PHN Asszisztens – tervellenőrzés: a modell mértani adatai és a talált elemek megmutatása.
// Csak olvas és kijelöl, a modellt nem módosítja. A vizsgálat az oldalon fut (MuleirasTervell.js).

#ifndef TERV_HPP
#define TERV_HPP

#include "APIEnvir.h"
#include "ACAPinc.h"

namespace Terv {

// Zónák, falak, oszlopok, födémek, tetők, lépcsők, korlátok, nyílások, tárgyak, terep (JSON, méterben, a projekt nullpontjától)
// Adagokban: param = „lista|honnan” vagy „testek|0|GUID,GUID”; válasz: elemek, kov (-1 = vége), ossz
GS::UniString	GeometriaResz (const GS::UniString& param);

// Paraméter: "szint|GUID,GUID,...". Alaprajzra vált, kijelöl, ráközelít. "" = siker, "#nincs" = nem található
GS::UniString	Mutat (const GS::UniString& param);

}

#endif
