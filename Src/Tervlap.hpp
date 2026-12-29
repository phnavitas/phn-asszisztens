// Tervlapok a tervlapkönyvben: a MuleirasTervlap.js által kiosztott lapok lerakása a projekt mesterlapjaira. Idegen rajzhoz, tervlaphoz nem nyúl:
// csak új vagy üres tervlapra tesz, és frissítéskor a saját, "PHN-LAP" jelű rajzát cseréli.
#ifndef PHN_TERVLAP_HPP
#define PHN_TERVLAP_HPP

#include "APIEnvir.h"
#include "ACAPinc.h"

namespace Tervlap {

// param: projekt sorszáma; vissza: { m: [{ id, nev, w, h, bal, also, jobb, felso, f: [[x0, y0, x1, y1]…] }] mesterlapok mm-ben, a: [{ id, szulo, nev, el, sz, n }] alcsoportok, l: [{ id, szulo, nev, n }] tervlapok, n: rajzok száma }
GS::UniString Mesterek (const GS::UniString& param);
// param: projekt sorszáma, sortörés, JSON: egy tervlap (lásd TlLerak); vissza: { lap, nez, alcs, mappa, uj, figy, kod } vagy "#kód|hiba"
GS::UniString Tesz (const GS::UniString& param);

}

#endif
