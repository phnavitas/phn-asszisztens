// A tervlapok tartalma a kamarai szabályzat szerinti ellenőrzéshez: szövegek, rajzok, és a rajzok mögötti nézetek.
// Csak olvas. A vizsgálat az oldalon fut (MuleirasRajz.js).
#ifndef PHN_RAJZ_HPP
#define PHN_RAJZ_HPP

#include "APIEnvir.h"
#include "ACAPinc.h"

namespace Rajz {

// param: soronként egy tervlap „azonosító|név” kulcsa (ugyanaz, mint az Adatok tervlapok listájában)
GS::UniString Lapok (const GS::UniString& param);

}

#endif
