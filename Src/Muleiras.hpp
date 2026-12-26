// PHN Asszisztens – műleírás: adatok kigyűjtése a modellből, tárolás a .pln-ben, fájlok.
//
// A dokumentumot az oldal (Muleiras.html) állítja össze; ez a modul csak nyers
// adatot ad (JSON) és tárol. A hibák #kód formában mennek vissza.

#ifndef MULEIRAS_HPP
#define MULEIRAS_HPP

#include "APIEnvir.h"
#include "ACAPinc.h"

namespace Muleiras {

// Projektnyitás, -zárás után hívandó: a régi projekthez tartozó mentések ettől érvénytelenek.
void			ProjektValtas ();

// {"projekt": sorszám, "nev": "...", "doc": "<a tárolt dokumentum JSON-ja>"}
GS::UniString	Betoltes ();

// Paraméter: "sorszám\n<dokumentum JSON>"
GS::UniString	Mentes (const GS::UniString& param);

// Projektinfó, tervlapok, emeletek, zónák, réteges és egyszerű szerkezetek (JSON)
GS::UniString	Adatok ();

// Projektinfó írása. Paraméter: "sorszám\n[[kulcs, megnevezés, érték], ...]"; üres kulcs = új egyedi mező
GS::UniString	InfoMentes (const GS::UniString& param);

// Az aktuális Archicad-ablak képe data URI-ként
GS::UniString	AblakKep ();

// Paraméter: "fájlnév\n<base64>"; mentés párbeszéddel, majd megnyitás. "" = siker, "#megse" = mégse
GS::UniString	FajlMentes (const GS::UniString& param);
GS::UniString	DxfBe (const GS::UniString& param);
GS::UniString	HrszKeres (const GS::UniString& param);

// Betűkészlet a Windows Fonts mappájából, base64 (csak előre megadott fájlnevek)
// A megnyitott projekt sorszáma: ezzel szűrjük ki az előző projekthez tartozó, megkésett írásokat
int			ProjektSorszam ();
// Jogszabály megnyitása a böngészőben; csak a Nemzeti Jogszabálytár és a MÉK oldala engedett
GS::UniString	Megnyit (const GS::UniString& cim);
GS::UniString	Betu (const GS::UniString& fajlnev);

// Irodai (gépenkénti) sablonok, logó: %APPDATA%\PHN Asszisztens\muleiras_sablonok.json
GS::UniString	Sablonok ();
GS::UniString	SablonMentes (const GS::UniString& json);

// A szerkesztő fájljait kiírja a felhasználói mappába; az oldal file:// címe (üres = hiba)
GS::UniString	OldalCime ();

}

#endif
