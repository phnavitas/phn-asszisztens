// Csarnoktervező: a program által kiosztott csarnok a modellbe, valódi elemekből (raszter, pillér, gerenda, lemez, fal, tető, nyílászáró).
// Csak a saját, "PHN-CSARNOK" jelű elemeit cseréli; attribútumot nem hoz létre, a projekt meglévő profiljait, rétegrendjeit használja; kivétel a lapostető rétegrendje (uj), amelyet egyszer, név szerint hoz létre.
#ifndef PHN_CSARNOK_HPP
#define PHN_CSARNOK_HPP

#include "APIEnvir.h"
#include "ACAPinc.h"

namespace Csarnok {

// Amiből választani lehet: { profil: [{ n, f: fal, g: gerenda, o: oszlop, x0, x1, y0, h, ny: függőlegesen nyújtható }], reteg: [{ n, v, f, l: lemez, t: tető }], anyag: [név], fel: [név], ajto: [kedvenc], ablak: [kedvenc], szint: [{ i, z, n }] }
GS::UniString Keszlet ();
// Mi van most a modellben a megadott sorszámú csarnokból (param): { ossz, regi: a 0.33.0-val készült, kulcs nélküli darab, belyeg, k: [kulcs], m: [{ k, r: letételkori, u: mostani ujjlenyomat, g, sz }] a kézzel módosítottak }
GS::UniString Allapot (const GS::UniString& param);
// param: projekt sorszáma, sortörés, JSON: { cs: a csarnok sorszáma, torles: 1 esetén l üres és a csarnok törlődik, belyeg, uj: [{ n: név, r: [[anyag, vastagság, mag]] }], csere: [kulcs: a kézzel módosítottból is cserélendő], l: [elem…] } (az elemek leírása a MuleirasCsarnok.js-ben, CnElemek); vissza: { db, marad: [kulcs], kesz: [kulcs], torolt, maradt, hiba, nyil, kod, rossz: [{ t, n, kod }], reteg: [név], helyett: [név] }
GS::UniString Epit (const GS::UniString& param);
// Lehelyezési pont bekérése az alaprajzon. param: "pont" vagy "irany" (második kattintás a csarnok hosszának iránya) indítja, "?" az eredményt kéri; vissza: "?" vár, "x;y[;fok]", "-" megszakítva, "#kód"
GS::UniString Pont (const GS::UniString& param);
GSErrCode PontSzolgaltatas ();		// RegisterInterface
GSErrCode PontTelepites ();		// Initialize

}

#endif
