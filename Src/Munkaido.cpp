// PHN Asszisztens – munkaidőmérés megvalósítása (Windows).

#include "Munkaido.hpp"
#include "ProjektKod.hpp"
#include "Tervlog.hpp"

#include <windows.h>
#include <shellapi.h>

#include <cstdio>
#include <cstdlib>
#include <ctime>
#include <map>
#include <string>
#include <vector>

namespace Munkaido {

// --- Beállítások ---------------------------------------------------------------

static const UINT	MeresiIdokozMs		= 30 * 1000;		// 30 másodpercenként mér
static const DWORD	TetlensegHatarMs	= 3 * 60 * 1000;	// 3 perc tétlenség = szünet
static const double	LezarasiHatarMp		= 180.0;			// 3 perc szünet után lezárja a munkamenetet
static const double	MaxLepesMp			= 60.0;				// egy mérés legfeljebb ennyit ad hozzá

// --- Állapot ---------------------------------------------------------------------

struct Munkamenet {
	bool		nyitott = false;
	time_t		kezdes = 0;
	time_t		vege = 0;
	double		aktivMp = 0.0;
	std::string	projekt;	// UTF-8
	std::string	utvonal;	// UTF-8
	std::string	projektKod;	// UTF-8, a Projektinfóból (lehet üres)
};

static Munkamenet	folyamatban;
static std::string	aktProjekt;
static std::string	aktUtvonal;
static std::string	aktKod;
static bool			vanProjekt = false;
static bool			aktivMost = false;
static time_t		utolsoMeres = 0;
static UINT_PTR		idozitoId = 0;

// --- Szöveg- és fájlkezelés ------------------------------------------------------

static std::string Utf8 (const wchar_t* w)
{
	if (w == nullptr || *w == L'\0')
		return std::string ();
	int n = WideCharToMultiByte (CP_UTF8, 0, w, -1, nullptr, 0, nullptr, nullptr);
	std::string s ((size_t) n, '\0');
	WideCharToMultiByte (CP_UTF8, 0, w, -1, &s[0], n, nullptr, nullptr);
	if (!s.empty () && s.back () == '\0')
		s.pop_back ();
	return s;
}

static std::string Utf8 (const GS::UniString& u)
{
	return std::string (u.ToCStr (CC_UTF8).Get ());
}

static GS::UniString Uni (const std::string& utf8)
{
	return GS::UniString (utf8.c_str (), CC_UTF8);
}

static std::wstring Mappa ()
{
	wchar_t buf[MAX_PATH] = {};
	DWORD n = GetEnvironmentVariableW (L"APPDATA", buf, MAX_PATH);
	std::wstring m = (n > 0 && n < MAX_PATH) ? std::wstring (buf) : std::wstring (L"C:\\PHN");
	m += L"\\PHN Asszisztens";
	CreateDirectoryW (m.c_str (), nullptr);
	return m;
}

static std::wstring NaploFajl ()		{ return Mappa () + L"\\munkaido.csv"; }
static std::wstring FolyamatbanFajl ()	{ return Mappa () + L"\\folyamatban.csv"; }

static std::string Felhasznalo ()
{
	wchar_t buf[257] = {};
	DWORD n = 257;
	if (GetUserNameW (buf, &n))
		return Utf8 (buf);
	return std::string ();
}

static std::string Idopont (time_t t, const char* formatum)
{
	struct tm helyi = {};
	localtime_s (&helyi, &t);
	char buf[64] = {};
	strftime (buf, sizeof (buf), formatum, &helyi);
	return std::string (buf);
}

static std::string CsvMezo (const std::string& s)
{
	std::string r = "\"";
	for (char c : s) {
		if (c == '"')
			r += "\"\"";
		else if (c != '\r' && c != '\n')
			r += c;
	}
	r += "\"";
	return r;
}

static const char* Fejlec = "kezdes_epoch;vege_epoch;aktiv_mp;datum;kezdes;vege;aktiv_perc;felhasznalo;projekt;utvonal;projekt_kod\r\n";

static std::string Sor (const Munkamenet& m)
{
	char szamok[160] = {};
	snprintf (szamok, sizeof (szamok), "%lld;%lld;%.0f;", (long long) m.kezdes, (long long) m.vege, m.aktivMp);
	std::string s = szamok;
	s += Idopont (m.kezdes, "%Y-%m-%d") + ";";
	s += Idopont (m.kezdes, "%H:%M") + ";";
	s += Idopont (m.vege, "%H:%M") + ";";
	char perc[32] = {};
	snprintf (perc, sizeof (perc), "%.0f;", m.aktivMp / 60.0);
	s += perc;
	s += CsvMezo (Felhasznalo ()) + ";";
	s += CsvMezo (m.projekt) + ";";
	s += CsvMezo (m.utvonal) + ";";
	s += CsvMezo (m.projektKod) + "\r\n";
	return s;
}

static bool FajlbaIr (const std::wstring& ut, const std::string& tartalom, const wchar_t* mod)
{
	FILE* f = nullptr;
	if (_wfopen_s (&f, ut.c_str (), mod) != 0 || f == nullptr)
		return false;
	fwrite (tartalom.data (), 1, tartalom.size (), f);
	fclose (f);
	return true;
}

static std::string FajlOlvasasa (const std::wstring& ut)
{
	std::string s;
	FILE* f = nullptr;
	if (_wfopen_s (&f, ut.c_str (), L"rb") != 0 || f == nullptr)
		return s;
	char buf[8192];
	size_t n;
	while ((n = fread (buf, 1, sizeof (buf), f)) > 0)
		s.append (buf, n);
	fclose (f);
	return s;
}

static bool FajlLetezik (const std::wstring& ut)
{
	return GetFileAttributesW (ut.c_str ()) != INVALID_FILE_ATTRIBUTES;
}

static void NaploElokeszitese ()
{
	std::wstring ut = NaploFajl ();
	if (!FajlLetezik (ut))
		FajlbaIr (ut, std::string ("\xEF\xBB\xBF") + Fejlec, L"wb");
}

static std::vector<std::string> CsvSorFelbontasa (const std::string& sor)
{
	std::vector<std::string> mezok;
	std::string akt;
	bool idezet = false;
	for (size_t i = 0; i < sor.size (); ++i) {
		char c = sor[i];
		if (idezet) {
			if (c == '"') {
				if (i + 1 < sor.size () && sor[i + 1] == '"') { akt += '"'; ++i; }
				else idezet = false;
			} else {
				akt += c;
			}
		} else if (c == '"') {
			idezet = true;
		} else if (c == ';') {
			mezok.push_back (akt);
			akt.clear ();
		} else if (c != '\r') {
			akt += c;
		}
	}
	mezok.push_back (akt);
	return mezok;
}

static bool SorBeolvasasa (const std::string& sor, Munkamenet& m)
{
	std::vector<std::string> f = CsvSorFelbontasa (sor);
	if (f.size () < 10 || f[0].empty () || f[0][0] < '0' || f[0][0] > '9')
		return false;
	m.kezdes = (time_t) strtoll (f[0].c_str (), nullptr, 10);
	m.vege = (time_t) strtoll (f[1].c_str (), nullptr, 10);
	m.aktivMp = strtod (f[2].c_str (), nullptr);
	m.projekt = f[8];
	m.utvonal = f[9];
	m.projektKod = (f.size () > 10) ? f[10] : std::string ();
	return true;
}

// --- Munkamenetek ----------------------------------------------------------------

static void FolyamatbanMentese ()
{
	FajlbaIr (FolyamatbanFajl (), Sor (folyamatban), L"wb");
}

static void Lezaras ()
{
	if (!folyamatban.nyitott)
		return;
	if (folyamatban.aktivMp >= 1.0) {
		NaploElokeszitese ();
		FajlbaIr (NaploFajl (), Sor (folyamatban), L"ab");
	}
	folyamatban = Munkamenet ();
	DeleteFileW (FolyamatbanFajl ().c_str ());
	Tervlog::SzinkronKerese ();
}

// Ha az Archicad leállt mérés közben, a félbemaradt munkamenet bekerül a naplóba.
static void FelbemaradtVisszaallitasa ()
{
	std::wstring ut = FolyamatbanFajl ();
	if (!FajlLetezik (ut))
		return;
	Munkamenet m;
	std::string tartalom = FajlOlvasasa (ut);
	size_t sorVege = tartalom.find ('\n');
	if (SorBeolvasasa (tartalom.substr (0, sorVege), m) && m.aktivMp >= 1.0) {
		NaploElokeszitese ();
		FajlbaIr (NaploFajl (), tartalom.substr (0, sorVege == std::string::npos ? tartalom.size () : sorVege + 1), L"ab");
	}
	DeleteFileW (ut.c_str ());
}

static void ProjektAdatokOlvasasa ()
{
	vanProjekt = false;
	aktProjekt.clear ();
	aktUtvonal.clear ();
	aktKod.clear ();

	API_ProjectInfo projekt;
	if (ACAPI_ProjectOperation_Project (&projekt) != NoError)
		return;
	if (projekt.untitled)
		return;

	if (projekt.projectName != nullptr)
		aktProjekt = Utf8 (*projekt.projectName);
	if (projekt.projectPath != nullptr)
		aktUtvonal = Utf8 (*projekt.projectPath);
	else if (projekt.location != nullptr)
		aktUtvonal = Utf8 (projekt.location->ToDisplayText ());

	if (aktUtvonal.empty ())
		aktUtvonal = aktProjekt;
	vanProjekt = !aktProjekt.empty ();
	if (vanProjekt)
		aktKod = Utf8 (ProjektKod::Olvas ());
}

static bool ArchicadElotterben ()
{
	HWND ablak = GetForegroundWindow ();
	if (ablak == nullptr)
		return false;
	DWORD pid = 0;
	GetWindowThreadProcessId (ablak, &pid);
	return pid == GetCurrentProcessId ();
}

static DWORD TetlensegMs ()
{
	LASTINPUTINFO lii = {};
	lii.cbSize = sizeof (LASTINPUTINFO);
	if (!GetLastInputInfo (&lii))
		return 0;
	return GetTickCount () - lii.dwTime;
}

static void Meres ()
{
	time_t most = time (nullptr);
	double eltelt = (utolsoMeres == 0) ? MeresiIdokozMs / 1000.0 : difftime (most, utolsoMeres);
	if (eltelt < 0.0)
		eltelt = 0.0;
	if (eltelt > MaxLepesMp)
		eltelt = MaxLepesMp;
	utolsoMeres = most;

	aktivMost = vanProjekt && ArchicadElotterben () && TetlensegMs () < TetlensegHatarMs;

	if (aktivMost) {
		if (folyamatban.nyitott && folyamatban.utvonal != aktUtvonal)
			Lezaras ();
		if (!folyamatban.nyitott) {
			folyamatban.nyitott = true;
			folyamatban.kezdes = most;
			folyamatban.aktivMp = 0.0;
			folyamatban.projekt = aktProjekt;
			folyamatban.utvonal = aktUtvonal;
		}
		folyamatban.projektKod = aktKod;
		folyamatban.aktivMp += eltelt;
		folyamatban.vege = most;
		FolyamatbanMentese ();
	} else if (folyamatban.nyitott && difftime (most, folyamatban.vege) > LezarasiHatarMp) {
		Lezaras ();
	}
}

static VOID CALLBACK Idozito (HWND, UINT, UINT_PTR, DWORD)
{
	Meres ();
	Tervlog::Utem ();
}

// --- Nyilvános függvények --------------------------------------------------------

void Indit ()
{
	FelbemaradtVisszaallitasa ();
	if (idozitoId == 0)
		idozitoId = SetTimer (nullptr, 0, MeresiIdokozMs, Idozito);
}

void Leallit ()
{
	Lezaras ();
	if (idozitoId != 0) {
		KillTimer (nullptr, idozitoId);
		idozitoId = 0;
	}
}

void ProjektFrissitese ()
{
	Lezaras ();
	ProjektAdatokOlvasasa ();
	utolsoMeres = 0;
}

Allapot AllapotLekerese ()
{
	Allapot a;
	a.aktiv = aktivMost;
	a.projekt = Uni (aktProjekt);
	a.folyamatbanMp = folyamatban.nyitott ? folyamatban.aktivMp : 0.0;
	a.naploUtvonal = Uni (Utf8 (NaploFajl ().c_str ()));

	time_t most = time (nullptr);
	struct tm helyi = {};
	localtime_s (&helyi, &most);
	helyi.tm_hour = 0;
	helyi.tm_min = 0;
	helyi.tm_sec = 0;
	time_t maKezdete = mktime (&helyi);
	int visszaNap = (helyi.tm_wday + 6) % 7;	// hétfő = 0
	time_t hetKezdete = maKezdete - (time_t) visszaNap * 24 * 3600;

	std::map<std::string, ProjektOsszeg> osszegek;
	auto hozzaad = [&] (const Munkamenet& m) {
		if (m.kezdes < hetKezdete)
			return;
		ProjektOsszeg& o = osszegek[m.projekt];
		o.projekt = Uni (m.projekt);
		o.hetMp += m.aktivMp;
		if (m.kezdes >= maKezdete)
			o.maMp += m.aktivMp;
	};

	std::string tartalom = FajlOlvasasa (NaploFajl ());
	size_t eleje = 0;
	while (eleje < tartalom.size ()) {
		size_t vege = tartalom.find ('\n', eleje);
		if (vege == std::string::npos)
			vege = tartalom.size ();
		Munkamenet m;
		if (SorBeolvasasa (tartalom.substr (eleje, vege - eleje), m))
			hozzaad (m);
		eleje = vege + 1;
	}
	if (folyamatban.nyitott)
		hozzaad (folyamatban);

	for (const auto& par : osszegek)
		a.osszegek.push_back (par.second);
	return a;
}

std::vector<NaploSor> LezartMunkamenetek ()
{
	std::vector<NaploSor> sorok;
	std::string tartalom = FajlOlvasasa (NaploFajl ());
	size_t eleje = 0;
	while (eleje < tartalom.size ()) {
		size_t vege = tartalom.find ('\n', eleje);
		if (vege == std::string::npos)
			break;		// félig kiírt utolsó sor: majd legközelebb
		std::string sor = tartalom.substr (eleje, vege - eleje);
		eleje = vege + 1;
		std::vector<std::string> f = CsvSorFelbontasa (sor);
		Munkamenet m;
		if (!SorBeolvasasa (sor, m))
			continue;
		NaploSor n;
		n.kezdes = m.kezdes;
		n.vege = m.vege;
		n.aktivMp = m.aktivMp;
		n.projekt = m.projekt;
		n.utvonal = m.utvonal;
		n.projektKod = m.projektKod;
		n.felhasznalo = f.size () > 7 ? f[7] : std::string ();
		sorok.push_back (n);
	}
	return sorok;
}

void KodFrissitese ()
{
	if (!vanProjekt)
		return;
	aktKod = Utf8 (ProjektKod::Olvas ());
	if (folyamatban.nyitott)
		folyamatban.projektKod = aktKod;
}

bool NaploMegnyitasa ()
{
	NaploElokeszitese ();
	std::wstring ut = NaploFajl ();
	HINSTANCE h = ShellExecuteW (nullptr, L"open", ut.c_str (), nullptr, nullptr, SW_SHOWNORMAL);
	return (INT_PTR) h > 32;
}

}
