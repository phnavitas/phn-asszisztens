#include "Kepek.hpp"

#include <windows.h>
#include <commdlg.h>
#include <objbase.h>
#include <wincodec.h>
#include <winhttp.h>

#include <algorithm>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <string>
#include <vector>

namespace Kepek {

static std::string Utf8 (const GS::UniString& u)
{
	return std::string (u.ToCStr (CC_UTF8).Get ());
}

static std::string Utf8 (const std::wstring& w)
{
	const int n = WideCharToMultiByte (CP_UTF8, 0, w.c_str (), (int) w.size (), nullptr, 0, nullptr, nullptr);
	std::string s ((size_t) std::max (0, n), '\0');
	if (n > 0)
		WideCharToMultiByte (CP_UTF8, 0, w.c_str (), (int) w.size (), &s[0], n, nullptr, nullptr);
	return s;
}

static std::wstring Szeles (const std::string& s)
{
	const int n = MultiByteToWideChar (CP_UTF8, 0, s.c_str (), (int) s.size (), nullptr, 0);
	std::wstring w ((size_t) std::max (0, n), L'\0');
	if (n > 0)
		MultiByteToWideChar (CP_UTF8, 0, s.c_str (), (int) s.size (), &w[0], n);
	return w;
}

static GS::UniString Uni (const std::string& s)
{
	return GS::UniString (s.c_str (), CC_UTF8);
}

static std::string Base64 (const std::string& be)
{
	static const char* abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
	std::string ki;
	ki.reserve ((be.size () + 2) / 3 * 4);
	for (size_t i = 0; i < be.size (); i += 3) {
		unsigned int v = (unsigned int) (unsigned char) be[i] << 16;
		if (i + 1 < be.size ()) v |= (unsigned int) (unsigned char) be[i + 1] << 8;
		if (i + 2 < be.size ()) v |= (unsigned char) be[i + 2];
		ki += abc[(v >> 18) & 63];
		ki += abc[(v >> 12) & 63];
		ki += i + 1 < be.size () ? abc[(v >> 6) & 63] : '=';
		ki += i + 2 < be.size () ? abc[v & 63] : '=';
	}
	return ki;
}

static bool Olvas (const std::wstring& ut, std::string& s, size_t legfeljebb)
{
	s.clear ();
	FILE* f = nullptr;
	if (_wfopen_s (&f, ut.c_str (), L"rb") != 0 || f == nullptr)
		return false;
	std::vector<char> buf (65536);
	size_t n;
	while (s.size () < legfeljebb && (n = fread (buf.data (), 1, std::min (buf.size (), legfeljebb - s.size ()), f)) > 0)
		s.append (buf.data (), n);
	fclose (f);
	return true;
}

static std::wstring Kisbetus (std::wstring s)
{
	std::transform (s.begin (), s.end (), s.begin (), [] (wchar_t c) { return (wchar_t) towlower (c); });
	return s;
}

static std::wstring Kiterjesztes (const std::wstring& ut)
{
	const size_t p = ut.rfind (L'.');
	return p == std::wstring::npos ? std::wstring () : Kisbetus (ut.substr (p + 1));
}

static bool Engedett (const std::wstring& ut, bool tif)
{
	const std::wstring k = Kiterjesztes (ut);
	return k == L"jpg" || k == L"jpeg" || k == L"png" || (tif && (k == L"tif" || k == L"tiff"));
}

static std::vector<std::wstring> Valaszt (const wchar_t* szuro, bool tobb)
{
	std::vector<wchar_t> buf (65536, L'\0');
	OPENFILENAMEW ofn = {};
	ofn.lStructSize = sizeof (ofn);
	ofn.hwndOwner = GetActiveWindow ();
	ofn.lpstrFilter = szuro;
	ofn.lpstrFile = buf.data ();
	ofn.nMaxFile = (DWORD) buf.size ();
	ofn.Flags = OFN_FILEMUSTEXIST | OFN_PATHMUSTEXIST | OFN_HIDEREADONLY | OFN_NOCHANGEDIR | OFN_EXPLORER | (tobb ? OFN_ALLOWMULTISELECT : 0);
	std::vector<std::wstring> ki;
	if (!GetOpenFileNameW (&ofn))
		return ki;
	// több fájlnál: mappa\0fájl\0fájl\0\0
	const std::wstring elso = buf.data ();
	const wchar_t* p = buf.data () + elso.size () + 1;
	if (*p == L'\0') {
		ki.push_back (elso);
		return ki;
	}
	while (*p != L'\0') {
		const std::wstring nev = p;
		ki.push_back (elso + (elso.back () == L'\\' ? L"" : L"\\") + nev);
		p += nev.size () + 1;
	}
	std::sort (ki.begin (), ki.end ());
	return ki;
}

// --- Kép olvasása a Windows képkezelőjével -------------------------------------------------------------------------------

template <class T>
struct Com {
	T* p = nullptr;
	~Com () { if (p != nullptr) p->Release (); }
	T** operator& () { return &p; }
	T* operator-> () const { return p; }
};

struct ComInit {
	HRESULT h;
	ComInit () { h = CoInitializeEx (nullptr, COINIT_APARTMENTTHREADED); }
	~ComInit () { if (SUCCEEDED (h)) CoUninitialize (); }
};

static bool Megnyit (const std::wstring& ut, Com<IWICImagingFactory>& gyar, Com<IWICBitmapDecoder>& olv, Com<IWICBitmapFrameDecode>& kocka, UINT& w, UINT& h)
{
	return SUCCEEDED (CoCreateInstance (CLSID_WICImagingFactory, nullptr, CLSCTX_INPROC_SERVER, IID_PPV_ARGS (&gyar))) &&
		SUCCEEDED (gyar->CreateDecoderFromFilename (ut.c_str (), nullptr, GENERIC_READ, WICDecodeMetadataCacheOnDemand, &olv)) &&
		SUCCEEDED (olv->GetFrame (0, &kocka)) && SUCCEEDED (kocka->GetSize (&w, &h)) && w > 0 && h > 0;
}

// Kivágat (kw = 0: a teljes kép) JPEG-ben; a hosszabb oldala legfeljebb cel képpont. A telefonos fotót a helyes állásba forgatja
static bool Jpeg (const std::wstring& ut, INT kx, INT ky, INT kw, INT kh, UINT cel, std::string& ki, UINT& w, UINT& h)
{
	ComInit init;
	Com<IWICImagingFactory> gyar;
	Com<IWICBitmapDecoder> olv;
	Com<IWICBitmapFrameDecode> kocka;
	if (!Megnyit (ut, gyar, olv, kocka, w, h))
		return false;
	WICBitmapTransformOptions forg = WICBitmapTransformRotate0;
	if (kw <= 0) {
		kx = ky = 0;
		kw = (INT) w;
		kh = (INT) h;
		Com<IWICMetadataQueryReader> meta;
		if (SUCCEEDED (kocka->GetMetadataQueryReader (&meta))) {
			PROPVARIANT v;
			PropVariantInit (&v);
			if (SUCCEEDED (meta->GetMetadataByName (L"/app1/ifd/{ushort=274}", &v)) && v.vt == VT_UI2)
				forg = v.uiVal == 3 ? WICBitmapTransformRotate180 : v.uiVal == 6 ? WICBitmapTransformRotate90 : v.uiVal == 8 ? WICBitmapTransformRotate270 : WICBitmapTransformRotate0;
			PropVariantClear (&v);
		}
	}
	kx = std::max (0, kx);
	ky = std::max (0, ky);
	kw = std::min (kw, (INT) w - kx);
	kh = std::min (kh, (INT) h - ky);
	if (kw < 2 || kh < 2)
		return false;
	Com<IWICBitmapClipper> vag;
	const WICRect r = { kx, ky, kw, kh };
	if (FAILED (gyar->CreateBitmapClipper (&vag)) || FAILED (vag->Initialize (kocka.p, &r)))
		return false;
	const double m = std::min (1.0, (double) cel / std::max (kw, kh));
	w = std::max (1u, (UINT) (kw * m + 0.5));
	h = std::max (1u, (UINT) (kh * m + 0.5));
	Com<IWICBitmapScaler> kicsi;
	Com<IWICFormatConverter> szin;
	if (FAILED (gyar->CreateBitmapScaler (&kicsi)) || FAILED (kicsi->Initialize (vag.p, w, h, WICBitmapInterpolationModeFant)) ||
		FAILED (gyar->CreateFormatConverter (&szin)) || FAILED (szin->Initialize (kicsi.p, GUID_WICPixelFormat24bppBGR, WICBitmapDitherTypeNone, nullptr, 0.0, WICBitmapPaletteTypeCustom)))
		return false;
	Com<IWICBitmap> kesz;
	Com<IWICBitmapFlipRotator> fordit;
	IWICBitmapSource* forras = szin.p;
	if (forg != WICBitmapTransformRotate0) {
		if (FAILED (gyar->CreateBitmapFromSource (szin.p, WICBitmapCacheOnLoad, &kesz)) || FAILED (gyar->CreateBitmapFlipRotator (&fordit)) || FAILED (fordit->Initialize (kesz.p, forg)))
			return false;
		forras = fordit.p;
		if (forg != WICBitmapTransformRotate180)
			std::swap (w, h);
	}
	Com<IStream> mem;
	Com<IWICBitmapEncoder> iro;
	Com<IWICBitmapFrameEncode> lap;
	WICPixelFormatGUID forma = GUID_WICPixelFormat24bppBGR;
	if (FAILED (CreateStreamOnHGlobal (nullptr, TRUE, &mem)) || FAILED (gyar->CreateEncoder (GUID_ContainerFormatJpeg, nullptr, &iro)) || FAILED (iro->Initialize (mem.p, WICBitmapEncoderNoCache)) ||
		FAILED (iro->CreateNewFrame (&lap, nullptr)) || FAILED (lap->Initialize (nullptr)) || FAILED (lap->SetSize (w, h)) || FAILED (lap->SetPixelFormat (&forma)) ||
		FAILED (lap->WriteSource (forras, nullptr)) || FAILED (lap->Commit ()) || FAILED (iro->Commit ()))
		return false;
	STATSTG st = {};
	HGLOBAL g = nullptr;
	if (FAILED (mem->Stat (&st, STATFLAG_NONAME)) || FAILED (GetHGlobalFromStream (mem.p, &g)))
		return false;
	const void* adat = GlobalLock (g);
	if (adat == nullptr)
		return false;
	ki.assign ((const char*) adat, (size_t) st.cbSize.QuadPart);
	GlobalUnlock (g);
	return !ki.empty ();
}

GS::UniString Foto (const GS::UniString& param)
{
	const std::string s = Utf8 (param);
	if (s.empty ()) {
		std::string ki;
		for (const std::wstring& u : Valaszt (L"JPG, PNG\0*.jpg;*.jpeg;*.png\0\0", true)) {
			if (Engedett (u, false))
				ki += (ki.empty () ? "" : "\n") + Utf8 (u);
		}
		return ki.empty () ? GS::UniString ("#megse") : Uni (ki);
	}
	const size_t j = s.find ('|');
	const std::wstring ut = j == std::string::npos ? std::wstring () : Szeles (s.substr (j + 1));
	if (!Engedett (ut, false))
		return GS::UniString ("#hibas");
	std::string jpg;
	UINT w = 0, h = 0;
	if (!Jpeg (ut, 0, 0, 0, 0, (UINT) std::min (4000, std::max (100, std::atoi (s.c_str ()))), jpg, w, h))
		return GS::UniString (GetFileAttributesW (ut.c_str ()) == INVALID_FILE_ATTRIBUTES ? "#fajl_nincs" : "#fajl_olvasas");
	return Uni (std::to_string (w) + "|" + std::to_string (h) + "\n" + Base64 (jpg));
}

// --- Ortofotó: világfájl (TFW, JGW, PGW) vagy GeoTIFF ----------------------------------------------------------------------

static bool Vilagfajl (const std::wstring& ut, double t[6])
{
	const std::wstring alap = ut.substr (0, ut.rfind (L'.')), k = Kiterjesztes (ut);
	const std::wstring rovid = k[0] == L't' ? L"tfw" : k[0] == L'j' ? L"jgw" : L"pgw";
	for (const std::wstring& u : { alap + L"." + rovid, alap + L"." + k + L"w", alap + L".wld", ut + L"w" }) {
		std::string s;
		if (!Olvas (u, s, 4096) || s.empty ())
			continue;
		std::replace (s.begin (), s.end (), ',', '.');
		const char* p = s.c_str ();
		int n = 0;
		for (; n < 6; ++n) {
			char* veg = nullptr;
			t[n] = std::strtod (p, &veg);
			if (veg == p)
				break;
			p = veg;
		}
		if (n == 6)
			return true;
	}
	return false;
}

static bool GeoTiff (const std::wstring& ut, double t[6])
{
	FILE* f = nullptr;
	if (_wfopen_s (&f, ut.c_str (), L"rb") != 0 || f == nullptr)
		return false;
	bool nagy = false;
	auto Olv = [&] (unsigned long long hol, void* cel, size_t n) { return _fseeki64 (f, (long long) hol, SEEK_SET) == 0 && fread (cel, 1, n, f) == n; };
	auto Sz = [&] (const unsigned char* p, int n) { unsigned long long v = 0; for (int i = 0; i < n; ++i) v = (v << 8) | p[nagy ? i : n - 1 - i]; return v; };
	auto Db = [&] (const unsigned char* p) { const unsigned long long v = Sz (p, 8); double d; std::memcpy (&d, &v, 8); return d; };
	unsigned char fej[8];
	double lep[3] = {}, kot[6] = {};
	bool vanLep = false, vanKot = false;
	if (Olv (0, fej, 8) && ((fej[0] == 'I' && fej[1] == 'I') || (fej[0] == 'M' && fej[1] == 'M'))) {
		nagy = fej[0] == 'M';
		if (Sz (fej + 2, 2) == 42) {
			const unsigned long long ifd = Sz (fej + 4, 4);
			unsigned char c[2];
			const int n = Olv (ifd, c, 2) ? (int) Sz (c, 2) : 0;
			for (int i = 0; i < n && i < 500; ++i) {
				unsigned char e[12];
				if (!Olv (ifd + 2 + 12ull * i, e, 12))
					break;
				const unsigned long long cimke = Sz (e, 2), db = Sz (e + 4, 4), hol = Sz (e + 8, 4);
				unsigned char d[48];
				if (cimke == 33550 && db >= 2 && Olv (hol, d, 16)) {
					lep[0] = Db (d);
					lep[1] = Db (d + 8);
					vanLep = true;
				} else if (cimke == 33922 && db >= 6 && Olv (hol, d, 48)) {
					for (int j = 0; j < 6; ++j)
						kot[j] = Db (d + 8 * j);
					vanKot = true;
				}
			}
		}
	}
	fclose (f);
	if (!vanLep || !vanKot)
		return false;
	t[0] = lep[0];
	t[1] = t[2] = 0.0;
	t[3] = -lep[1];
	t[4] = kot[3] - kot[0] * lep[0] + lep[0] / 2.0;		// a kötőpont a képpont sarka, a világfájl a közepét adja
	t[5] = kot[4] + kot[1] * lep[1] - lep[1] / 2.0;
	return true;
}

GS::UniString Orto (const GS::UniString& param)
{
	const std::string s = Utf8 (param);
	if (s.rfind ("kivag|", 0) == 0) {
		int v[5] = {};
		const char* p = s.c_str () + 6;
		for (int& x : v) {
			x = std::atoi (p);
			p = std::strchr (p, '|');
			if (p == nullptr)
				return GS::UniString ("#hibas");
			++p;
		}
		const std::wstring ut = Szeles (p);
		std::string jpg;
		UINT w = 0, h = 0;
		if (!Engedett (ut, true) || v[2] < 2 || v[3] < 2 || !Jpeg (ut, v[0], v[1], v[2], v[3], (UINT) std::min (3000, std::max (50, v[4])), jpg, w, h))
			return GS::UniString ("#fajl_olvasas");
		return Uni (Base64 (jpg));
	}
	std::wstring ut;
	if (s.rfind ("info|", 0) == 0)
		ut = Szeles (s.substr (5));
	else {
		const std::vector<std::wstring> l = Valaszt (L"TIF, JPG, PNG\0*.tif;*.tiff;*.jpg;*.jpeg;*.png\0\0", false);
		if (l.empty ())
			return GS::UniString ("#megse");
		ut = l[0];
	}
	if (!Engedett (ut, true))
		return GS::UniString ("#hibas");
	if (GetFileAttributesW (ut.c_str ()) == INVALID_FILE_ATTRIBUTES)
		return GS::UniString ("#fajl_nincs");
	double t[6] = {};
	if (!Vilagfajl (ut, t) && !(Kiterjesztes (ut)[0] == L't' && GeoTiff (ut, t)))
		return GS::UniString ("#nincs_illesztes");
	UINT w = 0, h = 0;
	{
		ComInit init;
		Com<IWICImagingFactory> gyar;
		Com<IWICBitmapDecoder> olv;
		Com<IWICBitmapFrameDecode> kocka;
		if (!Megnyit (ut, gyar, olv, kocka, w, h))
			return GS::UniString ("#fajl_olvasas");
	}
	char buf[400];
	std::snprintf (buf, sizeof (buf), "\n%u|%u|%.10g|%.10g|%.10g|%.10g|%.4f|%.4f", w, h, t[0], t[1], t[2], t[3], t[4], t[5]);
	return Uni (Utf8 (ut) + buf);
}

// --- Térképcsempe --------------------------------------------------------------------------------------------------------

GS::UniString Csempe (const GS::UniString& param)
{
	const std::string s = Utf8 (param);
	int z = 0, x = 0, y = 0;
	if (sscanf_s (s.c_str (), "%d|%d|%d", &z, &x, &y) != 3 || z < 5 || z > 19 || x < 0 || y < 0 || x >= (1 << z) || y >= (1 << z))
		return GS::UniString ("#hibas");
	wchar_t app[MAX_PATH] = {};
	GetEnvironmentVariableW (L"APPDATA", app, MAX_PATH);
	std::wstring mappa = std::wstring (app) + L"\\PHN Asszisztens";
	CreateDirectoryW (mappa.c_str (), nullptr);
	mappa += L"\\terkep";
	CreateDirectoryW (mappa.c_str (), nullptr);
	const std::wstring ut = mappa + L"\\" + std::to_wstring (z) + L"_" + std::to_wstring (x) + L"_" + std::to_wstring (y) + L".png";
	std::string png;
	WIN32_FILE_ATTRIBUTE_DATA info = {};
	if (GetFileAttributesExW (ut.c_str (), GetFileExInfoStandard, &info)) {
		FILETIME most;
		GetSystemTimeAsFileTime (&most);
		const ULONGLONG a = ((ULONGLONG) most.dwHighDateTime << 32) | most.dwLowDateTime, b = ((ULONGLONG) info.ftLastWriteTime.dwHighDateTime << 32) | info.ftLastWriteTime.dwLowDateTime;
		if (a - b < 7ull * 24 * 3600 * 10000000 && Olvas (ut, png, 4000000) && png.size () > 60)
			return Uni (Base64 (png));
	}
	png.clear ();
	// a szolgáltató szabálya: beazonosítható program és elérhetőség a kérésben
	const wchar_t* nev = L"PHN-Asszisztens/0.23 (Archicad add-on; +https://phnavitas.hu)";
	DWORD statusz = 0;
	HINTERNET mk = WinHttpOpen (nev, WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY, WINHTTP_NO_PROXY_NAME, WINHTTP_NO_PROXY_BYPASS, 0);
	if (mk == nullptr)
		mk = WinHttpOpen (nev, WINHTTP_ACCESS_TYPE_DEFAULT_PROXY, WINHTTP_NO_PROXY_NAME, WINHTTP_NO_PROXY_BYPASS, 0);
	if (mk == nullptr)
		return GS::UniString ("#nem_elerheto");
	WinHttpSetTimeouts (mk, 5000, 5000, 5000, 10000);
	HINTERNET kapcs = WinHttpConnect (mk, L"tile.openstreetmap.org", INTERNET_DEFAULT_HTTPS_PORT, 0);
	const std::wstring cim = L"/" + std::to_wstring (z) + L"/" + std::to_wstring (x) + L"/" + std::to_wstring (y) + L".png";
	HINTERNET keres = kapcs ? WinHttpOpenRequest (kapcs, L"GET", cim.c_str (), nullptr, WINHTTP_NO_REFERER, WINHTTP_DEFAULT_ACCEPT_TYPES, WINHTTP_FLAG_SECURE) : nullptr;
	if (keres != nullptr) {
		if (WinHttpSendRequest (keres, WINHTTP_NO_ADDITIONAL_HEADERS, 0, WINHTTP_NO_REQUEST_DATA, 0, 0, 0) && WinHttpReceiveResponse (keres, nullptr)) {
			DWORD m = sizeof (statusz), van = 0;
			WinHttpQueryHeaders (keres, WINHTTP_QUERY_STATUS_CODE | WINHTTP_QUERY_FLAG_NUMBER, WINHTTP_HEADER_NAME_BY_INDEX, &statusz, &m, WINHTTP_NO_HEADER_INDEX);
			while (png.size () < 4000000 && WinHttpQueryDataAvailable (keres, &van) && van > 0) {
				std::string darab (van, '\0');
				DWORD olv = 0;
				if (!WinHttpReadData (keres, &darab[0], van, &olv) || olv == 0)
					break;
				png.append (darab, 0, olv);
			}
		}
		WinHttpCloseHandle (keres);
	}
	if (kapcs != nullptr)
		WinHttpCloseHandle (kapcs);
	WinHttpCloseHandle (mk);
	if (statusz != 200 || png.size () < 60 || png.compare (1, 3, "PNG") != 0)
		return GS::UniString ("#nem_elerheto");
	FILE* f = nullptr;
	if (_wfopen_s (&f, ut.c_str (), L"wb") == 0 && f != nullptr) {
		fwrite (png.data (), 1, png.size (), f);
		fclose (f);
	}
	return Uni (Base64 (png));
}

}
