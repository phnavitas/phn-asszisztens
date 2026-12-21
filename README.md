# PHN Asszisztens

A PH Navitas Kft. irodai Archicad-bővítménye: dokkolható paletta, benne webes felülettel.

- Archicad 27, Windows
- Menü: **Ablak > Paletták > PHN Asszisztens**
- Munkaidőmérés (0.2): helyben, `%APPDATA%\PHN Asszisztens\munkaido.csv`; aktív = Archicad előtérben + használat az elmúlt 3 percben; Tervlog-szinkron opcionális (később)
- Kedvencek-ablak (0.3): mappafa, keresés, 2D/3D előnézet, dupla kattintásra eszköz-alapérték + eszközváltás
- Tervezett: műleírás-szerkesztő, Tervlog-szinkron

## Telepítés

1. A GitHub *Actions* (vagy *Releases*) oldaláról töltsd le a `PHN_Asszisztens-…_WIN_INT_RelWithDebInfo.zip` csomagot.
2. Csomagold ki; a benne lévő `PHN_Asszisztens.apx` fájlt másold egy állandó mappába (pl. `C:\PHN\Archicad bővítmények\`).
3. Archicad 27: **Beállítások > Bővítmény-kezelő > Hozzáadás**, válaszd ki az `.apx` fájlt, majd **Ablak > Paletták > PHN Asszisztens**.

## Fordítás

Automatikus: minden `main`-re küldés után a GitHub lefordítja (`.github/workflows/build.yml`).
Kézi: `python Tools/BuildAddOn.py --configFile config.json --acVersion 27 --package`
(Visual Studio 2019/2022 + v142 eszközkészlet kell).

Alap: Graphisoft `archicad-addon-cmake` sablon és az AC27 DevKit `Browser_Control` példája.
