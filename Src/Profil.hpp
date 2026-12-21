// PHN Asszisztens – egyedi profilok (fal, gerenda, oszlop) megjelenítése és a
// profilmódosítók értékének beállítása a kedvenc alkalmazásakor.
//
// Az Archicad 27 API-jában nincs függvény a módosítóértékek írására; itt a
// profil élei kerülnek eltolásra úgy, ahogy a módosító tenné, majd az
// eredményt visszamérjük (kísérleti).

#ifndef PROFIL_HPP
#define PROFIL_HPP

#include "APIEnvir.h"
#include "ACAPinc.h"

#include <map>
#include <string>

namespace Profil {

typedef std::map<std::string, double> Ertekek;		// módosító-azonosító → érték (m)

// A módosítóértékek JSON-ja: {"<azonosító>": 0.45, ...}
Ertekek		ErtekekBeolvasasa (const GS::UniString& json);

// A kedvenc profiljának leírása JSON-ban (geometria, módosítók). Ha a kedvencnek
// nincs egyedi profilja, üres szöveg. A megadott értékekkel előnézetet számol.
GS::UniString	Leiras (const GS::UniString& kedvencNev, const Ertekek& ertekek);

// A memo profiljain beállítja a módosítókat. Hibánál hibakód (#...), sikernél üres.
GS::UniString	Alkalmaz (const API_Element& elem, API_ElementMemo& memo, const Ertekek& ertekek);

// Az alapbeállítás profiljain méri vissza a módosítókat; üres, ha minden egyezik.
GS::UniString	Ellenorzes (const API_ElemType& tipus, const Ertekek& ertekek);

}

#endif
