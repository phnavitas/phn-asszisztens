// A paletta külső kerete. Az Archicad a lebegő palettát saját keretablakba teszi, amely nem követi a paletta
// programból állított méretét; ezért azt közvetlenül kell méretezni.

#ifndef KERET_HPP
#define KERET_HPP

#include <string>

namespace Keret {

struct Meretek {
	bool	jo = false;			// van külön keret, és az nem az Archicad főablaka
	int		szel = 0;			// a külső keret mérete (képpont)
	int		mag = 0;
	int		belsoSzel = 0;		// maga a paletta (képpont)
	int		belsoMag = 0;
};

Meretek		Meres (void* paletta, void* foablak);
void		Atmeretez (void* paletta, int szel, int mag);
std::string	Leiras (void* paletta);		// hibakereséshez: az ablaklánc osztályai és méretei

}

#endif
