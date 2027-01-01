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

- Összecsukás: a paletta fejlécében a nyíl; ekkor csak a mérés jelzője, a mai idő és a projekt látszik.

## Műleírás-szerkesztő (0.13.0)

- Menü: Ablak → Paletták → **PHN Műleírás**, vagy a palettáról.
- `RFIX/Images/MuleirasSablon.js`: fejezetek, sablonszövegek, jogszabályi listák (281/2024. 1. és 3. melléklet, MÉK szabályzat, 245/2006. 1. melléklet).
- Projekt adatlap: a Projektinfó csoportosítva (`ADATLAP` a MuleirasSablon.js-ben), a „Mentés a Projektinfóba” visszaír. A mezőket kulcs vagy megnevezés azonosítja: az egyedi mezőket ne nevezd át az Archicadben.
- Projektadatok a Tervlogból: `bovitmeny('projekt_adatok')`; csak a kitöltött és eltérő mezőket kínálja, üreset nem ír. A régebbi kiszolgáló „Ismeretlen művelet” válasza esetén csak a tervezők jönnek át.
- Átvétel az Architoolsból: a szerkesztő közvetlenül, a felhasználó saját belépésével olvas (REST, `projektek`, `module_mek_program`, `module_csapadekviz`, `module_geotechnika`); nem ír, jelszót nem tárol, a jegy csak a memóriában van.
- Szöveges rétegrend: egy szövegben („30 cm<tab>anyag”) vagy két egymás melletti hasábban (vastagság | rétegnév), külön jellel és címmel. A „Műleírás” nevű munkalap kimarad, ha máshol is van rétegrend; a fejezetben átállítható.
- Szakági tervezők listája: gépenként a `muleiras_sablonok.json` `tervezok` tömbjében, összekötve a Tervlog `bovitmeny('szakagak')` műveletéből is; az onnan jövő lista csak a memóriában van (leírás: Tervlog tároló, `docs/phn-asszisztens-api.md` 3/b.).
- Rétegrendek: a tervlapra tett szövegekből (`rszovegek`, értelmezés: `SzovegRetegrendek`), ennek híján a modell réteges szerkezeteiből; választható.
- `RFIX/Images/MuleirasSzabaly.js`: automatikus döntések (rendeltetés, egységszám, eljárás, szakkérdések, parkolás, építményérték) és jogszabályi vizsgálatok (TÉKA, 281/2024., 282/2024., 245/2006., OTSZ). A parkolószámok a `PARK` táblában vannak; TÉKA-módosításkor ezt kell cserélni.
- `RFIX/Images/Muleiras.js`: szerkesztő, ellenőrzés, Word- és PDF-kimenet. `Src/Muleiras.cpp`: adatok a modellből, tárolás a .pln-ben.
- Külső könyvtárak (MIT): [docx](https://github.com/dolanmiu/docx) 9.19.0, [pdfmake](https://github.com/bpampuch/pdfmake) 0.3.16. Licencek: `licencek/`.

## Tervellenőrzés (0.14.0)

- `Src/Terv.cpp`: a modell mértani adatai JSON-ban (`MLE.GeometriaResz`, 120 ms-os adagokban, 3D-átalakítás csak a felismert tárgyaknál), és a talált elemek kijelölése (`MLE.Mutat`). A modellt nem módosítja.
- `RFIX/Images/TervellLista.js`: a 301 tételes szabálylista. Az `all` mező a szöveg állapota: „Kivonatból” és „Pótolandó” szabálynál az eltérés csak tisztázandó.
- `RFIX/Images/MuleirasTervell.js`: a vizsgálat és a felület. Első kör: F05–F07, F19, H20, I03–I05, I07, I08, I13, I15, I24, I25, J17, K01, K03, K09, K10, K22, K32, valamint a meglévő `Vizsgalatok ()`.
- A kézi döntések a dokumentumban (`doc.tervell`), a mért értékhez kötve.

Az ablak fülei: Projekt (adatlap, döntések, tervezők, Architools), Műleírás (fejezetek, stílus), Ellenőrzés (műleírás és jogszabály, tervek a modellből). A felosztás a `FULEK` a Muleiras.js-ben.

## Tervlapok ellenőrzése (0.15.0)

- Forrás: MÉK, A tervdokumentációk tartalmi és formai követelményei I., hatályos 2025. június 1-től (https://mek.hu/id-48415). VI. fejezet engedélyezési, VII. fejezet kiviteli tervek.
- `Src/Rajz.cpp`: a kiválasztott mappa lapjai, a mesterlap szövegei, a rajzok és a mögöttük álló nézetek tartalma (`MLE.Rajzlapok`), a nézet fóliakombinációja szerint szűrve. Csak olvas.
- `RFIX/Images/MuleirasRajz.js`: a követelmények (`RJ_SZABALY`, `RjLeptek`) és a felület. Vizsgálat nélküli tétel = „Szemmel nézd meg”. Az elfogadások a dokumentumban (`doc.rajz.ok`), a megállapítás szövegéhez kötve.

## Felismerés (0.15.3)

- Helyiségnév: `Kn ()` feloldja a rövidítéseket (`ROVID`: KÖZL., TÁR., HÁZT. H., ÉTK.). Minden névvizsgálat ezt használja, ne a nyers nevet.
- Férőhely: tárgy vagy 40 m² alatti „parkoló” zóna. Kerékpár: kerékpár-tárgyak darabszáma.
- Tervpecsét: a mesterlapra rajzként tett munkalap szövegei is számítanak (`mester.rajzok`). A „#…” és az „1:###” kitöltetlen automatikus szöveg, a lapon megjelenik.
- A tervlap többi rajza (jelmagyarázat, rétegrend, műleírás-részlet) is beleszámít a keresésbe. Az északjel lehet felirat-elem.
- Metszeten és homlokzaton a magassági kóta méretvonal (`APIApp_Elev`).
- Segédlapokon (`RJ_SEGED`: számítás, fotó, hirdetményi, átnézeti stb.) csak a megszakadt hivatkozást nézi.
- Felszíni parkoló: a tervlapra tett helyszínrajz-munkalap darabszámos feliratai („4db parkoló”) vagy parkolótárgyai (`modell.helyszin`, `FelsziniPark ()`). A modellbeli helyekhez adódik. A „lehetőség” feliratú helyek jelzést kapnak, ha csak velük jön ki a szükséges szám.

## Fejezeten belüli oldaltörés (0.15.5)

- `doc.stilus.egyben`: a PDF két menetben készül. Az elsőben minden fejezet új lapon van, a `veg-…` jelölőkből kiderül a hossza; a másodikban az a fejezet kap oldaltörést, amelyik különben több lapra kerülne.
- Wordben az egy oldalra elférő fejezet bekezdései `keepNext` láncot kapnak, a hosszabbak nem.

## A tervellenőrzés javítása valódi terven (0.16.0)

- **Korlát (I24, I15, I25):** csak járható (zónás vagy ajtóval megközelített) födémszélt néz. Fal, oszlop, függönyfal mellett nem kell korlát; a legalsó szint belső tereit kihagyja. A mélység a perem előtt 0,5 m-re lévő legmagasabb síkig tart: födém, lépcső, terepmodell. A ±0,00-t a szintkóták és a burkolatok különbségéből állapítja meg (`KotaNulla`), és a 3 m-en belüli szabadtéri kótával összeveti a terepet.
- **Ellenpróba:** ha a próbaadatból kivesszük a korlátokat, a teraszok, erkélyek szélét jeleznie kell. A 0 találat önmagában nem bizonyíték.
- **Lépcső:** a fokszélesség az Archicad saját `treadDepth` értéke, nem a járóvonalból számolt.
- **Ajtó:** a szabad nyílást és a szárnyakat a könyvtári elem paraméterei adják (`ac_egress_*`, `ac_leaf_width`, `gs_SecondLeaf_w`).
- **Üveg:** a könyvtári elem `gs_list_glassarea` értéke, ennek hiányában a tok és a szárny nélküli méret. A 114. § „bevilágító felületet” ír, ezért ha csak a névleges méret elég, az eredmény tisztázandó.
- **Belmagasság:** a burkolat teteje és a fölötte lévő födém alja között mér (`ValodiMag`), a zónába írt eltérő magasságot külön jelzi.
- **Kisméretű parkoló (F07):** méret, 20%-os keret a tárolóban lévő helyekre, felszínen nem lehet.
- Az azonos eltérés szintenként egy sor (`TvOsszevon`).
- **`MuleirasJog.js`:** a hivatkozások a Nemzeti Jogszabálytárat nyitják a megfelelő §-nál, kijelöléssel (`#SZ91@BE1:~:text=…`). A `JOG_RESZ` a részek első és utolsó szavait tárolja; jogszabály-módosítás után frissíteni kell. Megnyitás: `MLE.Megnyit`, csak njt.jog.gov.hu és mek.hu.
- A „Mutasd” az elem köré tágasabb nézetet állít (`ACAPI_View_SetZoom`).
- A JS-fájlok közös névtéren vannak: új függvény neve előtt nézd meg, nincs-e már ilyen.
- 0.17.0: a palettán (nyitóoldal) saját Ellenőrzés fül nyitja a három vizsgálatot; `NezetMegnyitasa` → `KertNezet`. A kétméretes vizsgálatnál (ajtó, WC, helyiség, garázs, parkoló) külön sorban, színnel látszik, melyik méret kevés és mennyivel (`MeretBaj`).

## Tereprendezés (0.18.0)

- `MuleirasTerep.js`, nézet: Projekt / Tereprendezés. Adat: `GeometriaResz` `terepmind` kulcs (minden terepháló, rejtett fólián is; `p3` kontúr, `ly3` lyukak, `gl` törésvonalak, z-vel).
- **Szerepek:** fóliánként meglévő, tervezett vagy nem számít (`TrForrasok`). A tervtől távol álló másolatot (meglévő állapot arrébb rajzolva) az azonos hálókból felismeri és a tervre tolja (`TrHelyszinek`).
- **Számítás:** Delaunay-háromszögelés kötött élekkel (`TrHaromszog`, `TrKotott`), majd kb. 60 000 cellás rács (`TrSzamol`). Az épület az alaplemezek kontúrja, külön sorban. A kültéri burkolatfödémek a tervezett terephez tartoznak.
- **Ellenőrzés:** kézzel számolható terepek (ferde sík, gúla, árok) és az Archicad `General_NetVolume` értéke; a nagy hálókon 0,1% körüli az eltérés. Módosítás után mindkettőt futtasd újra.
- **Kimenet:** A3-as PDF valódi méretarányban (`TrPdf`), „Tereprendezés” fejezet (`TrBlokkok`), kitermelt föld az ásványi nyersanyag fejezetbe. Az eredmény a `doc.tereprend.er`-ben marad.
- Nincs benne: munkagödör rézsűje, burkolat alatti tükör, lazulás, vízelvezetés.

## Tereprendezési rajz az Archicadben (0.19.0)

- `Src/TerepRajz.cpp` (`MLE.TerepRajz`), adat: `TrRajzAdat`. Független „Tereprendezés” munkalapra rajzol, a modell koordinátáin; alatta a metszetek, jobbra a jelmagyarázat és a földtömeg.
- **Biztonság:** csak akkor ír, ha az aktuális adatbázis bizonyítottan a saját munkalap (`EzAzAktualis`). Frissítéskor csak a `PHN-TEREP` felhasználói adattal jelölt elemeket cseréli (0.19.0-ban elemazonosító volt, de vonalnak és szövegnek nincs olyan), a kézzel odarajzolt elemek megmaradnak. Az elemek egy visszavonható lépésben készülnek; a munkalap létrehozása az API szerint nem vonható vissza.
- A munkalapot a `doc.tereprend.lap` azonosítja; ha törölték, új készül.
- Új attribútumot nem hoz létre: a legközelebbi tollat, a tömör kitöltést (RGB-felülírással) és a helyszínrajzi feliratozás fóliáját használja.
- A színes foltok (`TrFoltok`) a rácsból készülnek, a közös határ egyszer egyszerűsödik, így nincs hézag és átfedés. 0,5 m² alatti folt a szomszédjába olvad.
- 0.19.1: két ábrázolás (`TrStilus`): műszaki (alapértelmezett, fekete-fehér, vonalkázott bevágás és feltöltés, pontonként tervezett, (meglévő), különbség) és színes. A műszaki kép és a munkalap ugyanabból a `TrRajzAdat`-ból készül (`TrKirajzol`).
- 0.19.2: a terepmetszet pontos törésekkel (`TrSzelveny`), az elmetszett födémekkel és falakkal (`TrElmetszett`) készül; a tervezett tereppel egy szinten lévő terasz alatt feltöltéssel számol (`terasz: 'ures'` kikapcsolja), az erkély alatt nem.
- 0.19.3: a metszetben az elmetszett épület halvány folt, egyetlen közös, vékony kontúrral (`TrEgyesit`); az alaprajz méretláncokkal (`TrMeretek`): tereplépcsők, az alaplemez törései (`TrToresek`), teljes méret, az épület fő irányában.
- 0.19.4: a tereprendezési terv PDF egy lapon hozza az alaprajzot, a metszeteket és az adatokat; A3, vagy ha a léptékben nem fér ki, 594 × 297-es csík, illetve A2.
- 0.20.0: **Automatikus tervek** fül (`MuleirasAuto.js`): Kitűzés, Terület és beépítés, Földkiemelés, és ide került a Tereprendezés. Egy terv = egy `AV_TERV[id]` bejegyzés (`szamol`, `beall`, `gombok`); a képernyőkép, a PDF-lap (`AvPdf`) és a munkalap (`AvRajzol`, `Src/TerepRajz.cpp`) ugyanabból a vektoros rajzból (`AvTabla`) készül. Az eredmény képei nem kerülnek a mentett fájlba, csak a beállítások (`doc.auto`).
  - Új modelllista: `hatarok` (`Src/Terv.cpp`, `HatarFolia`): a „telek”, „beépít”, „építési hely”, „zöldfel” szót tartalmazó nevű fóliák 2D vonalai és kitöltései, rejtett fóliáról is, valamint az északi irány.
  - `AvTomeg`: hézagos falakból és zónákból pontos körvonal (rácson zár, majd a valódi síkokra illeszt vissza); `AvGyuruk`: pontosan illeszkedő lemezek egyesített határa.
  - `AvEov`: két telekpontból EOV-illesztés, nyújtás nélkül. `AvGodor`: munkagödör felülete munkatérrel és rézsűvel.
- 0.20.1: a terepszint alatti beépítés előírása alapból csak az épületen túlnyúló részre vonatkozik, ha kisebb a terepszint felettinél (`AlattMod`, átállítható); a műleírás táblázata és a hibalista is ezt követi.
- 0.20.2: a falak találkozásánál hiányzó sarok kitöltve (`AvSarok`); a loggia a beépített területben benne van, a szintterületben nincs; erkély 2,00 m-ig, előtető és eresz 1,50 m-ig nem számít (`AvKiallo`); a mélygarázs terepből 1,00 m-nél jobban kiemelkedő, túlnyúló része beszámít (`AvKiemelt`, kikapcsolható).
- 0.20.3: Zöldfelület nézet (`AV_TERV.zold`): a talajon a földszint körvonalán kívüli felület és az épület zöldtetői két külön rétegben (`AvZoldRacs`), foltonként számozva, a helyszínrajz koordinátáin; a beállításai közösek a Terület és beépítés nézettel (`beallTerv`).
- 0.20.4: Idomtervek nézet (`AV_TERV.idom`): a beépített terület és minden szint körvonala teljes méretezéssel, bruttó és nettó területtel; a kis szintrajzok kikerültek a beépítésszámításból.
- 0.20.5: Méretarány és papírlap (A4–A0, csíklap, egyedi, fekvő vagy álló) minden automatikus terven, több lapra tördeléssel; a meglévő munkalap léptéke is követi.
- 0.21.0: Geodézia nézet: a földmérő és az e-közmű DXF-je EOV-ból a terv rendszerébe forgatva, telek azonosítása, jóváhagyás, zárolt munkalap, helyszínrajz visszaírása EOV-ba (DXF).
- 0.21.1: A helyrajzi számot és a szomszédokat közvetlenül a Lechner nyilvános keresője adja, Architools-belépés nélkül.
- 0.21.2: A szomszéd helyrajzi számok lekérdezése telekoldalanként (a kereső a hosszabb vonalat visszautasítja).
- 0.22.0: Környező épületek nézet: tetőidom a geodéziai körvonalból szerkesztve (nyereg, konty, félnyereg, lapos), 3D fehér tömegek morphként a modellbe.
- 0.23.0: Tetőellenőrzés Lechner-ortofotón, hajlás tetősíkonként; Telek elhelyezkedése tervlap (térkép, saját utcafotók); Építési hely a kertekből, jóváhagyással; Helyszínrajz a kötelező tartalom listájával.
- 0.24.0: Geodézia éles állományokkal: DWG beolvasása (LibreDWG, `dwg2dxf` mappa a bővítmény mellett), több földrészlet egyesítése és keresése a modell telkéhez, rétegnevek felismerése (M-, GEOD_, földhivatali, e-közmű), bemért eresz és gerinc szerinti tető, bontandó épületek, a modell terepe a felméréshez mérve; Közművek terv: mi esik az épület alá.
- 0.25.0: Közművek: ütközések súly szerint (épület, pince, munkagödör, biztonsági övezet, telken maradó vezeték, fák, takarás), javasolt és térképen választható csatlakozási helyek hálózatonként, mérőhely-szimbólumok, GDL-tárgyak a modellbe (`KozmuTargyak`, „PHN Kozmu mero 1” a beágyazott könyvtárban), a jóváhagyott bekötések a helyszínrajzon és az EOV DXF-ben.
- 0.26.0: Közművek: képernyőkivágat az e-közmű közműtérképéről a telek két sarkára illesztve, méretarányosan a terv alatt; róla átrajzolt nyomvonalak az ütközésvizsgálathoz és a csatlakozási javaslathoz, adatszolgáltatás nélkül.
- 0.27.0: Közműtérkép-kivágat: magától illeszkedik a telekhatárokra, a közművek nyomvonalát a színük alapján felismeri (`MuleirasKepfel.js`); több kép, téves vonal törlése, szakágak kikapcsolása.
- 0.28.0: A geodézia a modellt magától beolvassa, és a telket a ház alá illeszti; ha nem ott van, minden rajz szól, és egy gombbal javítható (`GdEltolt`, `GdJavit`). Fóliaválasztó minden automatikus rajzhoz, a rejtett fólia is számít (`AvFoliaSzur`, `GeometriaResz` „mind”). Környező épületek: tetőforma, szintszám és hajlás gombokkal, a térképen kattintva. Közművek: a behozatal lépései a nézet tetején. A metszetek a képernyőn az alaprajz léptékében.
- 0.29.0: Több földrészlet kijelölésekor a térkép nem mozdul (`gdAll.nezet`). A 3D tömegek és a közműtárgyak fóliája választható; rejtett vagy zárolt fólia helyett az Archicad saját fóliájára kerülnek, hibaüzenet nélkül (`RetegValaszt`, `MLE.Foliak`). Környező épületek: „Beforgatás térkép szerint” (észak fent, mint a Google Térképen) és „Közelről” (`TtNezet`).
- 0.30.0: A paletta és a nagy ablak fülei azonos rendben: Projekt, Automatikus tervek, Műleírás, Ellenőrzés; az automatikus tervek három csoportban (adatok a helyszínről, telek és beépítés, föld és kitűzés), egyenként megnyithatók a palettáról.
- 0.31.0: Tömör nézetek minden fülön: egysoros fejléc (`Fejlec`), lenyílók a lényeggel a fejlécben (`Nyilo`), fő mutatók a rajz fölött (`AvMutato`), a teendő elöl, a kész összecsukva; tervellenőrzés szabályonként csoportosítva, tételenként egy sor. Javítva: azonos nevű hely két tétele közös azonosítót kapott, ezért az egyik döntése a másikra is hatott.
- 0.32.0: Tervellenőrzés téma → szabály → tétel bontásban (`TvTema`, `TvCsoport`). Lépcső: a járólapokból karok és pihenők (`LepcsoBont`); a lépcsőképlet csak a karokra, a fokszám karonként, a pihenő mérete a 90. § szerint; a belmagasság a fokok élvonalától. „Készek elrejtése” kapcsoló minden listás nézetben (`KeszKapcs`, `doc.keszRejt`).
- 0.33.0: Csarnoktervező (`MuleirasCsarnok.js`, `Src/Csarnok.cpp`): hosszból és szélességből vagy alapterületből raszter, pillérek, választható alap, váz, tetőszerkezet, héjalás, falak, felülvilágító, a rajzra kattintva kapu, ajtó, ablak, belső fal; alaprajz, alapozási terv, metszet, homlokzatok munkalapra és PDF-be; a modellben raszterelem, pillér, gerenda, lemez, fal, tető és nyílászáró a projekt profiljaiból, rétegrendjeiből, kedvenceiből, `PHN-CSARNOK` jellel, egy visszavonható lépésben. A `CnTerv` minden mérete a Racemark raktár modelljével egyezik; attribútumot nem hoz létre.
- 0.34.0: Csarnok: egyedi mezőméretek hosszában és keresztben, kihagyható pillérek kiváltó gerendával, minden pillér és a kiváltó mérete választható. Frissítéskor a kézzel módosított elem a helyén marad (elemenkénti kulcs, bélyeg és ujjlenyomat a felhasználói adatban, `Csarnok::Allapot`), a kézzel törölt nem kerül vissza; elemenként kérhető a visszaállítás. A 0.33.0-val készült elemeknek nincs ujjlenyomata, azokat az első frissítés mind lecseréli.
- 0.35.0: Csarnok: vázfajtánként statikai modell (`CnStatika`): vasbeton és fa főtartó gerincpillér nélkül egydarabos nyeregtartó vízszintes alsó síkkal, hajláshatárral, kehelyalappal. Nem nyújtható falprofilnál a legkisebb elég magas testvérprofil, vagy több sor egymáson, a tető vagy az attikalefedés vágja méretre (`CnFalMag`). A lizénák iránya a profil befoglalójából (`y0`). Lábazat monolit vagy előregyártott. Lapostető PVC, hőszigetelés, párazáró, trapézlemez rétegrenddel, amit a program egyszer létrehoz (`UjReteg`). Belső fal hosszában és szakaszonként. Nyíláskóta a falra merőleges vonallal. Paraméterváltáskor a kezelt mező a helyén marad (`CnNyugodt`).
- 0.36.0: Csarnok: több csarnok egy projektben (`CnUj`, `CnCsere`; a szerkesztett a `doc.auto.csarnok`, a többi a `doc.csarnokok`), új a meglévő mellé 10 m közzel, külön frissítés, munkalap és törlés; az elemek kulcsa elé a sorszám kerül (`2|P0h`). Lehelyezési pont: közép, sarok vagy A–1 tengelymetszet, koordinátával vagy kattintással az alaprajzon (`Csarnok::Pont`, az Archicad eseményhurkából futó saját paranccsal), iránnyal együtt is. A fal a nyújtható panelsorból (`…, 5-6 m`) választ, ahol csak a legfelső elem nyúlik.
- 0.36.1: Csarnok: 10 m fölötti falnál a „(PIR) (12cm)” panel alá-fölé nem kerülhet más színű testvérprofil.
- 0.36.2: Csarnok: az elemek nem öröklik az eszközök alapbeállításának felületfelülírását (`Felulet`); a rácsos tartó gerinc alatti oszlopa pillér, nem közel függőleges gerenda, amelyet a függőleges vágás megnyújtott.
- 0.37.0: Böngészős csarnoktervező (`Bongeszo/`): egy adatból (alapterület) kész terv, négy vázváltozat összehasonlítása, 3D nézet, IFC, PDF és tervfájl. A számítás és a rajz ugyanaz a `MuleirasCsarnok.js`; `python3 Bongeszo/epit.py` egyetlen HTML-be fűzi össze. A bővítmény Csarnok nézetében „Terv betöltése…” veszi át a tervfájlt (`CnFajlbol`); ha már van csarnok a modellben, mellé kerül.
- 0.38.0: Csarnok: nyílászáró-kiváltás zártszelvényből (`CnKivalt`): pillértől pillérig vízszintes a nyílás fölött (ablaknál alatta is), két szélén függőleges; 80 × 80, kapunál és 3 m fölött 100 × 100, választható. Merevítő mező áthelyezhető, hozzáadható, törölhető a rajzon (`CnMvKatt`, `st.mvk`); nyílásnál azon az oldalon a falrács elmarad, és a program szól.
- 0.39.0: Csarnok: acél keretsarok vágva vagy kiékelve (`CnSarkok`, `CnKeret`), kerettoldás a sarokban, a főtartón vagy a pilléren, 13,6 m fölött a főtartó több darabból; vasbeton főtartó téglalap, T vagy I keresztmetszettel (`CnVbTarto`, `CnVbEl`); panelbordák a homlokzaton (`CnBordak`), függőleges panel falvázgerendákkal (`CnFalvaz`); lemezszegések saját profilból (`CnSzegesek`). A hiányzó profilt az `UjProfil` hozza létre a projektben. Elemeknél `vag`: a vágó fölötti, `vagle`: az alatta lévő rész esik le.
- 0.40.0: Csarnok: a böngészősből átvéve a rendeltetés szerinti kezdőterv (`CnRendelt`, `CnNyilaz`), a négy váz összehasonlítása (`CnValtozatok`), a telekvizsgálat és telekhez igazítás (`CnTelek`; a bővítményben a valódi építési helyre, `CnHelyen`) és a visszavonás (`CnVissza`).
- Szabály (Balázs, 2026-12-28): amíg a külön csarnoktervező program nincs kész, minden új csarnok-funkció az Asszisztensbe is bekerül, ugyanabban a kiadásban. A számítás a közös `MuleirasCsarnok.js`-be megy, a `Bongeszo/oldal.js`-ben csak a felület, a 3D és az IFC van.
- 0.41.0: Csarnok: négy kidolgozottsági szint egy kattintásra (`CnTsz`: 1 koncepcióterv, 2 vázlatterv, 3 engedélyezési, 4 kiviteli; alapból a projekt tervfázisa szerint), a rajzok külön fájlban: `MuleirasCsarnokRajz.js`. A `CnKmTest` a keresztmetszet szerkezete feliratok nélkül, ebből nagyulnak a csomópontok is (`CnCsomLista`, `CnReszlet`, `CnKivag`). A később rajzolt tömör kitöltés eltakarja a korábbi vonalakat (`CnTakar`). A PDF-be a csarnok rajzai vonalasan kerülnek (`AvSvg`, ha a terv `vektor`). Az ereszcsatorna, a csavarok, a padló alatti rétegek és a vasalás jele csak a rajzon van, a modellben nincs.
- 0.42.0: Csarnok: statikai előméretezés (`MuleirasCsarnokStat.js`). `CnTeher` a terhek (hazai hó és rendkívüli hó, szél), `CnRudak` a síkbeli rúdszámítás, `CnKeretSzam` a keret modellje és a teherkombinációk, `CnMeretez` a legkönnyebb megfelelő szelvények, `CnEllenoriz` a kihasználtságok (`o.stat`). A `CnTerv` előbb arányokból, majd a számolt szelvényekkel (`cnAll.aj`) fut, amíg a kettő összeér; `cnAll.gyors` alatt csak arányokból. `st.mer`: 'szam' vagy 'becs'; a már modellben lévő régi csarnok becsült marad, amíg át nem állítják. A projektből hiányzó szabványos szelvény (`CnSzabvany`) a modellbe rajzoláskor saját profilként jön létre, a zártszelvény lyukkal (`ly`).
- 0.42.0: Rácsos tartó egy geometriából (`CnRacsGeo`): az öv lapjára vágott rácsrudak hézaggal, homloklemezes felső, hosszlyukas alsó bekötés, 13,6 m fölött gerinctoldás két végoszloppal; ebből készül a rajz, a részletek, a modell és a számítás.
- 0.43.0: Csarnok: a statikai számítás egy megépült acélkeretes csarnok kiviteli statikai tervéhez igazítva. Szél iránytényező nélkül, függesztett teher 0,20 kN/m²; az alakváltozásnál a csuklós talp 20%-os merevsége (`CN_TALP`); az oromfali oszlop külön szélnyomásra (a nyomott övet a panel megfogja) és szélszívásra (`CnTamLT`, EN 1993-1-1 BB.3.3), a sarokzóna szívásával. Végig egy szelvényből álló keret választható (`kprof: 'egy'`). Az alap külpontossága számolt (`CnAlKi`, `o.am[2]`); 2 m-nél mélyebb tömbnél a passzív földnyomás fele is számít (`CnTomb`: vasalatlan). Hegesztett vágott keretsarok belső gerinc- és övlemezzel, bordákkal (`BL…w/o/p/g`), csuklós talp két csavarral a tengelyben.
- 0.44.0: tűzvédelmi műszaki leírás készítő (Automatikus tervek → Tűzvédelem, és a Csarnok saját Tűzvédelem nézete). Bármilyen rendeltetésre és tárolt árura, a helyiségekből vagy kézi adatból: kockázati egységek és osztály, tűzállóság, tűzszakasz, tűztávolság, kiürítés, füstelvezetés, oltóvíz, tűzjelző és oltóberendezés, jogszabályi hellyel; PDF, másolás, beírás a műleírásba. A csarnoknál tűzvédelmi alaprajz a leghosszabb kiürítési úttal, hiányzó kijáratok beszúrása. A kockázati osztály becslése a hatályos OTSZ (2025. 09. 23.) szerint.
- 0.45.0: Csarnok rajzai: az alaprajzon mind a négy oldalon bentről kifelé nyílások, falak és helyiségek, raszter, épülettörés, teljes méret (`CnKotaSorok`; az üres vagy ismétlődő sor elmarad), kiviteli terven belső méretek is (`CnBelsoKota`: helyiségek, pillérek és szabad közök, belső falak nyílásai). A csomóponti részletek méretezve, mm-ben (`CnReszMeret`, `CnReszLanc`). Tűzvédelmi leírás a szakértői leírások felépítésével: megközelítés, tűztávolság, osztály indoklása szempontonként, homlokzati tűzterjedés, kiürítési út kijáratonként és szélesség, felvonó, fűtés, robbanás elleni védelem, biztonsági jelek, beavatkozás, nyilatkozat.
- 0.46.0: csarnok: magasabb vagy daruzott rész raszterenként, megadott belmagassággal és híddaruval (1–32 t); váz, lépcsőfal, tető, vízelvezetés, statika (daruteher, hófelhalmozódás), rajzok, IFC és modell követi
- 0.47.0: Csarnok → Gépész-villamos nézet (`MuleirasCsarnokGep.js`): hőigény, fűtési módok összevetése, szellőzés, világítás kiosztása, villamos fogyasztók és egyvonalas főelosztó, napelem modulkiosztás, csapadékvíz; rajzok a tervlapra, leírás PDF-be és a műleírásba (`{gepesz_csarnok}`, `{villany_csarnok}`), a berendezések kapcsolóval a modellbe és az IFC-be (CS-G… azonosítók, gépészeti fólia)
- 0.48.0: feltételezett adatra nincs „megfelel”: a Tűzvédelem a hiányzó alapadatot bekéri, a feltételezettet kiírja és egy kattintással megerősíthető; ellentmondó lakásszám jelzése; a Döntések és az Ellenőrzés közös kérdéslistája; zóna nélküli modellnél egy összevont sor; üres rajz jelzése. Csarnok: új alapértékek (14 cm tetőpanel, 8° hajlás, vegyes áru, menekülő ajtók), 60–30 000 m²; a korábbi tervek (`av2` = 0) nem változnak
- 0.49.0: Csarnok (`MuleirasCsarnokFust.js`): 1200 m² felett automatikus hő- és füstelvezetés (füstszakaszok raszterre, elvezetők mérete és száma, légpótló zsaluk, számítás a tűzvédelmi leírásban), fali tűzcsapok a tömlő tényleges útjával, feltételezett polcrendszerrel; lábazatos, keretes felülvilágító megadható mérettel, 10 cm-re kerekítve húzható; a megszakított szelemenek kiváltóval. Korábbi tervnél csak ajánlja (`st.fe`).
- 0.50.0: Csarnok (`MuleirasCsarnokSzoc.js`): öltözőblokk férfi és női létszámból (három sablon, négy sarok, öltöző, zuhanyzó, WC, étkező, takarítószer, akadálymentes WC, bejárati előtér; a darabszámok a TÉKA 122. § szerint), 1:50-es részletrajzzal és helyiséglistával; előtetők bejárat, ajtó, kapu fölé; víz, csatorna, oltóvíz, csapadék rajza és méretezése a Gépész-villamos nézetben; `{szocialis_csarnok}` helyőrző.
- 0.51.0: Csarnok (`MuleirasCsarnokLak.js`): kiviteli szinten konszignáció az irodai sablon soraival, alaprajzi és homlokzati nézettel (homlokzati nyílászárók, felülvilágítók és füstelvezetők, beltéri ajtók, lakatosszerkezetek tömeggel), A/4-es blokkokban; javasolt, áthelyezhető, törölhető lakatos elemek (hátvédős hágcsó, lábtörlő, gyalogosvédő korlát, pillérvédő keret, kapuvédő oszlop) a modellben, alaprajzon, homlokzaton (`st.lk`, `st.lkk`).
- 0.52.0: Tervlapok (`MuleirasTervlap.js`, `Src/Tervlap.cpp`): egy kattintással a tervfázis rajzai, táblázatai a lehető legkisebb lapokra osztva (A/4, A/3, tekercs 5 cm-re kerekített hosszal), a projekt mesterlapjainak pecséten kívüli részére; laponként külön munkalap, nézet, tervlap, a fázis alcsoportjában saját előtaggal (KT-É-CS-01…). Meglévő saját vagy üres, azonos nevű tervlapot használ, idegen rajzhoz nem nyúl. A csarnok PDF-je laponként a valódi méretben. Homlokzaton a hágcsó és az előtető oldalnézete; javítva a szociális blokk hibája, ha a belső fal profil.
- 0.53.0: Csarnok: becsült építési költség munkanemenként az ELBA áraival, élő kapcsolattal; ami az ELBA-ban nem árazható, mennyiséggel külön látszik.
- 0.54.0: Csarnok: füstkötényfal a füstszakaszok határán (fix vagy mobil), modellben, rajzon, konszignációban, tűzvédelmi leírásban; a becsült ár csak az éles ELBA-ból jön.
- 0.54.1: Tűzvédelem: a füstelvezetés, légpótlás és füstkötény minden megállapítása pontos OTSZ- és TvMI-pontra hivatkozik.
- 0.55.0: Csarnok: az ELBA-ár pluginkulccsal kérhető; a kulcs a gépen, titkosítva marad, a napi keretet a program kíméli.
- 0.56.0: Csarnok: átrendezett felület (balra a döntések témánként, jobbra rajz és számítás), Megjelenés csoport; javítva a keretsarok kiékelése, a rácsrudak illesztése, a vékony falból kilógó nyílászárók; az öltözőblokk falai az irodai GK-profilokból, helyiség szerint; az ELBA-árat a bővítmény az Archicad hálózatán kéri le; a böngészős oldal letölthető működő fájlként.
- 0.57.0: Csarnok: a kiürítési út a valódi alaprajzon, a belső falak, az öltözőblokk és a polcok kerülésével, kijáratonként; az Archicadben átállított kapu, ajtó, ablak méretét, helyét a terv átveszi, a kiváltó keret, a szegés és a lábazat követi; egy-egy nyílás külön is méretezhető; a takaróprofil az irodai alakkal, de fémlemezből készül, a szegés színe választható; a böngésző Kész nézetében látszanak az alapok.
- 0.57.1: Csarnok: a saját szegéses kapukedvencnél (a nevében: szegéssel) a program nem tesz a kapu köré második szegést; a mennyiségben és a rajzokon megmarad.
- 0.58.0: Csarnok: a kapu mérete az alapadatok között, kapunként is megadható; ha a tervben változik a nyílás, a kézzel módosított falat is újraépíti, a lábazat, a szegés és a keret követi; a nézetek szakágak szerint, két szinten csoportosítva.
- 0.59.0: Csarnok: a nyílásra kattintva beállító ablak (típus, méret, hely, sínvezetés, légpótlás); gyorskapu, redőnykapu, dokkolókapu kiegyenlítővel, tömítéssel, mélyebb alapozással; nyitómű-tartó gerenda a kapuk fölött; füstelvezető és légpótlás a Tűzvédelem nézetben állítható, a bekötött (RWA) kapu a konszignációs lapon is látszik.
- 0.59.1: Rajzok: a méretvonalak ferde jele az olvasási irányban emelkedik, a végein rövid merőleges határolóvonal áll; minden automatikus terven.
- 0.60.0: Csarnok: a kapu a megadott mérettel rajzolódik (a könyvtári elem számolt méretei is frissülnek), a falnyílás pontosan a szegéshez és a kerethez illeszkedik; a kiékelés valódi ék: gerinclemez és alsó öv.
- 0.60.1: A tervlapra helyezés nem áll meg a „Közben másik projekt nyílt meg” üzenettel; a csarnok tűzvédelme csak a Csarnok nézet szakágai között van, a meglévő épület tűzvédelmi leírása a Műleírás fülön.
- Böngészős tervező (2026-12-29): új 3D megjelenítés anyagmintázattal, domborulattal, nap- és égfénnyel, lágy árnyékkal; a kapuk, ajtók, ablakok részletei; az „Alapok mutatása” gomb.
- 0.60.2: Csarnok: a daruzott rész belmagassága az alapadatok között is állítható, a szakasz neve Raszter, daruzott rész. Böngészőben belső nézet: séta szemmagasságban, szabadabb kamera.
- 0.60.3: Csarnok: a konszignációk az Építész nézetek között, a csomópontok mellett.
- 0.61.0: Csarnok: az acélváz színe tíz RAL-színből választható (a modellben a projekt azonos RAL-számú felületével); böngészős 3D: mozgás közben is azonos fény, felfelé nézés, vasbeton felület, zárt kapuszekciók.
- 0.62.0: Csarnok: épület körüli járda (térkő, kulékavics, szegély; oldalanként, szakaszonként is), előtető egyenként állítható méretekkel; a PDF-tervlapokon az irodai Archicad-sablon címkéje.
- 0.63.0: Csarnok: az előtető mögé falváz-tartó kerül (két gerenda, a karoknál függőlegesekkel); az előtető felkötött vagy konzolos lehet, közösen és egyenként is.
