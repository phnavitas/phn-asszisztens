# Tervlog: szakági tervezők átadása a PHN Asszisztensnek

A Tervlog szálnak. A PHN Asszisztens 0.10.0 már hívja ezt a műveletet; amíg nincs kész, csendben kihagyja.

## Kért működés

- A szakági tervezők a Tervlogban szerkeszthetők, szakáganként: név, jogosultsági szám, cég, cím, e-mail, telefon.
- Az Asszisztens lekéri őket, és a projekt adatlapján szakáganként listából lehet választani.
- A projekthez rendelt tervező (`projekt_szakagak.kapcsolat_id`) a lista elejére kerül, csillaggal.

## Adatbázis

`public.kapcsolatok`-ban megvan a `nev, ceg, email, telefon, tipus, szakag`. Hiányzik:

- `jogosultsag text` – kamarai/jogosultsági szám, pl. `T 11-0000`
- `cim text` – az aláírólapra

A `szakag` szabad szöveg. Az Asszisztens így ismeri fel: építész; statik/tartó; gépész; villam/elektr; tűzvéd; táj/kert. Minden más „Egyéb szakág”.

## Művelet

`public.bovitmeny('tervezok', '{}', kulcs)`, a többi művelettel azonos kulcsellenőrzés után. Csak a kulcs irodájának kapcsolatai, csak ahol a `szakag` nem üres. Ügyfelet nem ad át.

```json
{ "ok": true, "tervezok": [
  { "nev": "Minta Béla", "jogosultsag": "T 11-0000", "szakag": "Statika", "ceg": "Minta Kft.",
    "cim": "2800 Tatabánya, Fő tér 1.", "email": "bela@minta.hu", "telefon": "+36 30 000 0000",
    "projektek": ["P26-117"] } ] }
```

- `projektek`: azoknak a nem archív projekteknek a kódja, amelyekhez a `projekt_szakagak` ezt a kapcsolatot rendeli.
- Hiányzó mező lehet `null` vagy üres szöveg.
- A lekérés az összekötéskor, 15 percenként és a „Frissítés a Tervlogból” gombra fut.
