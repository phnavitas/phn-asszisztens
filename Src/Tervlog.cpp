// PHN Asszisztens – Tervlog-összekötés megvalósítása (Windows: WinHTTP + DPAPI).
//
// API-leírás: Tervlog → „PHN Asszisztens → Tervlog munkaidő-API” (egyetlen RPC: bovitmeny).

#include "Tervlog.hpp"
#include "Munkaido.hpp"

#include <windows.h>
#include <winhttp.h>
#include <wincrypt.h>
#include <shellapi.h>

#include <chrono>
#include <condition_variable>
#include <cstdio>
#include <map>
#include <mutex>
#include <set>
#include <thread>

#include "document.h"
#include "writer.h"
#include "stringbuffer.h"

namespace Tervlog {

// --- Beállítások ---------------------------------------------------------------

static const wchar_t*	Kiszolgalo		= L"mxzqnwskwipepoorgtzb.supabase.co";
static const wchar_t*	Utvonal			= L"/rest/v1/rpc/bovitmeny";
static const char*		PublikusKulcs	= "sb_publishable_N3cT9tu1eUi7bqBQItmd5w_B66hZGmK";		// publikus, a tervlog.hu oldalban is benne van
static const int		SzinkronUtem	= 30;		// 30 × 30 mp = 15 perc
static const size_t		MaxKoteg		= 500;

// --- Közös állapot (a mutex védi) -----------------------------------------------

static std::mutex				mx;
static std::condition_variable	cv;
static std::thread				szal;
static bool						kilep = false;
static bool						kellSzinkron = false;
static bool						kellParositas = false;
static bool						parositasMegszakit = false;

static std::string				kulcs;			// csak memóriában és DPAPI-val titkosítva lemezen
static Allapot					allapot;
static std::map<std::string, std::string> javasoltKodok;	// kisbetűs útvonal → projektkód
static bool						kellTervezok = false;
static std::string				tervezokKod;	// melyik projekthez kérjük (üres: az iroda teljes listája)
static int						tervezokSzam = 0;	// hányszor ért véget lekérés; ebből látja az oldal, hogy kész
static std::string				tervezokJson;	// a kiszolgáló „szakagak” tömbje, szövegként; csak a memóriában
static std::string				projektJson;		// a projekt adatai (projekt_adatok művelet); csak a memóriában
static std::string				projektJsonKod;		// melyik projektkódhoz tartozik
static bool						projektTamogatva = false;
static bool						tervezokTamogatva = true;	// a kiszolgáló ismeri-e a műveletet
static int						utemSzamlalo = 0;

// --- Fájlok -----------------------------------------------------------------------

static std::wstring Mappa ()
{
	wchar_t buf[MAX_PATH] = {};
	DWORD n = GetEnvironmentVariableW (L"APPDATA", buf, MAX_PATH);
	std::wstring m = (n > 0 && n < MAX_PATH) ? std::wstring (buf) : std::wstring (L"C:\\PHN");
	m += L"\\PHN Asszisztens";
	CreateDirectoryW (m.c_str (), nullptr);
	return m;
}

static std::wstring KulcsFajl ()		{ return Mappa () + L"\\tervlog.kulcs"; }
static std::wstring ElbaFajl ()			{ return Mappa () + L"\\elba.kulcs"; }
static std::wstring NevFajl ()			{ return Mappa () + L"\\tervlog.nev"; }
static std::wstring FeltoltveFajl ()	{ return Mappa () + L"\\feltoltve.txt"; }

// A 0.10.0 ide mentette a listát; személyes adat, ezért már nem tároljuk
static std::wstring RegiTervezokFajl ()	{ return Mappa () + L"\\tervlog_tervezok.json"; }

static std::string Olvas (const std::wstring& ut)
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

static bool Ir (const std::wstring& ut, const std::string& tartalom, const wchar_t* mod)
{
	FILE* f = nullptr;
	if (_wfopen_s (&f, ut.c_str (), mod) != 0 || f == nullptr)
		return false;
	fwrite (tartalom.data (), 1, tartalom.size (), f);
	fclose (f);
	return true;
}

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

static std::wstring Szeles (const std::string& u)
{
	if (u.empty ())
		return std::wstring ();
	int n = MultiByteToWideChar (CP_UTF8, 0, u.c_str (), -1, nullptr, 0);
	std::wstring w ((size_t) n, L'\0');
	MultiByteToWideChar (CP_UTF8, 0, u.c_str (), -1, &w[0], n);
	if (!w.empty () && w.back () == L'\0')
		w.pop_back ();
	return w;
}

static std::string Kisbetus (const std::string& u)
{
	std::wstring w = Szeles (u);
	if (!w.empty ())
		CharLowerBuffW (&w[0], (DWORD) w.size ());
	return Utf8 (w.c_str ());
}

// --- Kulcs tárolása DPAPI-val --------------------------------------------------

static bool TitokMentese (const std::wstring& fajl, const wchar_t* leiras, const std::string& k)
{
	DATA_BLOB be = { (DWORD) k.size (), (BYTE*) k.data () };
	DATA_BLOB ki = {};
	if (!CryptProtectData (&be, leiras, nullptr, nullptr, nullptr, CRYPTPROTECT_UI_FORBIDDEN, &ki))
		return false;
	bool ok = Ir (fajl, std::string ((const char*) ki.pbData, ki.cbData), L"wb");
	LocalFree (ki.pbData);
	return ok;
}

static std::string TitokBetoltese (const std::wstring& fajl)
{
	std::string titkos = Olvas (fajl);
	if (titkos.empty ())
		return std::string ();
	DATA_BLOB be = { (DWORD) titkos.size (), (BYTE*) titkos.data () };
	DATA_BLOB ki = {};
	if (!CryptUnprotectData (&be, nullptr, nullptr, nullptr, nullptr, CRYPTPROTECT_UI_FORBIDDEN, &ki))
		return std::string ();
	std::string k ((const char*) ki.pbData, ki.cbData);
	SecureZeroMemory (ki.pbData, ki.cbData);
	LocalFree (ki.pbData);
	return k;
}

static bool KulcsMentese (const std::string& k)	{ return TitokMentese (KulcsFajl (), L"PHN Asszisztens Tervlog", k); }
static std::string KulcsBetoltese ()			{ return TitokBetoltese (KulcsFajl ()); }

std::string ElbaKulcs ()						{ return TitokBetoltese (ElbaFajl ()); }

bool ElbaKulcsMentese (const std::string& k)
{
	if (!k.empty ())
		return TitokMentese (ElbaFajl (), L"PHN Asszisztens ELBA", k);
	return DeleteFileW (ElbaFajl ().c_str ()) != 0 || GetLastError () == ERROR_FILE_NOT_FOUND;
}

static void KulcsTorlese ()
{
	DeleteFileW (KulcsFajl ().c_str ());
	DeleteFileW (NevFajl ().c_str ());
}

// --- HTTP ---------------------------------------------------------------------------

// POST a bovitmeny RPC-re. Siker: true és a válasz törzse; hiba: false és magyar üzenet.
static bool Hivas (const std::string& torzs, std::string& valasz, std::string& hiba, const wchar_t* hova = Kiszolgalo, const wchar_t* ut = Utvonal, const std::wstring& tobb = std::wstring ())
{
	valasz.clear ();
	hiba.clear ();

	HINTERNET munkamenet = WinHttpOpen (L"PHN Asszisztens", WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY, WINHTTP_NO_PROXY_NAME, WINHTTP_NO_PROXY_BYPASS, 0);
	if (munkamenet == nullptr)
		munkamenet = WinHttpOpen (L"PHN Asszisztens", WINHTTP_ACCESS_TYPE_DEFAULT_PROXY, WINHTTP_NO_PROXY_NAME, WINHTTP_NO_PROXY_BYPASS, 0);
	if (munkamenet == nullptr) {
		hiba = "#halozat";
		return false;
	}
	WinHttpSetTimeouts (munkamenet, 8000, 8000, 15000, 30000);

	bool ok = false;
	HINTERNET kapcsolat = WinHttpConnect (munkamenet, hova, INTERNET_DEFAULT_HTTPS_PORT, 0);
	HINTERNET keres = kapcsolat ? WinHttpOpenRequest (kapcsolat, L"POST", ut, nullptr, WINHTTP_NO_REFERER, WINHTTP_DEFAULT_ACCEPT_TYPES, WINHTTP_FLAG_SECURE) : nullptr;
	if (keres != nullptr) {
		std::wstring fejlec = L"Content-Type: application/json\r\n" + (tobb.empty () ? L"apikey: " + Szeles (PublikusKulcs) + L"\r\n" : tobb);
		if (WinHttpSendRequest (keres, fejlec.c_str (), (DWORD) -1L, (LPVOID) torzs.data (), (DWORD) torzs.size (), (DWORD) torzs.size (), 0) &&
			WinHttpReceiveResponse (keres, nullptr))
		{
			DWORD statusz = 0;
			DWORD meret = sizeof (statusz);
			WinHttpQueryHeaders (keres, WINHTTP_QUERY_STATUS_CODE | WINHTTP_QUERY_FLAG_NUMBER, WINHTTP_HEADER_NAME_BY_INDEX, &statusz, &meret, WINHTTP_NO_HEADER_INDEX);

			DWORD elerheto = 0;
			while (WinHttpQueryDataAvailable (keres, &elerheto) && elerheto > 0) {
				std::string darab ((size_t) elerheto, '\0');
				DWORD olvasott = 0;
				if (!WinHttpReadData (keres, &darab[0], elerheto, &olvasott))
					break;
				valasz.append (darab.data (), olvasott);
			}
			if (statusz == 200) {
				ok = true;
			} else {
				char buf[32] = {};
				snprintf (buf, sizeof (buf), "#http|%lu", (unsigned long) statusz);
				hiba = buf;
			}
		} else {
			hiba = "#halozat";
		}
		WinHttpCloseHandle (keres);
	} else {
		hiba = "#halozat";
	}
	if (kapcsolat != nullptr)
		WinHttpCloseHandle (kapcsolat);
	WinHttpCloseHandle (munkamenet);
	return ok;
}

// Az ELBA csarnokárazása (elba.csarnok_becsles); a törzsben: mennyiségek és a géphez kötött kulcs. Vissza: a válasz JSON-ja, hibánál "#..."
std::string ElbaAr (const std::string& torzs)
{
	const std::wstring k = L"sb_publishable_29iZbTv-PiooYz-8UpZ0lQ_ky-0CzfQ";		// publikus, az elba.hu oldalban is benne van
	std::string valasz, hiba;
	const bool ok = Hivas (torzs, valasz, hiba, L"yoojikavcngwpxjvowby.supabase.co", L"/rest/v1/rpc/csarnok_becsles", L"apikey: " + k + L"\r\nAuthorization: Bearer " + k + L"\r\nAccept: application/json\r\nContent-Profile: elba\r\n");
	return ok ? valasz : (hiba.empty () ? std::string ("#halozat") : hiba);
}

// --- JSON segédek ---------------------------------------------------------------

typedef rapidjson::Writer<rapidjson::StringBuffer> Iro;

static void Mezo (Iro& w, const char* nev, const std::string& ertek)
{
	w.Key (nev);
	w.String (ertek.c_str (), (rapidjson::SizeType) ertek.size ());
}

static std::string Szoveg (const rapidjson::Value& o, const char* nev)
{
	if (o.IsObject () && o.HasMember (nev) && o[nev].IsString ())
		return std::string (o[nev].GetString (), o[nev].GetStringLength ());
	return std::string ();
}

static bool Logikai (const rapidjson::Value& o, const char* nev)
{
	return o.IsObject () && o.HasMember (nev) && o[nev].IsBool () && o[nev].GetBool ();
}

// Egy művelet meghívása; a válasz JSON-ja a dok-ba kerül. Ha a szerver
// „kijelentkezett” jelzést ad, a kulcsot törli. Siker: ok:true a válaszban.
static bool Muvelet (const char* m, const std::string& adatJson, const std::string& k, rapidjson::Document& dok, std::string& hiba)
{
	rapidjson::StringBuffer sb;
	Iro w (sb);
	w.StartObject ();
	w.Key ("p_m");
	w.String (m);
	w.Key ("p_adat");
	w.RawValue (adatJson.c_str (), adatJson.size (), rapidjson::kObjectType);
	if (!k.empty ())
		Mezo (w, "p_kulcs", k);
	w.EndObject ();

	std::string valasz;
	if (!Hivas (sb.GetString (), valasz, hiba))
		return false;

	dok.Parse (valasz.c_str ());
	if (dok.HasParseError () || !dok.IsObject ()) {
		hiba = "#valasz";
		return false;
	}
	if (Logikai (dok, "kijelentkezett")) {
		{
			std::lock_guard<std::mutex> z (mx);
			kulcs.clear ();
			allapot.osszekotve = false;
			allapot.nev.clear ();
			allapot.projektek.clear ();
		}
		KulcsTorlese ();
		hiba = "#kijelentkezett";
		return false;
	}
	if (!Logikai (dok, "ok")) {
		hiba = Szoveg (dok, "hiba");
		if (hiba.empty ())
			hiba = "#valasz";
		return false;
	}
	return true;
}

// --- Feltöltés --------------------------------------------------------------------

static std::string Iso (time_t t)
{
	struct tm utc = {};
	gmtime_s (&utc, &t);
	char buf[32] = {};
	strftime (buf, sizeof (buf), "%Y-%m-%dT%H:%M:%SZ", &utc);
	return std::string (buf);
}

static std::string SorKulcs (const Munkaido::NaploSor& s)
{
	return std::to_string ((long long) s.kezdes) + "\t" + s.utvonal;
}

static std::string Gepnev ()
{
	wchar_t buf[MAX_COMPUTERNAME_LENGTH + 1] = {};
	DWORD n = MAX_COMPUTERNAME_LENGTH + 1;
	if (GetComputerNameW (buf, &n))
		return Utf8 (buf);
	return std::string ();
}

static std::set<std::string> FeltoltottKulcsok ()
{
	std::set<std::string> h;
	std::string t = Olvas (FeltoltveFajl ());
	size_t eleje = 0;
	while (eleje < t.size ()) {
		size_t vege = t.find ('\n', eleje);
		if (vege == std::string::npos)
			vege = t.size ();
		std::string sor = t.substr (eleje, vege - eleje);
		if (!sor.empty () && sor.back () == '\r')
			sor.pop_back ();
		if (!sor.empty ())
			h.insert (sor);
		eleje = vege + 1;
	}
	return h;
}

static void ProjektekLekerese (const std::string& k)
{
	rapidjson::Document dok;
	std::string hiba;
	if (!Muvelet ("projektek", "{}", k, dok, hiba))
		return;
	std::vector<Projekt> lista;
	if (dok.HasMember ("projektek") && dok["projektek"].IsArray ()) {
		for (const rapidjson::Value& p : dok["projektek"].GetArray ()) {
			Projekt pr;
			pr.kod = Szoveg (p, "kod");
			pr.nev = Szoveg (p, "nev");
			if (!pr.kod.empty ())
				lista.push_back (pr);
		}
	}
	std::lock_guard<std::mutex> z (mx);
	allapot.projektek = lista;
}

// Szakági tervezők, szakáganként. Ismeretlen projektkódnál az iroda teljes listája.
static void TervezokLekerese (const std::string& k)
{
	std::string kod;
	{
		std::lock_guard<std::mutex> z (mx);
		kod = tervezokKod;
	}
	rapidjson::Document dok;
	std::string hiba;
	bool ok = false;
	if (!kod.empty ()) {
		rapidjson::StringBuffer sb;
		Iro w (sb);
		w.StartObject ();
		Mezo (w, "projekt_kod", kod);
		w.EndObject ();
		ok = Muvelet ("szakagak", sb.GetString (), k, dok, hiba);
	}
	if (!ok && (hiba.empty () || hiba[0] != '#')) {
		dok = rapidjson::Document ();
		hiba.clear ();
		ok = Muvelet ("szakagak", "{}", k, dok, hiba);
	}

	std::string lista;
	if (ok && dok.HasMember ("szakagak") && dok["szakagak"].IsArray ()) {
		rapidjson::StringBuffer sb;
		Iro w (sb);
		dok["szakagak"].Accept (w);
		lista = sb.GetString ();
	}
	// A projekt adatai a Projektinfó kitöltéséhez. Régebbi kiszolgáló nem ismeri a műveletet.
	std::string projekt;
	bool projektIsmert = false;
	if (!kod.empty ()) {
		rapidjson::StringBuffer keres;
		Iro kw (keres);
		kw.StartObject ();
		Mezo (kw, "projekt_kod", kod);
		kw.EndObject ();
		rapidjson::Document pd;
		std::string pHiba;
		if (Muvelet ("projekt_adatok", keres.GetString (), k, pd, pHiba)) {
			projektIsmert = true;
			if (pd.HasMember ("projekt") && pd["projekt"].IsObject ()) {
				rapidjson::StringBuffer sb;
				Iro w (sb);
				pd["projekt"].Accept (w);
				projekt = sb.GetString ();
			}
		} else {
			projektIsmert = pHiba.find ("Ismeretlen") == std::string::npos;
		}
	}

	std::lock_guard<std::mutex> z (mx);
	++tervezokSzam;
	if (kulcs == k && kod == tervezokKod) {
		projektJson = projekt;
		projektJsonKod = kod;
		projektTamogatva = projektIsmert;
	}
	if (kulcs != k)
		return;				// közben leválasztották
	if (!lista.empty ()) {
		tervezokJson = lista;
		tervezokTamogatva = true;
	} else if (!hiba.empty () && hiba[0] != '#') {
		tervezokTamogatva = false;
	}
}

static void Szinkron ()
{
	std::string k;
	{
		std::lock_guard<std::mutex> z (mx);
		k = kulcs;
		if (k.empty ())
			return;
		allapot.fut = true;
	}

	std::vector<Munkaido::NaploSor> sorok = Munkaido::LezartMunkamenetek ();
	std::set<std::string> kesz = FeltoltottKulcsok ();
	std::vector<Munkaido::NaploSor> hianyzo;
	for (const Munkaido::NaploSor& s : sorok) {
		if (kesz.find (SorKulcs (s)) == kesz.end ())
			hianyzo.push_back (s);
	}

	std::string gep = Gepnev ();
	std::string hiba;
	size_t sikeres = 0;
	for (size_t eleje = 0; eleje < hianyzo.size () && hiba.empty (); eleje += MaxKoteg) {
		size_t vege = (std::min) (hianyzo.size (), eleje + MaxKoteg);

		rapidjson::StringBuffer sb;
		Iro w (sb);
		w.StartObject ();
		w.Key ("ulesek");
		w.StartArray ();
		for (size_t i = eleje; i < vege; ++i) {
			const Munkaido::NaploSor& s = hianyzo[i];
			w.StartObject ();
			Mezo (w, "kezdes", Iso (s.kezdes));
			Mezo (w, "vege", Iso (s.vege));
			w.Key ("aktiv_mp");
			w.Int64 ((int64_t) (s.aktivMp + 0.5));
			Mezo (w, "win_felhasznalo", s.felhasznalo);
			Mezo (w, "gepnev", gep);
			Mezo (w, "projekt_nev", s.projekt);
			Mezo (w, "projekt_kod", s.projektKod);
			Mezo (w, "utvonal", s.utvonal);
			Mezo (w, "verzio", ADDON_VERSION);
			w.EndObject ();
		}
		w.EndArray ();
		w.EndObject ();

		rapidjson::Document dok;
		if (!Muvelet ("feltolt", sb.GetString (), k, dok, hiba))
			break;

		std::string ujKulcsok;
		if (dok.HasMember ("eredmeny") && dok["eredmeny"].IsArray ()) {
			for (const rapidjson::Value& e : dok["eredmeny"].GetArray ()) {
				if (!e.IsObject () || !e.HasMember ("i") || !e["i"].IsInt ())
					continue;
				size_t idx = eleje + (size_t) e["i"].GetInt ();
				if (idx >= vege || !Logikai (e, "ok"))
					continue;
				const Munkaido::NaploSor& s = hianyzo[idx];
				ujKulcsok += SorKulcs (s) + "\r\n";
				++sikeres;
				std::string kod = Szoveg (e, "projekt_kod");
				if (!kod.empty ()) {
					std::lock_guard<std::mutex> z (mx);
					javasoltKodok[Kisbetus (s.utvonal)] = kod;
				}
			}
		}
		if (!ujKulcsok.empty ())
			Ir (FeltoltveFajl (), ujKulcsok, L"ab");
	}

	ProjektekLekerese (k);
	TervezokLekerese (k);

	std::lock_guard<std::mutex> z (mx);
	allapot.fut = false;
	allapot.feltoltetlen = (int) (hianyzo.size () - sikeres);
	if (hiba.empty ()) {
		allapot.utolsoSzinkron = time (nullptr);
		allapot.uzenet.clear ();
		allapot.hiba = false;
	} else {
		allapot.uzenet = hiba;
		allapot.hiba = true;
	}
}

// --- Párosítás --------------------------------------------------------------------

static void Parositas ()
{
	std::string eszkoz = Gepnev ();
	{
		wchar_t buf[257] = {};
		DWORD n = 257;
		if (GetUserNameW (buf, &n))
			eszkoz += " / " + Utf8 (buf);
	}

	rapidjson::StringBuffer sb;
	Iro w (sb);
	w.StartObject ();
	Mezo (w, "eszkoz", eszkoz);
	w.EndObject ();

	rapidjson::Document dok;
	std::string hiba;
	if (!Muvelet ("indit", sb.GetString (), std::string (), dok, hiba)) {
		std::lock_guard<std::mutex> z (mx);
		allapot.parositas = false;
		allapot.uzenet = hiba;
		allapot.hiba = true;
		return;
	}
	std::string kod = Szoveg (dok, "kod");
	std::string url = Szoveg (dok, "url");
	{
		std::lock_guard<std::mutex> z (mx);
		allapot.kodMutat = Szoveg (dok, "kod_mutat");
		allapot.url = url;
		allapot.uzenet.clear ();
		allapot.hiba = false;
	}
	if (!url.empty ())
		ShellExecuteW (nullptr, L"open", Szeles (url).c_str (), nullptr, nullptr, SW_SHOWNORMAL);

	auto hatarido = std::chrono::steady_clock::now () + std::chrono::minutes (16);
	while (std::chrono::steady_clock::now () < hatarido) {
		{
			std::unique_lock<std::mutex> z (mx);
			cv.wait_for (z, std::chrono::seconds (3), [] { return kilep || parositasMegszakit; });
			if (kilep || parositasMegszakit) {
				allapot.parositas = false;
				allapot.kodMutat.clear ();
				allapot.url.clear ();
				return;
			}
		}

		rapidjson::StringBuffer sv;
		Iro wv (sv);
		wv.StartObject ();
		Mezo (wv, "kod", kod);
		wv.EndObject ();

		rapidjson::Document v;
		std::string h;
		if (!Muvelet ("var", sv.GetString (), std::string (), v, h)) {
			if (h == "#halozat" || h.rfind ("#http", 0) == 0)
				continue;		// átmeneti hiba: próbálja újra
			std::lock_guard<std::mutex> z (mx);
			allapot.parositas = false;
			allapot.kodMutat.clear ();
			allapot.uzenet = h;
			allapot.hiba = true;
			return;
		}
		if (Logikai (v, "var"))
			continue;

		std::string k = Szoveg (v, "kulcs");
		if (k.empty ())
			continue;
		std::string nev = Szoveg (v, "nev");
		bool mentve = KulcsMentese (k);
		Ir (NevFajl (), nev, L"wb");
		{
			std::lock_guard<std::mutex> z (mx);
			kulcs = k;
			allapot.osszekotve = true;
			allapot.parositas = false;
			allapot.kodMutat.clear ();
			allapot.url.clear ();
			allapot.nev = nev;
			allapot.uzenet = mentve ? std::string ("#osszekotve") : std::string ("#kulcs_mentes");
			allapot.hiba = !mentve;
			kellSzinkron = true;
		}
		return;
	}

	std::lock_guard<std::mutex> z (mx);
	allapot.parositas = false;
	allapot.kodMutat.clear ();
	allapot.uzenet = "#lejart";
	allapot.hiba = true;
}

// --- Háttérszál ------------------------------------------------------------------

static void Hatter ()
{
	for (;;) {
		bool parosit = false;
		bool szinkron = false;
		std::string tervKulcs;
		{
			std::unique_lock<std::mutex> z (mx);
			cv.wait (z, [] { return kilep || kellSzinkron || kellParositas || kellTervezok; });
			if (kilep)
				return;
			parosit = kellParositas;
			szinkron = kellSzinkron && !parosit;
			kellParositas = false;
			if (szinkron)
				kellSzinkron = false;
			if (!parosit) {
				if (kellTervezok && !szinkron)		// a szinkron maga is lekéri
					tervKulcs = kulcs;
				kellTervezok = false;
			}
			parositasMegszakit = false;
		}
		if (parosit)
			Parositas ();
		else if (szinkron)
			Szinkron ();
		else if (!tervKulcs.empty ())
			TervezokLekerese (tervKulcs);
	}
}

// --- Nyilvános függvények --------------------------------------------------------

void Indit ()
{
	std::string k = KulcsBetoltese ();
	std::string nev = Olvas (NevFajl ());
	DeleteFileW (RegiTervezokFajl ().c_str ());
	{
		std::lock_guard<std::mutex> z (mx);
		kulcs = k;
		allapot.osszekotve = !k.empty ();
		allapot.nev = nev;
		kilep = false;
		kellSzinkron = !k.empty ();
	}
	if (!szal.joinable ())
		szal = std::thread (Hatter);
	cv.notify_all ();
}

void Leallit ()
{
	{
		std::lock_guard<std::mutex> z (mx);
		kilep = true;
	}
	cv.notify_all ();
	if (szal.joinable ())
		szal.join ();
}

void ParositasInditasa ()
{
	{
		std::lock_guard<std::mutex> z (mx);
		if (allapot.parositas)
			return;
		allapot.parositas = true;
		allapot.kodMutat.clear ();
		allapot.uzenet.clear ();
		allapot.hiba = false;
		kellParositas = true;
	}
	cv.notify_all ();
}

void ParositasMegszakitasa ()
{
	{
		std::lock_guard<std::mutex> z (mx);
		parositasMegszakit = true;
		kellParositas = false;
		allapot.parositas = false;
		allapot.kodMutat.clear ();
	}
	cv.notify_all ();
}

void Levalasztas ()
{
	{
		std::lock_guard<std::mutex> z (mx);
		kulcs.clear ();
		allapot = Allapot ();
		allapot.uzenet = "#levalasztva";
		javasoltKodok.clear ();
		tervezokJson.clear ();
		projektJson.clear ();
	}
	KulcsTorlese ();
}

void SzinkronKerese ()
{
	{
		std::lock_guard<std::mutex> z (mx);
		if (kulcs.empty () || kilep)
			return;
		kellSzinkron = true;
	}
	cv.notify_all ();
}

void Utem ()
{
	if (++utemSzamlalo >= SzinkronUtem) {
		utemSzamlalo = 0;
		SzinkronKerese ();
	}
}

Allapot AllapotLekerese ()
{
	std::lock_guard<std::mutex> z (mx);
	return allapot;
}

void TervezokKerese (const std::string& projektKod)
{
	{
		std::lock_guard<std::mutex> z (mx);
		if (kulcs.empty () || kilep)
			return;
		tervezokKod = projektKod;
		kellTervezok = true;
	}
	cv.notify_all ();
}

std::string Tervezok ()
{
	std::string lista;
	bool ossze = false;
	bool tamogatja = false;
	bool pTamogatja = false;
	std::string kod, projekt;
	int szam = 0;
	{
		std::lock_guard<std::mutex> z (mx);
		ossze = allapot.osszekotve;
		tamogatja = tervezokTamogatva;
		szam = tervezokSzam;
		lista = ossze ? tervezokJson : std::string ();
		kod = tervezokKod;
		pTamogatja = projektTamogatva;
		if (ossze && projektJsonKod == tervezokKod)
			projekt = projektJson;
	}
	rapidjson::Document dok;
	dok.Parse (lista.c_str ());
	if (dok.HasParseError () || !dok.IsArray ())
		lista = "[]";
	if (projekt.empty ())
		projekt = "null";
	rapidjson::StringBuffer ks;
	Iro kiro (ks);
	kiro.String (kod.c_str ());
	return std::string ("{\"kod\":") + ks.GetString () + ",\"projekt\":" + projekt + ",\"projektTamogatja\":" + (pTamogatja ? "true" : "false") + ",\"osszekotve\":" + (ossze ? "true" : "false") + ",\"tamogatja\":" + (tamogatja ? "true" : "false") + ",\"szam\":" + std::to_string (szam) + ",\"lista\":" + lista + "}";
}

std::string JavasoltKod (const std::string& utvonal)
{
	std::string kk = Kisbetus (utvonal);
	std::lock_guard<std::mutex> z (mx);
	auto it = javasoltKodok.find (kk);
	return it == javasoltKodok.end () ? std::string () : it->second;
}

}
