// PHN Asszisztens – munkaidőmérés (helyben, a gépen; a Tervlog-szinkron külön, opcionális).
//
// Aktív idő: az Archicad van előtérben, és az elmúlt 3 percben volt egér- vagy
// billentyűhasználat. 30 másodpercenként mér. A munkamenetek a felhasználó
// AppData mappájába kerülnek: %APPDATA%\PHN Asszisztens\munkaido.csv

#ifndef MUNKAIDO_HPP
#define MUNKAIDO_HPP

#include "APIEnvir.h"
#include "ACAPinc.h"

#include <vector>

namespace Munkaido {

struct ProjektOsszeg {
	GS::UniString	projekt;
	double			maMp = 0.0;
	double			hetMp = 0.0;
};

struct Allapot {
	bool			aktiv = false;			// most éppen mér-e
	GS::UniString	projekt;				// a megnyitott projekt neve
	double			folyamatbanMp = 0.0;	// a nyitott munkamenet aktív ideje
	std::vector<ProjektOsszeg> osszegek;	// ma / ezen a héten, projektenként
	GS::UniString	naploUtvonal;
};

void	Indit ();
void	Leallit ();

// Projektnyitás, -mentés, -zárás után hívandó (a nyitott munkamenet lezárul).
void	ProjektFrissitese ();

Allapot	AllapotLekerese ();
bool	NaploMegnyitasa ();

}

#endif
