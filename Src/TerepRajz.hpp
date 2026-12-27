// Tereprendezési rajz az Archicadbe. Csak a saját, független munkalapjára ír, és frissítéskor is csak a saját,
// "PHN-TEREP" azonosítójú elemeit cseréli; a munkalapra kézzel tett rajz megmarad. A modellbe csak a Tomegek (környező épületek morphjai) és a KozmuTargyak (mérőhelyek) ír, saját jellel.
#ifndef PHN_TEREPRAJZ_HPP
#define PHN_TEREPRAJZ_HPP

#include "APIEnvir.h"
#include "ACAPinc.h"

#include <string>

namespace TerepRajz {

// param: projekt sorszáma, sortörés, JSON: { lap, nev, lep, k: kitöltések, v: vonalak, t: szövegek } (lásd MuleirasTerep.js, TrRajzAdat)
// vissza: { lap, uj, db, hiba, torolt, retegnev } vagy "#kód|adat"
GS::UniString Rajzol (const GS::UniString& param);
// param: projekt sorszáma, sortörés, JSON: { l: [{ cs: [[x, y, z]…], lap: [[csúcs…]…] }] }; vissza: { db, torolt, maradt, hiba, kod, reteg, helyett }
// Fóliák a választólistához; a Tomegek és a KozmuTargyak { reteg: név } mezőben kapja, üresen magától választ
GS::UniString Foliak ();
GS::UniString Tomegek (const GS::UniString& param);
// Közműmérők és aknák saját GDL-tárgyként, PHN-KOZMU jellel. JSON: { l: [{ t: fajta 1–7, jel, x, y, z, f: szög, a, b, h, bent }] }; vissza: mint a Tomegek
GS::UniString KozmuTargyak (const GS::UniString& param);

// Közös a modellbe író részeknek (Csarnok.cpp): saját elem jele, előző saját elemek törlése, fólia név szerint
struct ValasztottReteg {
	API_AttributeIndex index;
	std::string nev;
	std::string helyett;		// a kért fólia, ha rejtett, zárolt vagy nincs meg
};
GSErrCode Jelol (const API_Guid& g, const char* jel);
bool Jelolt (const API_Guid& g, const char* jel);
void RegiTorol (const GS::Array<API_Guid>& regi, int& torolt, int& maradt);
ValasztottReteg RetegValaszt (const std::string& kert, const API_AttributeIndex& alap, bool kornyezet);

}

#endif
