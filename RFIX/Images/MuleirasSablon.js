// PHN Műleírás – fejezetek, sablonszövegek, jogszabályi listák.
// Alap: 281/2024. (IX. 30.) Korm. rendelet 1. és 3. melléklet; MÉK „A tervdokumentációk tartalmi
// és formai követelményei I.” (hatályos 2025. június 1-től) VI. fejezet; irodai Archicad-sablon szövegei.
// Szövegekben: {kulcs} = adatlap mezője, […] = kitöltendő hely, "- " = felsorolás, "Cím:" = alcím, **félkövér**.

// --- Adatlap: Projektinfóból jön, felülírható ---------------------------------------
// [kulcs, felirat, [Projektinfó-kulcs vagy megnevezés, ...], csoport]
var ADATMEZOK = [
  ['targy', 'Terv megnevezése', ['PROJECTNAME'], 'Terv'],
  ['tevekenyseg', 'Építési tevékenység', ['Építési tevékenység megnevezés'], 'Terv'],
  ['epulet', 'Épület neve', ['BUILDING_NAME'], 'Terv'],
  ['jellemzo', 'Épület jellemzője', ['BUILDING_DESCRIPTION'], 'Terv'],
  ['rendeltetes', 'Rendeltetés', ['Épület rendeltetése'], 'Terv'],
  ['egysegek', 'Önálló rendeltetési egységek száma', ['Épület rendeltetési egységeinek száma'], 'Terv'],
  ['fazis', 'Tervfázis', ['PROJECTSTATUS'], 'Terv'],
  ['munkaszam', 'Munkaszám', ['PROJECTNUMBER', 'PROJECT_CODE'], 'Terv'],
  ['etdr', 'ÉTDR azonosító', ['ÉTDR azonosító'], 'Terv'],
  ['kiadas', 'Kiadás jele', [], 'Terv'],
  ['kelt', 'Kelt', [], 'Terv'],

  ['befogado', 'Befogadóképesség (fő)', [], 'Méretezési adatok'],
  ['helyfo', 'Legnagyobb helyiség befogadóképessége (fő)', [], 'Méretezési adatok'],
  ['letszam', 'Dolgozók a legnagyobb műszakban (fő)', [], 'Méretezési adatok'],
  ['kva', 'Tervezett villamos teljesítmény (kVA)', [], 'Méretezési adatok'],

  ['cim', 'Építés helye', ['SITEFULLADDRESS'], 'Helyszín'],
  ['hrsz', 'Helyrajzi szám', ['Helyrajzi szám', 'SITE_ID'], 'Helyszín'],
  ['nullaszint', '±0,00 szint', ['Helyszín Balti feletti magassága'], 'Helyszín'],
  ['telek', 'Telek területe (m²)', ['SITEGROSSAREA'], 'Helyszín'],
  ['ovezet', 'Építési övezet', ['Építési övezet jele'], 'Helyszín'],
  ['bmod', 'Beépítési mód', ['Beépítési mód'], 'Helyszín'],
  ['e_telek', 'Előírt legkisebb telekterület (m²)', ['Kialakítható legkisebb telekterület'], 'Helyszín'],
  ['e_felett', 'Beépítés terepszint felett, max. %', ['Beépítési%_Terepszint felett'], 'Helyszín'],
  ['e_alatt', 'Beépítés terepszint alatt, max. %', ['Beépítési%_Terepszint alatt'], 'Helyszín'],
  ['e_szint', 'Szintterületi mutató, max.', ['Szintterületi mutató_ált.'], 'Helyszín'],
  ['e_zold', 'Zöldfelület, min. %', ['Zöldfelület %'], 'Helyszín'],
  ['e_mag', 'Épületmagasság, max. (m)', ['Épületmagasság'], 'Helyszín'],
  ['e_elo', 'Előkert, min. (m)', ['EK'], 'Helyszín'],
  ['e_oldal', 'Oldalkert, min. (m)', ['OK'], 'Helyszín'],
  ['e_hatso', 'Hátsókert, min. (m)', ['HK'], 'Helyszín'],

  ['epitteto', 'Építtető', ['Építtető cége', 'CLIENT_FULLNAME', 'CLIENTCOMPANY'], 'Szereplők'],
  ['epitteto_cim', 'Építtető címe', ['Építtető teljes címe', 'CLIENTFULLADDRESS'], 'Szereplők'],
  ['epitteto_email', 'Építtető e-mail', ['Építtető e-mail címe', 'CLIENTEMAIL'], 'Szereplők'],
  ['epitteto_tel', 'Építtető telefon', ['Építtető telefonszáma', 'CLIENTPHONE'], 'Szereplők'],
  ['ceg', 'Tervező cég', ['CONTACTCOMPANY'], 'Szereplők'],
  ['ceg_kamara', 'Cég kamarai száma', ['Kamarai nyilvántartási szám'], 'Szereplők'],
  ['ceg_cim', 'Cég címe', ['CONTACTFULLADDRESS'], 'Szereplők'],
  ['ceg_email', 'E-mail', ['CONTACTEMAIL'], 'Szereplők'],
  ['ceg_tel', 'Telefon', ['CONTACTPHONE'], 'Szereplők'],
  ['t_felelos', 'Felelős építész tervező', ['Felelős építész tervező neve'], 'Szereplők'],
  ['t_epitesz1', 'Építész tervező', ['Építész tervező neve_1'], 'Szereplők'],
  ['t_epitesz2', 'Építész tervező', ['Építész tervező neve_2'], 'Szereplők'],
  ['t_tarto', 'Tartószerkezeti tervező', ['Tartószerkezeti tervező neve'], 'Szereplők'],
  ['t_gepesz', 'Épületgépész tervező', ['Épületgépész tervező neve'], 'Szereplők'],
  ['t_villany', 'Épületvillamossági tervező', ['Elektromos tervező neve'], 'Szereplők'],
  ['t_tuz', 'Tűzvédelmi tervező', ['Tűzvédelmi tervező'], 'Szereplők'],
  ['t_taj', 'Tájépítész tervező', ['Tájépítész tervező'], 'Szereplők']
];

// --- Projekt adatlap: a Projektinfó érthető nevekkel, logikus sorrendben ------------------
// { cim, megj, ritka (összecsukva), mezok: [azonosító, felirat, súgó, lehetőségek] }
// azonosító = a Projektinfó kulcsa vagy megnevezése; ezzel egyezik az ADATMEZOK első azonosítója.
var ADATLAP = [
  { cim: 'Terv', mezok: [
    ['PROJECTNAME', 'Terv megnevezése', 'pl. Társasház építése'], ['Építési tevékenység megnevezés', 'Építési tevékenység', 'pl. 14 lakásos lakóépület építése'],
    ['PROJECTNUMBER', 'Munkaszám'], ['PROJECTSTATUS', 'Tervfázis', '', ['Koncepcióterv', 'Vázlatterv', 'Engedélyezési terv', 'Kiviteli terv']],
    ['Munkaközi állapot', 'Munkaközi jelzés a pecséten', '', ['MUNKAKÖZI TERV']],
    ['ÉTDR azonosító', 'ÉTDR azonosító'], ['Engedély kelte', 'Engedély kelte'], ['Engedély hatálya', 'Engedély hatálya']] },
  { cim: 'Épület', mezok: [
    ['BUILDING_NAME', 'Épület neve'], ['BUILDING_DESCRIPTION', 'Rövid jellemzés', 'pl. 66 lakásos társasház'], ['Épület rendeltetése', 'Rendeltetés', 'pl. Lakóépület'], ['Épület rendeltetési egységeinek száma', 'Önálló rendeltetési egységek száma']] },
  { cim: 'Helyszín', mezok: [
    ['SITEFULLADDRESS', 'Építés helye', 'irányítószám, település, utca, házszám'], ['Helyrajzi szám', 'Helyrajzi szám'], ['SITE_NAME', 'Helyszín rövid neve', 'a plakátra'],
    ['SITEGROSSAREA', 'Telek területe (m²)'], ['Helyszín Balti feletti magassága', '±0,00 szint', 'pl. 89,100 mBf']] },
  { cim: 'Építési övezet', megj: 'A helyi építési szabályzat előírásai.', mezok: [
    ['Építési övezet jele', 'Övezet jele'], ['Beépítési mód', 'Beépítési mód', '', [['SZ', 'SZ – szabadon álló'], ['O', 'O – oldalhatáron álló'], ['I', 'I – ikres'], ['Z', 'Z – zártsorú']]],
    ['Kialakítható legkisebb telekterület', 'Legkisebb telekterület (m²)'], ['Legkisebb telekszélesség', 'Legkisebb telekszélesség (m)'],
    ['Beépítési%_Terepszint felett', 'Beépítettség terepszint felett, legfeljebb (%)'], ['Beépítési%_Terepszint alatt', 'Beépítettség terepszint alatt, legfeljebb (%)'],
    ['Szintterületi mutató_ált.', 'Szintterületi mutató, általános (m²/m²)'], ['Szintterületi mutató_pinceszint', 'Szintterületi mutató, parkolási (m²/m²)'],
    ['Zöldfelület %', 'Zöldfelület, legalább (%)'], ['Épületmagasság', 'Épületmagasság, legfeljebb (m)'], ['EK', 'Előkert (m)'], ['OK', 'Oldalkert (m)'], ['HK', 'Hátsókert, legalább (m)']] },
  { cim: 'Különleges övezeti előírások', megj: 'Csak ha a szabályzat ilyet ad meg.', ritka: true, mezok: [
    ['ÉLP_Ut', 'Legmagasabb pont, utcai és udvari sáv, keresztszárny (m)'], ['ÉLP_Ud', 'Legmagasabb pont, udvari sáv, oldalszárny (m)'], ['UTm', 'Utcai sáv mérete (m)'],
    ['TSZ>x', 'Egyoldali távolság: telekszélesség (m)', 'pl. <16'], ['Oldaltávolság_1', 'Egyoldali távolság (m)'], ['TSZ<x', 'Kétoldali távolság: telekszélesség (m)', 'pl. >18'], ['Oldaltávolság_2', 'Kétoldali távolság (m)'], ['Re', 'Rendeltetési egységek: osztószám']] },
  { cim: 'Építtető', mezok: [
    ['Építtető cége', 'Név vagy cég'], ['Építtető teljes címe', 'Cím'], ['Építtető e-mail címe', 'E-mail'], ['Építtető telefonszáma', 'Telefon']] },
  { cim: 'Megrendelő', megj: 'A pecséten külön szerepel.', masol: ['Ugyanaz, mint az építtető', 'Építtető'], mezok: [
    ['CLIENTCOMPANY', 'Név vagy cég'], ['CLIENTFULLADDRESS', 'Cím'], ['CLIENTEMAIL', 'E-mail'], ['CLIENTPHONE', 'Telefon']] },
  { cim: 'Tervezők', megj: 'Név és jogosultsági szám.', tervezo: true, mezok: [
    ['Felelős építész tervező neve', 'Felelős építész tervező'], ['Építész tervező neve_1', 'Építész tervező'], ['Tartószerkezeti tervező neve', 'Tartószerkezet'], ['Épületgépész tervező neve', 'Épületgépészet'],
    ['Elektromos tervező neve', 'Épületvillamosság'], ['Tűzvédelmi tervező', 'Tűzvédelem'], ['Tájépítész tervező', 'Tájépítészet']] },
  { cim: 'Tervező cég és kapcsolattartó', megj: 'Állandó irodai adat, a sablonban van.', mezok: [
    ['CONTACTCOMPANY', 'Cég'], ['Kamarai nyilvántartási szám', 'Cég kamarai száma'], ['CONTACTADDRESS1', 'Irányítószám, település'], ['CONTACTADDRESS2', 'Utca, házszám'], ['CONTACTEMAIL', 'E-mail'], ['CONTACTPHONE', 'Telefon'],
    ['CONTACT_FAMILYNAME', 'Kapcsolattartó vezetékneve'], ['CONTACT_GIVENNAME', 'Kapcsolattartó utóneve'], ['CONTACT_ID', 'Kapcsolattartó azonosítója', 'pl. É 11-0000']] }
];

// Szakágak a tervezők listájához: [kulcs, felirat, felismerés a Tervlog szakág-szövegéből, Projektinfó-mezők]
var SZAKTERV = [
  ['epitesz', 'Építészet', /^(felelős )?építész/i, ['Felelős építész tervező neve', 'Építész tervező neve_1']],
  ['tarto', 'Tartószerkezet', /statik|tartó/i, ['Tartószerkezeti tervező neve']],
  ['gepesz', 'Épületgépészet', /gépész/i, ['Épületgépész tervező neve']],
  ['villamos', 'Épületvillamosság', /villam|elektr/i, ['Elektromos tervező neve']],
  ['tuz', 'Tűzvédelem', /tűzvéd/i, ['Tűzvédelmi tervező']],
  ['taj', 'Tájépítészet', /^táj|kert/i, ['Tájépítész tervező']],
  ['egyeb', 'Egyéb szakág', null, []]
];

// --- Kapcsolók: mitől függ, hogy egy fejezet kötelező -------------------------------
var KAPCSOLOK = [
  ['kozhasznalatu', 'Közhasználatú épület', 'akadálymentesítési műszaki leírás kell'],
  ['bovites', 'Meglévő épület bővítése, átalakítása', 'eredeti rendeltetés, felmérési tervek, faanyag- vagy építőanyag-szakvélemény is kellhet'],
  ['bontas', 'Bontás is van', 'bontási munkák, azbeszt ismertetése kell'],
  ['zartsoru', 'Zártsorú vagy ikres beépítés', 'csatlakozó épületek védelme, kémények, utcakép kell'],
  ['egesztermek', 'Van égéstermék-elvezetés', 'az elvezetés leírása kell'],
  ['terep', '0,5 m-nél nagyobb tereprendezés', 'tereprendezési terv kell'],
  ['zoldtan', 'Zöldfelületi tanúsítvány szükséges', 'kertépítészeti műszaki leírás és számítás kell'],
  ['kulterulet', 'Külterületi telek', 'természet- és tájvédelmi, közlekedési szakkérdést érint'],
  ['felvono', 'Személyfelvonó létesül', 'műszaki biztonsági szakkérdést érint']
];

// --- Szakkérdések: 281/2024. 3. melléklet -------------------------------------------
// [kulcs, feltétel, szakkérdés]
var SZAKKERDESEK = [
  ['regeszet', 'Nyilvántartott vagy védett régészeti lelőhely érintett', 'örökségvédelmi (régészet)'],
  ['muemlek', 'Műemléki környezet, műemléki jelentőségű terület, történeti táj vagy világörökségi terület érintett', 'örökségvédelmi (műemlék)'],
  ['termofold', 'Termőföld igénybevétele 400 m²-nél nagyobb területen (terepszint alatt vagy terepszinten)', 'talajvédelmi'],
  ['erdo', 'Erdő területén építés vagy bővítés', 'erdészeti'],
  ['allat', 'Állattartási, állat-egészségügyi, élelmiszer- vagy takarmányipari építmény', 'élelmiszerlánc-biztonsági, állategészségügyi'],
  ['munka', 'Munkahely, termelő, kereskedelmi, szolgáltató vagy raktárépület', 'népegészségügyi'],
  ['lakas25', '25-nél több lakást tartalmazó lakóépület (közös részek)', 'népegészségügyi'],
  ['kva', 'Tervezett villamos teljesítmény legalább 50 kVA', 'műszaki biztonsági'],
  ['kv', '0,4 kV-nál nagyobb feszültségű villamos berendezés érintett', 'műszaki biztonsági'],
  ['lift', 'Engedélyköteles felvonó, mozgólépcső vagy mozgójárda létesül vagy bontandó', 'műszaki biztonsági'],
  ['kozut', 'Közút vagy közforgalom elől el nem zárt magánút területén, alatt vagy felett épül', 'közlekedési'],
  ['kozut50', 'Külterületen közút tengelyétől 50 m-en, autópálya, autóút, főút tengelyétől 100 m-en belül', 'közlekedési'],
  ['kozutipari', 'Belterületen, úttal határos telken ipari, kereskedelmi, szolgáltató épület, útcsatlakozással vagy parkolóval', 'közlekedési'],
  ['viziut', 'Víziút, kikötő, átkelőhely vagy partvonal 50 m-es (robbanásveszélynél 100 m-es) körzete', 'hajózási'],
  ['hulladek', 'Hulladékgazdálkodási építmény', 'hulladékgazdálkodási'],
  ['tuzkk', 'Közepes (KK) vagy magas (MK) kockázati osztályú épület', 'tűzvédelmi'],
  ['tuzak', 'Alacsony (AK) kockázat: 6-nál több lakó- vagy üdülőegység, nevelési, oktatási, szociális rendeltetés, vagy 1000 m² feletti összes nettó alapterület', 'tűzvédelmi'],
  ['tuznak', 'Nagyon alacsony (NAK) kockázat, nem lakó: 1000 m² felett 100 m²-nél nagyobb közösségi helyiséggel, vagy 2000 m² felett', 'tűzvédelmi'],
  ['tuzallvany', 'Állvány jellegű építmény, egyidejűleg 100 főnél több személyre', 'tűzvédelmi'],
  ['vizbazis', 'Vízbázisvédelmi terület, parti sáv vagy nagyvízi meder érintett', 'vízügyi, vízvédelmi'],
  ['szennyezo', 'Szennyező anyag felszíni vagy felszín alatti vízbe, földtani közegbe kerülhet (pl. parkoló csapadékvize)', 'vízvédelmi, földtani közeg védelme'],
  ['kulterulet', 'Külterületen, vagy belterületen természeti, védett, Natura 2000 vagy barlangvédelmi területen épül', 'természet- és tájvédelmi'],
  ['zaj', 'Zaj- vagy rezgéskibocsátással üzemel (nem jegyzői hatáskör)', 'környezetvédelmi (zaj)'],
  ['levego', 'Légszennyező anyagot bocsát ki (nem járási hivatali hatáskör)', 'környezetvédelmi (levegő)'],
  ['khvr', 'A 3. melléklet 17. pontjában felsorolt létesítmény (pl. 300-nál kevesebb parkolóhelyes önálló parkoló, 5–20 járműves javító, szálláshely, élelmiszeripari üzem)', 'környezeti hatások jelentősége']
];

// --- Számított építményérték: 245/2006. (XII. 5.) Korm. rendelet 1. melléklet (ezer Ft) -----
var EGYSEGARAK = [
  ['lako', 'Lakó, üdülő, kulturális, nevelési, oktatási, hitéleti, egészségügyi, szociális, igazgatási', 600, 'm²'],
  ['ker', 'Kereskedelmi, szolgáltató, vendéglátó, szórakoztató, sport, szállás, iroda, egyéb közhasználatú', 800, 'm²'],
  ['ipar', 'Ipari', 700, 'm²'],
  ['rakt', 'Gazdasági: tárolási, raktározási, mezőgazdasági', 500, 'm²'],
  ['pince', 'Pince, mélygarázs, egyéb terepszint alatti', 400, 'm²'],
  ['egyeb', 'Egyéb helyiséget tartalmazó', 400, 'm²'],
  ['allv', 'Állványjellegű, felületben mért', 200, 'm²'],
  ['nyomv', 'Nyomvonal jellegű', 100, 'fm'],
  ['kemeny', 'Épített égéstermék-elvezető, magasles', 60, 'fm'],
  ['medence', 'Fürdőmedence', 200, 'm³'],
  ['kilato', 'Kilátó', 500, 'fm']
];

var ASVANYOK = ['Agyag', 'Iszap', 'Lösz', 'Homok', 'Kavicsos homok', 'Homokos kavics', 'Mészkő', 'Homokkő', 'Márga', 'Tőzeg', 'Tufa', 'Vulkáni kőzet', 'Pala', 'Érc'];

var FAK = [['nagy', 'Nagy lombkoronájú fa (12 m felett)', 400], ['kozepes', 'Közepes lombkoronájú fa (7,5–12 m)', 300], ['kis', 'Kis lombkoronájú fa (7,5 m-ig)', 200]];

var SZAKAGAK = [
  ['tarto', 'Tartószerkezet', 't_tarto', '281/2024. 1. m. 3.1.2', 'A tartószerkezeti rendszer, a fesztávok, a fő teherhordó elemek anyaga és építési módja: […]\nA geotechnikai adatok forrása: […]'],
  ['gepesz', 'Épületgépészet', 't_gepesz', '281/2024. 1. m. 3.1.3', 'A vízellátás, szennyvíz- és csapadékvíz-elvezetés, gázellátás, fűtés, hűtés és szellőzés rendszere: […]'],
  ['villany', 'Épületvillamosság', 't_villany', '281/2024. 1. m. 3.1.4', 'Az erős- és gyengeáramú rendszer, a villámvédelem és az érintésvédelem: […]\nTervezett teljesítmény a csatlakozási ponton: {kva} kVA'],
  ['energia', 'Épületenergetika', '', '281/2024. 1. m. 3.1.3', 'Az energetikai számítás elkészült, a 9/2023. (V. 25.) ÉKM rendelet követelményei teljesülnek.\nAz alternatív energiaellátás megvalósíthatósági elemzése: […]'],
  ['tuz', 'Tűzvédelem', 't_tuz', 'MÉK VI. 7.', 'Az épület mértékadó kockázati osztálya: {kockazat}\nTűzszakaszok, kiürítés, oltóvíz: […]'],
  ['zaj', 'Zaj- és rezgésvédelem', '', '', 'Az alkalmazott szerkezetek és anyagok megfelelnek az épület rendeltetéséhez tartozó akusztikai követelményeknek és a vonatkozó előírásoknak.']
];

// --- Sablonszövegek -------------------------------------------------------------------
var SZ_FALAZOTT = 'Alapozás:\nBeton vagy vasbeton sávalapok a tartószerkezeti terv szerint. Az alap felső része vasalt zsalukő elemekből készül. Az alapsíkot fagyhatár alatt, teherbíró, termett talajon kell felvenni.\n\nTalajnedvesség elleni szigetelés:\nModifikált bitumenes vastaglemez, 3 mm vastag, egy rétegben, lángolvasztással felületfolytonosítva.\n\nHatároló falak:\nPorotherm 30 N+F vázkerámia tégla.\n\nVálaszfalak:\n10 cm Porotherm válaszfaltégla. Az előtétfalak 5 cm-es Ytong elemekből készülnek.\n\nÁthidalók:\nA külső falak nyílásai felett kerámiapapucsos előregyártott vasbeton vagy elemmagas áthidalók, a válaszfalaknál Porotherm A-10 áthidalók készülnek, a tartószerkezeti terv szerint.\n\nKoszorú, pillérek:\nA külső és belső főfalakon vasbeton koszorú fut végig. A falazatban a tartószerkezeti terv szerint vasbeton pillérek készülnek.\n\nFödém, lépcső:\nMonolit vasbeton födém és húzott karú vasbeton lemezlépcső a tartószerkezeti terv szerint.\n\nTetőszerkezet, fedés:\n[…] fokos faszerkezetű fedélszék, I. osztályú fenyőből, égéskésleltető, gomba- és rovarkárosítás elleni kezeléssel. Fedése betoncserép, […] színben.\n\nHomlokzatképzés:\nA külső falakon 15 cm homlokzati hőszigetelés készül, rendszernek megfelelő rögzítéssel, nemesvakolattal, a homlokzaton jelölt színben. A lábazaton 15 cm formahabosított EPS hőszigetelés készül.\n\nNyílászárók:\nA homlokzati nyílászárók műanyagból készülnek (Uw = 1,15 W/m²K), 3 rétegű üvegezéssel (Ug = 0,7 W/m²K). A belső ajtók utólag beépíthető tokos faajtók.\n\nPadló, burkolatok:\nAz aljzaton 12 cm lépésálló EPS hőszigetelés és 6 cm esztrich készül. Burkolat: greslap (PEI IV.), a szobákban laminált parketta.\n\nBelső felületképzés:\nA falakon gipszes glettelés (Q2) és világos diszperziós festés készül. A konyhában 90–150 cm között, a vizes helyiségekben legalább 210 cm magasságig csempeburkolat kerül.\n\nBádogos munkák:\nPorszórt acél ereszcsatorna és ejtőcső.\n\nKültéri burkolatok:\nTérkő burkolat tömörített zúzottkő ágyazaton.';
var SZ_CSARNOK = 'Alapozás:\nVasbeton pontalapok a tartószerkezeti terv szerint.\n\nTeherhordó szerkezet:\nA csarnok acél keretállásokkal készül, […] m raszterrel. Az acélszerkezet tűzvédő bevonata: […].\n\nHatároló falak:\nFalkazetta és trapézlemez burkolat hőszigeteléssel, acélpillérekre rögzítve. A tűzszakaszhatárokon nem éghető (A1), kőzetgyapot töltetű panelek készülnek a tűzvédelmi leírásban megadott méretig. A lábazati falak monolit vasbetonból készülnek.\n\nVálaszfalak:\n10 cm Ytong válaszfalelem, a technológiai szinteken 12,5 cm vastag gipszkarton fal.\n\nTetőszerkezet:\nMagasbordás trapézlemez zárófödémen egyenes rétegrendű, nem járható lapostető, 25 cm ásványi szálas hőszigeteléssel, mechanikailag rögzített 1,5 mm PVC vízszigeteléssel, legalább 3% lejtéssel.\n\nNyílászárók, kapuk:\nHőszigetelt szekcionált acélkapuk, a dokkolóknál kiegészítő szerkezetekkel. A jelölt helyeken alumínium függönyfal készül, 3 rétegű üvegezéssel.\n\nHomlokzatképzés:\nFüggőleges irányú trapézlemez burkolat, színe: […].\n\nPadló:\n[…] cm vastag ipari padló, 2 réteg PE fólia csúsztatórétegen, tömörített zúzottkő ágyazaton. A munkahézagokat a függőleges elmozdulás ellen tüskézéssel kell kialakítani.\n\nBádogos munkák:\nPorszórt acél ereszcsatorna és ejtőcső, a csapadékvizet a telken belül szikkasztjuk.\n\nKültéri burkolatok:\nTömörített zúzottkő és CKT ágyazaton aszfalt- és térkő burkolat, az útterv szerint.';

// --- Fejezetek (sorrend: MÉK VI. fejezet 5.1 a)–i)) ------------------------------------
// kot: true = mindig, 'kapcsoló' = ha a kapcsoló be van kapcsolva, false = választható
// be: alapból benne van-e
var FEJEZETEK = [
  { id: 'cimlap', cim: 'Címlap', hely: 'eleje', tipus: 'cimlap', kot: true, be: true, jog: ['MÉK II. 1.1', 'MÉK VI. 1.3 c)'] },
  { id: 'tartalom', cim: 'Tartalomjegyzék', hely: 'eleje', tipus: 'tartalom', kot: true, be: true, jog: ['MÉK VI. 5.1 a)'] },
  { id: 'tervjegyzek', cim: 'Tervlapok jegyzéke', hely: 'eleje', tipus: 'tervjegyzek', kot: true, be: true, jog: ['MÉK VI. 5.1 a)', '281/2024. 1. m. 3.2'] },
  { id: 'alairo', cim: 'Aláírólap', hely: 'eleje', tipus: 'alairo', kot: true, be: false, jog: ['281/2024. 1. m. 2.1', 'MÉK VI. 4.1'] },
  { id: 'nyilatkozat', cim: 'Tervezői nyilatkozat', hely: 'eleje', tipus: 'nyilatkozat', kot: false, be: true, jog: [],
    sablonok: [['Irodai minta', 'Felelős tervezőként igazolom, hogy az építmény tervezésekor alkalmazott és a dokumentációban ismertetett műszaki megoldások a TÉKA 71–80. §-ában meghatározott követelményeknek megfelelnek.\n\nKijelentem, hogy az általam tervezett építmény megfelel a rendeltetési célja szerint az alábbi alapvető követelményeknek:\n- állékonyság és mechanikai szilárdság,\n- tűzbiztonság,\n- higiénia, egészség- és környezetvédelem,\n- biztonságos használat és akadálymentesség,\n- zaj és rezgés elleni védelem,\n- energiatakarékosság és hővédelem,\n- élet- és vagyonvédelem,\n- a természeti erőforrások fenntartható használata,\nvalamint a tervezési programban részletezett elvárásoknak.\n\nA követelmények a vonatkozó magyar nemzeti szabványok alkalmazásával teljesülnek.']] },

  { id: 'bevezetes', cim: 'Bevezetés', hely: 'leiras', tipus: 'bevezetes', kot: false, be: true, jog: [] },
  { id: 'elozmeny', cim: 'Előzmények, tervezési program', hely: 'leiras', tipus: 'szoveg', kot: true, be: true, jog: ['MÉK VI. 5.1 b)'],
    sablonok: [['Új épület', 'A tervezés tárgya: {tevekenyseg}, {cim} (hrsz. {hrsz}).\nA tervezési programot az építtető ({epitteto}) határozta meg, a terv az ő elképzelései alapján, vele egyeztetve készült. A területre részletes szabályozás érvényes, a terv ennek betartásával készült.'],
      ['Bővítés, átalakítás', 'A tervezés tárgya: {tevekenyseg}, {cim} (hrsz. {hrsz}).\nA tervezési programot az építtető ({epitteto}) határozta meg.\n\nAz épület eredeti rendeltetése:\n[…]\n\nA módosítás oka és tárgya:\n[…]']] },
  { id: 'rendeltetes', cim: 'A tervezett épület rendeltetése, adatai', hely: 'leiras', tipus: 'rendeltetes', kot: true, be: true, jog: ['281/2024. 1. m. 3.1.1.1', 'MÉK VI. 5.1 c)'] },
  { id: 'helyszin', cim: 'A helyszín ismertetése', hely: 'leiras', tipus: 'szoveg', kot: true, be: true, jog: ['MÉK VI. 5.1 c)'],
    sablonok: [['Belterületi telek', 'Telek adottságai:\nA telek címe: {cim}, hrsz. {hrsz}, övezeti besorolása: {ovezet}. Környezete: […].'],
      ['Külterületi, ipari telek', 'Védőtávolságok:\n[…]\n\nTelek adottságai:\nA telek külterületen fekszik, címe: {cim}, hrsz. {hrsz}, övezeti besorolása: {ovezet}. Megközelítése közútról: […]. A terepről geodéziai felmérés készült.']] },
  { id: 'kialakitas', cim: 'Kialakítás, funkcionális felépítés', hely: 'leiras', tipus: 'szoveg', kot: true, be: true, jog: ['MÉK VI. 5.1 c)'],
    sablonok: [['Lakóépület', 'Koncepció, kialakítás:\nEgyszerű építészeti formákat és anyagokat használó, kompakt tömegű épület készül, amely anyaghasználatában és megjelenésében illeszkedik a környezetéhez. Az épület tömege: […].\n\nFunkcionális kapcsolatok:\nA védett, fedett bejárat után […].'],
      ['Csarnok, üzem', 'Koncepció, kialakítás:\nAz épület tömege, ütemezése: […].\n\nFunkcionális kapcsolatok:\n- Gyártó rész: […]\n- Raktár: […]\n- Szociális rész: […]\n\nKapuk, dokkolók:\n[…]\n\nLépcsők:\nA legfelső munkavégzésre szolgáló szintig vezető lépcső a TÉKA 87–88. §-a szerinti, a többi karbantartási célú.']] },
  { id: 'szerkezetek', cim: 'Fő szerkezetek és anyagok', hely: 'leiras', tipus: 'szerkezetek', kot: true, be: true, jog: ['MÉK VI. 5.1 c)'],
    sablonok: [['Falazott épület', SZ_FALAZOTT], ['Acélvázas csarnok', SZ_CSARNOK]] },
  { id: 'kozlekedes', cim: 'Közlekedés, parkolás', hely: 'leiras', tipus: 'parkolas', kot: true, be: true, jog: ['MÉK VI. 5.1 c)'],
    sablonok: [['Általános', 'A telekkel határos út: […].']] },
  { id: 'beepites', cim: 'Beépítési mutatók', hely: 'leiras', tipus: 'beepites', kot: true, be: true, jog: ['281/2024. 1. m. 3.1.1.2', 'MÉK VI. 5.1 d), g)'] },
  { id: 'szakkerdes', cim: 'Szakhatóságok, szakkérdések', hely: 'leiras', tipus: 'szakkerdes', kot: true, be: true, jog: ['281/2024. 1. m. 3.1.1.4 és 3. m.', 'MÉK VI. 5.1 d)'] },
  { id: 'teruletrend', cim: 'Megfelelés a területrendezési tervnek', hely: 'leiras', tipus: 'szoveg', kot: true, be: true, jog: ['281/2024. 1. m. 3.1.1.5', 'MÉK VI. 5.1 d)'],
    sablonok: [['Megfelel', 'A telek a Magyarország és egyes kiemelt térségeinek területrendezési tervéről szóló törvény szerinti […] térségi területfelhasználási kategóriába tartozik.']] },
  { id: 'asvany', cim: 'Kitermelendő ásványi nyersanyag', hely: 'leiras', tipus: 'asvany', kot: true, be: true, jog: ['281/2024. 1. m. 3.1.1.6', 'MÉK VI. 5.1 d)'] },
  { id: 'helyisegek', cim: 'Helyiségkimutatás', hely: 'leiras', tipus: 'helyisegek', kot: true, be: true, jog: ['MÉK VI. 5.1 e)', '281/2024. 1. m. 3.1.1.1'] },
  { id: 'retegrendek', cim: 'Rétegrendi kimutatás', hely: 'leiras', tipus: 'retegrendek', kot: true, be: true, jog: ['MÉK VI. 5.1 f)'] },
  { id: 'ertek', cim: 'Számított építményérték', hely: 'leiras', tipus: 'ertek', kot: true, be: true, jog: ['281/2024. 1. m. 3.1.1.3', '245/2006. 1. m.', 'MÉK VI. 5.1 g)'] },
  { id: 'akadalymentes', cim: 'Akadálymentesítés', hely: 'leiras', tipus: 'szoveg', kot: 'kozhasznalatu', be: true, jog: ['281/2024. 1. m. 3.1.5', 'MÉK VI. 5.1 h)'],
    alap: '', sablonok: [['Részletes leírás', '- Megközelítés, parkolás: […]\n- Bejárat, szintkülönbség áthidalása: […]\n- Közlekedők, ajtók: […]\n- Akadálymentes mosdó: […]\n- Tájékozódás, info-kommunikáció: […]']] },
  { id: 'kemeny', cim: 'Égéstermék-elvezetés', hely: 'leiras', tipus: 'szoveg', kot: 'egesztermek', be: false, jog: ['MÉK VI. 5.1 h)'],
    sablonok: [['Gépészeti leírás szerint', 'Az égéstermék elvezetésének részletes megoldását az épületgépészeti műszaki leírás tartalmazza.'],
      ['Zártsorú, ikres', 'Az égéstermék elvezetésének részletes megoldását az épületgépészeti műszaki leírás tartalmazza.\n\nSzomszédos kémények:\nA tervezett magasítás által érintett szomszédos égéstermék-elvezetők: […]. A szabványos működésükhöz szükséges intézkedés: […].']] },
  { id: 'bontas', cim: 'Bontási munkák, azbeszt', hely: 'leiras', tipus: 'szoveg', kot: 'bontas', be: false, jog: ['MÉK VI. 5.1 h)'],
    sablonok: [['Bontás', 'Bontandó építmény, építményrész: […].\nA bontás módja, sorrendje, ideiglenes megtámasztás: […].\nA bontási hulladékot fajtánként gyűjtve, engedéllyel rendelkező átvevőhöz kell szállítani.']] },
  { id: 'zold', cim: 'Zöldfelületi leírás', hely: 'leiras', tipus: 'zold', kot: true, be: true, jog: ['281/2024. 1. m. 3.1.6', 'MÉK VI. 5.1 i)'],
    sablonok: [['Üres telek', 'A terület füvesítésre kerül, fák és cserjék telepítésével.'],
      ['Rendezett kert', 'A meglévő épület körül rendezett, háromszintű növényzet van. A zöldfelület füvesítésre kerül, az előírás szerinti fák és cserjék telepítésével.']] },
  { id: 'tereprendezes', cim: 'Tereprendezés', hely: 'leiras', tipus: 'terep', kot: 'terep', be: false, jog: ['TÉKA 63. §'] },
  { id: 'szakagak', cim: 'Szakági munkarészek', hely: 'leiras', tipus: 'szakagak', kot: true, be: true, jog: ['281/2024. 1. m. 3.1.2–3.1.4'] },

  { id: 'termekek', cim: 'Építési termékek minősége', hely: 'leiras', tipus: 'szoveg', kot: false, be: false, jog: [],
    sablonok: [['Általános', 'Az épületbe csak olyan építési termék építhető be, amelynek teljesítményét a gyártó teljesítménynyilatkozattal igazolja, és amely a tervben megadott elvárt műszaki teljesítménynek megfelel. A tervben megnevezett termékek helyett velük legalább egyenértékű termék is beépíthető, a tervező jóváhagyásával.']] },
  { id: 'kozmu', cim: 'Közművesítettség', hely: 'leiras', tipus: 'tabla', kot: false, be: true, jog: [],
    tabla: { valaszt: [null, ['Ellátott', 'Nem ellátott', 'Nem ellátható'], ['Ellátott', 'Új bekötés', 'Bővítés', 'Nem létesül', 'Nem ellátható', 'Szikkasztás telken belül', 'Tárolás, öntözés', 'Egyedi szennyvízkezelés', 'Napelemes rendszerrel kiegészítve']], fej: ['Közmű', 'Jelenlegi állapot', 'Tervezett állapot'], szel: [34, 33, 33], sorok: [['Vízellátás', 'Ellátott', 'Ellátott'], ['Szennyvízcsatorna', 'Ellátott', 'Ellátott'], ['Villamos energia', 'Ellátott', 'Ellátott'], ['Gázellátás', 'Nem ellátott', 'Nem létesül'], ['Távhő', 'Nem ellátható', 'Nem ellátható'], ['Csapadékvíz', 'Nem ellátott', 'Szikkasztás telken belül']] },
    alap: 'A tervezett közműcsatlakozások helye a helyszínrajzon szerepel.' },
  { id: 'csapadek', cim: 'Csapadékvíz-kezelés', hely: 'leiras', tipus: 'csapadek', kot: false, be: false, jog: [],
    sablonok: [['Általános', 'A burkolt felületekről és a tetőről lefolyó csapadékvizet a telken belül kell kezelni: […].']] },
  { id: 'egyeztetes', cim: 'Egyeztetés a közműszolgáltatókkal', hely: 'leiras', tipus: 'tabla', kot: false, be: false, jog: [],
    tabla: { valaszt: [null, null, ['Nem történt', 'Folyamatban', 'Nyilatkozat megérkezett', 'Nem szükséges', '–']], fej: ['Szolgáltatás', 'Szolgáltató', 'Egyeztetés'], szel: [34, 33, 33], sorok: [['Víz, szennyvíz', '[…]', 'Nem történt'], ['Villamos energia', '[…]', 'Nem történt'], ['Gáz', '[…]', 'Nem történt'], ['Távhő', '–', '–'], ['Csapadékvíz', '[…]', 'Nem történt'], ['Hulladék', 'MOHU', 'Nem történt']] } },
  { id: 'egeszseg', cim: 'Egészségvédelem, szociális helyiségek', hely: 'leiras', tipus: 'szoveg', kot: false, be: false, jog: [],
    sablonok: [['Munkahely', 'Az épületben egyidejűleg legfeljebb […] fő dolgozik. A szociális helyiségek (öltöző, zuhanyzó, mosdó, WC, étkező) helye: […]. A helyiségek fűtöttek, mesterséges szellőzéssel. A takarítószerek tárolása zárható szekrényben, falikút mellett történik.']] },

  { id: 'foto', cim: 'Fotódokumentáció', hely: 'melleklet', tipus: 'foto', kot: true, be: true, jog: ['281/2024. 1. m. 1.8', 'MÉK VI. 4.3'] }
];

// A 0.7.0 beépített szövegei, amelyekből kérdés lett: az át nem írt szöveg az újra cserélődik.
// [régi szöveg, új szöveg, { kérdés: válasz }]
var REGI_SZOVEG = {
  elozmeny: [
    ["A tervezés tárgya: {tevekenyseg}, {cim} (hrsz. {hrsz}).\nA tervezési programot az építtető ({epitteto}) határozta meg, a terv az ő elképzelései alapján, vele egyeztetve készült. A területre részletes szabályozás érvényes, a terv ennek betartásával készült.\n\nTervelőzmények:\nKorábbi terv vagy engedély a telekre nem készült.", "A tervezés tárgya: {tevekenyseg}, {cim} (hrsz. {hrsz}).\nA tervezési programot az építtető ({epitteto}) határozta meg, a terv az ő elképzelései alapján, vele egyeztetve készült. A területre részletes szabályozás érvényes, a terv ennek betartásával készült.", {}],
    ["A tervezés tárgya: {tevekenyseg}, {cim} (hrsz. {hrsz}).\nA tervezési programot az építtető ({epitteto}) határozta meg.\n\nAz épület eredeti rendeltetése:\n[…]\n\nTervelőzmények:\n[…]\n\nA módosítás oka és tárgya:\n[…]", "A tervezés tárgya: {tevekenyseg}, {cim} (hrsz. {hrsz}).\nA tervezési programot az építtető ({epitteto}) határozta meg.\n\nAz épület eredeti rendeltetése:\n[…]\n\nA módosítás oka és tárgya:\n[…]", {}]
  ],
  helyszin: [
    ["Telek adottságai:\nA telek címe: {cim}, hrsz. {hrsz}, övezeti besorolása: {ovezet}. A telek az ingatlan-nyilvántartás adatai szerint tehermentes. Környezete: […]. A telken meglévő épület: […].\n\nDomborzat, csapadékvíz:\nA telek enyhén lejtős. A felszíni vizek elvezetése: […].", "Telek adottságai:\nA telek címe: {cim}, hrsz. {hrsz}, övezeti besorolása: {ovezet}. Környezete: […].", {}],
    ["Telek adottságai:\nA telek {cim} külterületén fekszik, hrsz. {hrsz}, övezeti besorolása: {ovezet}. Megközelítése közútról: […]. A telken meglévő épületek: […].\n\nVédőtávolságok:\n[…]\n\nDomborzat, csapadékvíz:\nA beépítésre igénybe vett terület közel sík, a terepről geodéziai felmérés készült. A csapadékvizet a telken belül szikkasztjuk.", "Védőtávolságok:\n[…]\n\nTelek adottságai:\nA telek külterületen fekszik, címe: {cim}, hrsz. {hrsz}, övezeti besorolása: {ovezet}. Megközelítése közútról: […]. A terepről geodéziai felmérés készült.", {}]
  ],
  kozlekedes: [
    ["A telekkel határos út: […]. A telekre való behajtás a helyszínrajzon jelölt helyen történik, közterületi rakodás nincs.\nKözutat érintő, a közlekedési hatóság engedélyéhez kötött építési tevékenység nem történik.", "A telekkel határos út: […].", {}]
  ],
  teruletrend: [
    ["A tervezett építési tevékenység a hatályos településrendezési eszközökkel összhangban, {ovezet} jelű építési övezetben valósul meg. A telek a Magyarország és egyes kiemelt térségeinek területrendezési tervéről szóló törvény szerinti […] térségi területfelhasználási kategóriába tartozik. A tervezett rendeltetés ennek megfelel. Érintett országos vagy kiemelt térségi övezet: […].", "A telek a Magyarország és egyes kiemelt térségeinek területrendezési tervéről szóló törvény szerinti […] térségi területfelhasználási kategóriába tartozik.", {}]
  ],
  akadalymentes: [
    ["Az épület nem közhasználatú, akadálymentesítése jogszabály és az építtetői program alapján nem szükséges.", "", {}],
    ["Az épület közhasználatú részei akadálymentesen készülnek.\n- Megközelítés, parkolás: […]\n- Bejárat, szintkülönbség áthidalása: […]\n- Közlekedők, ajtók: […]\n- Akadálymentes mosdó: […]\n- Tájékozódás, info-kommunikáció: […]", "", {"kell": "igen"}],
    ["Az akadálymentesítési munkarész külön dokumentumban kerül benyújtásra.", "", {"kell": "kulon"}]
  ],
  kemeny: [
    ["Az égéstermék elvezetésének részletes megoldását az épületgépészeti műszaki leírás tartalmazza. Az elvezető típusa, helye: […].", "Az égéstermék elvezetésének részletes megoldását az épületgépészeti műszaki leírás tartalmazza.", {}],
    ["Az égéstermék elvezetésének részletes megoldását az épületgépészeti műszaki leírás tartalmazza.\n\nSzomszédos kémények:\nA tervezett magasítás által érintett szomszédos égéstermék-elvezetők: […]. A szabványos működésükhöz szükséges intézkedés: […].", "Az égéstermék elvezetésének részletes megoldását az épületgépészeti műszaki leírás tartalmazza.\n\nSzomszédos kémények:\nA tervezett magasítás által érintett szomszédos égéstermék-elvezetők: […]. A szabványos működésükhöz szükséges intézkedés: […].", {}]
  ],
  bontas: [
    ["Bontandó építmény, építményrész: […].\nA bontás módja, sorrendje, ideiglenes megtámasztás: […].\nA bontandó szerkezetekben azbeszt nem található. A bontási hulladékot fajtánként gyűjtve, engedéllyel rendelkező átvevőhöz kell szállítani.", "Bontandó építmény, építményrész: […].\nA bontás módja, sorrendje, ideiglenes megtámasztás: […].\nA bontási hulladékot fajtánként gyűjtve, engedéllyel rendelkező átvevőhöz kell szállítani.", {}],
    ["Bontandó építmény, építményrész: […].\nA bontás módja, sorrendje: […].\n\nAzbeszt:\nAzbeszttartalmú szerkezet: […], mennyisége: […]. Az azbesztmentesítést a vonatkozó előírások szerint, arra jogosult vállalkozó végzi, a hatóság előzetes értesítésével.", "Bontandó építmény, építményrész: […].\nA bontás módja, sorrendje, ideiglenes megtámasztás: […].\nA bontási hulladékot fajtánként gyűjtve, engedéllyel rendelkező átvevőhöz kell szállítani.", {"azbeszt": "igen"}]
  ],
  zold: [
    ["Fás szárú növény jelenleg nincs a telken. A terület füvesítésre kerül, fák és cserjék telepítésével.", "A terület füvesítésre kerül, fák és cserjék telepítésével.", {}],
    ["A meglévő épület körül rendezett, háromszintű növényzet van. Megtartandó és kivágandó fák: […]. A zöldfelület füvesítésre kerül, az előírás szerinti fák és cserjék telepítésével.", "A meglévő épület körül rendezett, háromszintű növényzet van. A zöldfelület füvesítésre kerül, az előírás szerinti fák és cserjék telepítésével.", {}]
  ]
};
