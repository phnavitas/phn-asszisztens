// Csarnoktervező: a program által kiosztott csarnok a modellbe, valódi elemekből (raszter, pillér, gerenda, lemez, fal, tető, nyílászáró).
// Csak a saját, "PHN-CSARNOK" jelű elemeit cseréli; attribútumot nem hoz létre, a projekt meglévő profiljait, rétegrendjeit használja.
#ifndef PHN_CSARNOK_HPP
#define PHN_CSARNOK_HPP

#include "APIEnvir.h"
#include "ACAPinc.h"

namespace Csarnok {

// Amiből választani lehet: { profil: [{ n, f: fal, g: gerenda, o: oszlop, x0, x1, h }], reteg: [{ n, v, f, l: lemez, t: tető }], anyag: [név], fel: [név], ajto: [kedvenc], ablak: [kedvenc], szint: [{ i, z, n }] }
GS::UniString Keszlet ();
// param: projekt sorszáma, sortörés, JSON: { l: [elem…] } (az elemek leírása a MuleirasCsarnok.js-ben, CnElemek); vissza: { db, torolt, maradt, hiba, nyil, kod, rossz: [{ t, n, kod }], reteg: [név], helyett: [név] }
GS::UniString Epit (const GS::UniString& param);

}

#endif
