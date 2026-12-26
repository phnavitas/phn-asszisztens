// Tereprendezési rajz az Archicadbe. Csak a saját, független munkalapjára ír, és frissítéskor is csak a saját,
// "PHN-TEREP" azonosítójú elemeit cseréli; a munkalapra kézzel tett rajz megmarad. A modellhez nem nyúl.
#ifndef PHN_TEREPRAJZ_HPP
#define PHN_TEREPRAJZ_HPP

#include "APIEnvir.h"
#include "ACAPinc.h"

namespace TerepRajz {

// param: projekt sorszáma, sortörés, JSON: { lap, nev, lep, k: kitöltések, v: vonalak, t: szövegek } (lásd MuleirasTerep.js, TrRajzAdat)
// vissza: { lap, uj, db, hiba, torolt, retegnev } vagy "#kód|adat"
GS::UniString Rajzol (const GS::UniString& param);
GS::UniString Tomegek (const GS::UniString& param);

}

#endif
