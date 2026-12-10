# Surse pentru scraper

Verificat în decembrie 2026: `robots.txt` (regulile pentru `*`) și pagina de termeni a fiecărui magazin.
Tagwatch va fi folosit comercial, deci contează și dreptul „sui generis” asupra bazelor de date (Directiva UE 96/9, transpusă în Legea 8/1996): extragerea repetată a unor părți substanțiale dintr-un catalog poate fi o problemă chiar dacă termenii nu o interzic. Înainte de lansare: avocat + acord scris sau feed de la magazine acolo unde se poate.
Nu e aviz juridic. Recitim termenii înainte să pornim fiecare magazin și o dată la câteva luni.

## Reguli pentru toți

- Doar pagini de produs, găsite prin sitemap. Fără căutare, filtre, coș, cont sau `/ajax/`.
- Un User-Agent clar (`TagwatchBot/1.0 (+https://<site>/bot)`), o cerere la câteva secunde per magazin, cache.
- La 429, 403 sau o pagină de verificare (captcha) ne oprim pe acel magazin și reîncercăm peste 30 de minute (sau după `Retry-After`, dacă e mai lung). Nu ocolim blocarea. În aplicație produsul arată „magazinul nu răspunde, reîncercăm la HH:MM”.
- Un produs scos de pe site (404/410) e marcat „Nu se mai vinde”; istoricul rămâne.
- Ce nu publică magazinul (stocul la JYSK, prețul tăiat la Elefant, epantofi, JYSK) apare în aplicație ca „Nu există date”.
- Fără ocolirea CAPTCHA-urilor sau a blocărilor.
- Păstrăm doar preț, stoc, titlu și link. Fără poze, descrieri, recenzii sau logo-uri.

## 1. Putem face scraping

| Magazin | robots.txt | Termeni |
|---|---|---|
| Altex | produse permise; `/cauta/` interzis; sitemap pe categorii | doar clauză de proprietate intelectuală |
| Media Galaxy | produse permise; `/ro/cauta/` interzis; sitemap pe categorii | aceiași termeni ca Altex |
| PC Garage | produse permise; `/ajax/`, `/compara/`, `/alerta-pret*` interzise | interzic doar folosirea mărcii și a siglei |
| Forit | produse permise; `/cauta/`, filtre interzise | același model ca PC Garage |
| Vexio | produse permise; `/ajax/`, `/alerta-*`, filtre interzise | nicio clauză despre roboți sau copiere |
| itGalaxy | produse permise; `/ajax/`, `/alerta-*`, `/data/feeds/` interzise | nicio clauză; are limită de ritm (429) |
| Elefant | produse permise; `SearchTerm=` interzis | „necomercial” se referă doar la produsele digitale cumpărate |
| Cărturești | nimic relevant interzis | copierea se referă doar la articolele de pe blog |
| Notino | `/productDetail` și filtre interzise; paginile normale de produs permise | nicio clauză găsită |
| Carrefour | `/catalogsearch`, `/catalog/product` interzise; paginile `/produse/` permise | nicio clauză găsită |
| Sportisimo | nimic relevant interzis | pagina de termeni e scurtă, nicio clauză găsită |
| Answear | nimic relevant interzis | nicio clauză găsită |
| About You | `/search` interzis; `/p/` permis | nicio clauză găsită |
| epantofi (Modivo) | căutare și filtre interzise | roboții sunt interziși doar pentru plasarea comenzilor |
| Dr. Max | nimic relevant interzis | nicio clauză găsită; site-ul are Cloudflare (dacă cere verificare, ne oprim) |
| JYSK | nimic relevant interzis | nicio clauză găsită |

### Test cu robotul nostru (decembrie 2026)

Termenii permit, dar unele magazine blochează tehnic roboții. Nu trecem de blocări; pentru ele cerem acces (allowlist) sau folosim un feed.

- Merg live cu scraper-ul: Forit, Elefant, Carrefour, epantofi, JYSK.
- Instabile: Notino (a răspuns normal, apoi cu verificare anti-bot; scraper-ul se oprește singur),
  About You (uneori trimite o pagină fără datele produsului; scraper-ul dă eroare, nu un preț greșit).
- Blochează: Altex și Media Galaxy (nu răspund), PC Garage, Vexio, Cărturești, Sportisimo, Dr. Max (Cloudflare),
  Answear (403), itGalaxy (403 la robots.txt pentru `TagwatchBot`).

### Ce citim de la fiecare

| Magazin | Preț | Preț tăiat | Stoc |
|---|---|---|---|
| Forit | JSON-LD | da | da |
| Carrefour | JSON-LD | da | da |
| About You | mărimea din link (`?vid=`); fără ea, „de la” (cea mai ieftină mărime în stoc) | da („Preț original”), când e al mărimii urmărite | al mărimii; fără ea, da dacă măcar o mărime e în stoc |
| Notino | prețul afișat al variantei din link (nu cel cu cod promoțional) | doar când e tăiat pe pagină | da |
| epantofi | „de la” (linkul nu alege mărimea) | nu (stă doar în datele minificate ale aplicației) | da dacă măcar o mărime e în stoc; fiecare mărime are stocul ei în `variants` |
| Elefant | prețul afișat (pagina nu are JSON-LD) | nu încă (n-am văzut o pagină redusă) | după butonul „Adaugă în coș” |
| JYSK | varianta din link | nu | nu (se încarcă prin JavaScript) |

Pentru produsele cu mărimi, cantități sau culori, scraper-ul întoarce și lista `variants` (nume, link, preț, stoc),
iar `variant` spune care e urmărită. În aplicație, un produs cu mărimi se urmărește pe mărime: utilizatorul
o alege la adăugare, iar prețul, stocul și alertele sunt ale ei. Mai rămâne de aflat cum alege epantofi
mărimea prin link; până atunci, prețul de acolo e „de la”.

## 2. Doar cu acordul lor sau prin feed de afiliere

| Magazin | De ce |
|---|---|
| eMAG | termenii (4.2 j) interzic extragerea automată |
| Flanco | interzic folosirea conținutului în alt context fără acord scris |
| evoMAG | reproducerea sau utilizarea informațiilor doar cu acordul lor |
| Electrolux | materialele doar pentru uz personal, necomercial |
| Dedeman | informațiile doar pentru uz personal, necomercial |
| Mathaus | interzic copierea, publicarea și documentele derivate |
| Leroy Merlin | reproducerea în alte scopuri doar cu autorizare prealabilă |
| Libris | interzic folosirea conținutului în alt context decât cel original |
| Decathlon | interzic folosirea conținutului în alt context decât cel original |
| Fashion Days | termenii (lit. j) interzic roboții și mijloacele automate de extragere a datelor |
| Bebe Tei | interzic exploatarea site-ului în scopuri comerciale fără acord scris |
| Noriel | interzic folosirea conținutului în alt context decât cel original |
| Temu | termenii interzic explicit „crawl”, „scrape” și „spider” |
| Shein | termenii interzic explicit scraping-ul și colectarea automată de date |
| Trendyol | Termenii de utilizare (pct. 4.2) interzic explicit scraping-ul, roboții, crawlerele și data mining-ul fără acordul prealabil scris; robots.txt permite paginile de produs, dar termenii au prioritate |

Calea curată: un cont de afiliat la 2Performant (feed-uri CSV de produse) sau un email de acord.

## 3. Doar prin API

- Amazon: Creators API (înlocuiește PA-API 5, retras din 15 mai 2026), cu cont Amazon Associates.

## 4. Nu / necunoscut

- Cel.ro: blochează roboții generici în robots.txt.
- Hornbach: robots.txt permite produsele, dar pagina de termeni nu și-a încărcat textul. De verificat de mână.
- Quickmobile: site în mentenanță (503) la verificare.
- IKEA: robots.txt permite produsele; termenii sunt în PDF-uri, necitite încă.
- OLX: anunțuri de la persoane fizice (date personale), nu se potrivește cu Tagwatch; termenii nu s-au încărcat.
- AliExpress: neverificat.
