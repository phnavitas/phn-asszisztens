#include "Keret.hpp"

#include <windows.h>
#include <cstdio>

namespace Keret {

Meretek Meres (void* paletta, void* foablak)
{
	Meretek m;
	HWND belso = static_cast<HWND> (paletta);
	if (belso == nullptr || !IsWindow (belso))
		return m;
	HWND kulso = GetAncestor (belso, GA_ROOT);
	HWND fo = foablak != nullptr ? GetAncestor (static_cast<HWND> (foablak), GA_ROOT) : nullptr;
	RECT k = {}, b = {};
	if (kulso == nullptr || kulso == fo || !GetWindowRect (kulso, &k) || !GetClientRect (belso, &b))
		return m;
	m.szel = k.right - k.left;
	m.mag = k.bottom - k.top;
	m.belsoSzel = b.right - b.left;
	m.belsoMag = b.bottom - b.top;
	m.jo = true;
	return m;
}

void Atmeretez (void* paletta, int szel, int mag)
{
	HWND kulso = GetAncestor (static_cast<HWND> (paletta), GA_ROOT);
	if (kulso == nullptr)
		return;
	// NOSENDCHANGING: a keret legkisebb megengedett mérete ne tartsa vissza a sávot
	SetWindowPos (kulso, nullptr, 0, 0, szel, mag, SWP_NOMOVE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_NOOWNERZORDER | SWP_NOSENDCHANGING);
}

std::string Leiras (void* paletta)
{
	std::string s;
	for (HWND h = static_cast<HWND> (paletta); h != nullptr; h = GetAncestor (h, GA_PARENT)) {
		if (h == GetDesktopWindow ())
			break;
		char osztaly[64] = {};
		GetClassNameA (h, osztaly, sizeof (osztaly));
		RECT r = {};
		GetWindowRect (h, &r);
		char sor[128];
		std::snprintf (sor, sizeof (sor), "%s%.40s %ldx%ld", s.empty () ? "" : " < ", osztaly, r.right - r.left, r.bottom - r.top);
		s += sor;
	}
	return s;
}

}
