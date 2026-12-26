// Képek az automatikus tervekhez: fotó kicsinyítve, ortofotó kivágata EOV-illesztéssel, térképcsempe.
#ifndef PHN_KEPEK_HPP
#define PHN_KEPEK_HPP

#include "APIEnvir.h"
#include "ACAPinc.h"

namespace Kepek {

// "" → fájlválasztó, vissza: útvonalak soronként; "cél|útvonal" → "szél|mag\nbase64 JPEG", a hosszabb oldal legfeljebb cél képpont
GS::UniString Foto (const GS::UniString& param);

// "" → fájlválasztó, "info|útvonal" → "útvonal\nszél|mag|A|D|B|E|C|F" (a világfájl sorrendje, a bal felső képpont közepe);
// "kivag|x|y|sz|m|cél|útvonal" → base64 JPEG
GS::UniString Orto (const GS::UniString& param);

// "z|x|y" → base64 PNG az OpenStreetMap szabványos csempéiből; 7 napig a gépen marad
GS::UniString Csempe (const GS::UniString& param);

}

#endif
