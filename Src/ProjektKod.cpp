// PHN Asszisztens – Projektinfó „Projekt kód” mező.

#include "ProjektKod.hpp"

namespace ProjektKod {

struct Mezo {
	GS::UniString	leiras;
	GS::UniString	kulcs;
	GS::UniString	ertek;
	bool			van = false;
};

// A projektinfó-autotextek közül a projektkódot keresi: először a megnevezés
// alapján („Projekt kód”, „Project Code” stb.), végül a PROJECTNUMBER kulcs alapján.
static Mezo Keres ()
{
	Mezo talalat;
	GS::Array<GS::ArrayFB<GS::UniString, 3>> lista;
	if (ACAPI_AutoText_GetAutoTexts (&lista, APIAutoText_All) != NoError)
		return talalat;

	// UTF-8 bájtokkal: a forrásfájl kódolásától függetlenül helyes.
	static const char* nevek[] = { "projekt k\xC3\xB3" "d", "projektk\xC3\xB3" "d", "projekt kod", "project code", "project number", "projektsz\xC3\xA1" "m" };
	for (const char* keresett : nevek) {
		for (const GS::ArrayFB<GS::UniString, 3>& t : lista) {
			GS::UniString leiras = t[0];
			leiras.SetToLowerCase ();
			leiras.Trim ();
			if (leiras == GS::UniString (keresett, CC_UTF8)) {
				talalat.leiras = t[0];
				talalat.kulcs = t[1];
				talalat.ertek = t[2];
				talalat.van = true;
				return talalat;
			}
		}
	}
	for (const GS::ArrayFB<GS::UniString, 3>& t : lista) {
		if (t[1].Contains ("PROJECTNUMBER")) {
			talalat.leiras = t[0];
			talalat.kulcs = t[1];
			talalat.ertek = t[2];
			talalat.van = true;
			return talalat;
		}
	}
	return talalat;
}

GS::UniString Olvas ()
{
	Mezo m = Keres ();
	GS::UniString e = m.ertek;
	e.Trim ();
	return e;
}

GS::UniString MezoNeve ()
{
	return Keres ().leiras;
}

GS::UniString Ir (const GS::UniString& kod)
{
	Mezo m = Keres ();
	if (!m.van)
		return GS::UniString ("#nincs_kodmezo");

	GSErrCode err = ACAPI_AutoText_SetAnAutoText (&m.kulcs, &kod);
	if (err != NoError) {
		err = ACAPI_CallUndoableCommand (GS::UniString ("PHN Asszisztens: projekt kod"), [&] () -> GSErrCode {
			return ACAPI_AutoText_SetAnAutoText (&m.kulcs, &kod);
		});
	}
	if (err != NoError)
		return GS::UniString ("#kod_iras|") + GS::ValueToUniString ((Int32) err);
	return GS::UniString ();
}

}
