// PHN Asszisztens – opcionális Tervlog-összekötés (munkaidő feltöltése, projektlista).
//
// A mérés ettől függetlenül működik: amíg nincs összekötve, a modul semmilyen
// hálózati hívást nem végez. A hálózati munka külön szálon fut, Archicad-API-t
// az a szál nem hív.
//
// Párosítás jelszó nélkül: a bővítmény kódot kér, a felhasználó a böngészőben
// (tervlog.hu) engedélyezi, a kapott hosszú életű kulcs DPAPI-val titkosítva
// kerül a %APPDATA%\PHN Asszisztens mappába.

#ifndef TERVLOG_HPP
#define TERVLOG_HPP

#include <ctime>
#include <string>
#include <vector>

namespace Tervlog {

struct Projekt {
	std::string	kod;	// UTF-8
	std::string	nev;
};

struct Allapot {
	bool		osszekotve = false;
	bool		parositas = false;		// párosítás folyamatban
	std::string	kodMutat;				// pl. "L2QM-TL8J"
	std::string	url;					// a böngészőben megnyitott cím
	std::string	nev;					// Tervlog-felhasználó neve
	std::string	uzenet;					// utolsó üzenet (állapot vagy hiba)
	bool		hiba = false;
	bool		fut = false;			// éppen szinkronizál
	time_t		utolsoSzinkron = 0;
	int			feltoltetlen = 0;		// helyben lévő, még fel nem töltött munkamenetek
	std::vector<Projekt> projektek;
};

void	Indit ();						// betölti a mentett kulcsot, elindítja a háttérszálat
void	Leallit ();

void	ParositasInditasa ();
void	ParositasMegszakitasa ();
void	Levalasztas ();					// a helyi kulcs törlése

void	SzinkronKerese ();				// nem blokkol; a háttérszál végzi
void	Utem ();						// a mérés 30 mp-es időzítője hívja (15 percenként szinkron)

Allapot		AllapotLekerese ();
// A szakági tervezők a Tervlog kapcsolattárából; csak a memóriában van meg.
// {"osszekotve":bool, "tamogatja":bool, "szam":hányadik lekérés, "lista":[{szakag, projektben, tervezok:[{nev, kamarai_szam, ceg, cim, email, telefon, alapertelmezett, kivalasztott}]}]}
void		TervezokKerese (const std::string& projektKod);
std::string	Tervezok ();
std::string	JavasoltKod (const std::string& utvonal);	// a Tervlog által hozzárendelt projektkód ehhez a fájlhoz

// Az ELBA csarnokárazás kulcsa: ugyanígy, DPAPI-val titkosítva (elba.kulcs); a Tervlogtól független
std::string	ElbaKulcs ();
bool		ElbaKulcsMentese (const std::string& kulcs);	// üres: törli
std::string	ElbaAr (const std::string& torzs);				// a válasz JSON-ja, hibánál "#..."

}

#endif
