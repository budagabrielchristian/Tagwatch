# Surse pentru scraper

Verificat în decembrie 2026: `robots.txt` (regulile pentru `*`) și pagina de termeni a fiecărui magazin.
Tagwatch va fi folosit comercial, deci contează și dreptul „sui generis” asupra bazelor de date (Directiva UE 96/9, transpusă în Legea 8/1996): extragerea repetată a unor părți substanțiale dintr-un catalog poate fi o problemă chiar dacă termenii nu o interzic. Înainte de lansare: avocat + acord scris de la magazine acolo unde se poate.

**Fără afilieri.** Tagwatch e imparțial: nu folosim programe de afiliere (2Performant, Profitshare, Amazon Associates), feed-uri sau linkuri de afiliat și nu primim comision. Datele vin doar din paginile publice, citite politicos, sau dintr-un acord direct de acces la date, fără comision.
Nu e aviz juridic. Recitim termenii înainte să pornim fiecare magazin și o dată la câteva luni.

## Reguli pentru toți

- Doar pagini de produs, găsite prin sitemap. Fără căutare, filtre, coș, cont sau `/ajax/`.
- Un User-Agent clar (`TagwatchBot/1.0 (+https://<site>/bot)`), o cerere la câteva secunde per magazin, cache.
- La 429, 403 sau o pagină de verificare (captcha) ne oprim pe acel magazin și reîncercăm peste 30 de minute (sau după `Retry-After`, dacă e mai lung). Nu ocolim blocarea. În aplicație produsul arată „magazinul nu răspunde, reîncercăm la HH:MM”.
- Un produs scos de pe site (404/410) e marcat „Nu se mai vinde”; istoricul rămâne.
- Ce nu publică magazinul (stocul la JYSK și Hornbach, prețul tăiat la Hornbach, Tefal, Autobon și Motivi) apare în aplicație ca „Nu există date”.
- Prețul tăiat la magazinele „simple” se citește cu regula magazinului (`packages/scraper/src/stores/simple-extras.ts`, `own` în tabel) sau, la cele noi, după platformă (`packages/scraper/src/listprice.ts`). Prețul recomandat (PRP, Tefal) și „Preț standard” (Bonami) nu sunt prețuri tăiate și nu le citim.
- Verificarea zilnică (`apps/api/src/store-check.ts`) citește 3 produse pe magazin pe zi, pe banda lentă, fără să salveze prețul.
- Fără ocolirea CAPTCHA-urilor sau a blocărilor.
- Păstrăm doar preț, stoc, titlu, link și **adresa** pozei principale. Fără descrieri, recenzii sau logo-uri.
- Pozele nu le copiem: browserul le cere direct de la magazin (`<img>` spre serverul lui, fără referrer), deci rămân
  sub controlul magazinului. Adresa vine din JSON-LD, din `og:image`, din `<image:loc>` în sitemap (Shopify) sau, la
  Elefant, din poza cu ID-ul produsului în nume. Un magazin care blochează afișarea sau ne cere să nu-i arătăm pozele
  rămâne cu numele lui în loc de poză (cazul de rezervă există deja în interfață).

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
| epantofi (Modivo) | căutare și filtre interzise | **recitit pe 13 decembrie 2026: cere acord, scos din magazinele citite** (vezi secțiunea 2); roboții sunt interziși doar pentru plasarea comenzilor, dar licența conținutului e doar pentru uz personal |
| Dr. Max | nimic relevant interzis | nicio clauză găsită; site-ul are Cloudflare (dacă cere verificare, ne oprim) |
| JYSK | nimic relevant interzis | nicio clauză găsită |
| f64 (foto-video) | produse permise; căutare, coș, cont interzise | nicio clauză despre roboți, copiere sau proprietate intelectuală |
| Ozone (gaming, IT, jucării) | `Allow: /`; doar filtre (`?order=`, `?marca=` etc.) interzise; 10+ sitemap-uri de produse | nicio clauză despre roboți sau copiere (`/terms/`) |
| Mobexpert (mobilă) | produse permise (Shopify) | interzice doar sistemele automate care trimit mai multe cereri decât ar face un om; la o cerere la ≥5 s suntem în ritm uman |
| Hornbach (bricolaj) | produse permise | pagina de termeni nu-și încarcă textul nici în browser; de verificat de mână |
| Lidl | produse permise; sitemap de produse în `.gz` | site-ul nu are termeni de utilizare (doar ai aplicației Lidl Plus); pagina spune mereu „fără stoc”, pentru că nu vinde online |
| Motivi | pagini `ro_RO` permise; sitemap-urile n-au paginile în română (doar din link, fără catalog) | doar termeni de vânzare, nicio clauză despre conținut, roboți sau copiere |
| Beautymania (cosmetice) | produse permise; sitemap în `/media/sitemap/sitemap.xml` | `/termeni-si-conditii`, citiți de mână pe 15 decembrie 2026: doar vânzare (livrare, retur, garanție), nicio clauză despre conținut, roboți sau copiere |
| GymBeam (suplimente, echipament) | produse permise; are `Content-Signal: search=yes`; sitemap `/pub/media/sitemap/sitemap_ro.xml` | `/content/termeni-si-conditii`, citiți de mână pe 15 decembrie 2026: doar vânzare și o clauză despre mărci; definesc „Prețul inițial” ca prețul fără promoții |

### Test cu robotul nostru (decembrie 2026)

Termenii permit, dar unele magazine blochează tehnic roboții. Nu trecem de blocări; pentru ele cerem acces (allowlist), fără comision.

- Merg live cu scraper-ul: Forit, Elefant, Carrefour, JYSK. epantofi mergea, dar e scos: termenii cer acord (secțiunea 2).
- Merg live și au parser (10 decembrie 2026): Ozone, f64, Mobexpert (23 din 24 de produse citite la test; un set de haine Ozone
  cu mărimi nu are preț în date și dă eroare, nu un preț greșit). Hornbach răspunde și are JSON-LD, dar îi lipsește verificarea termenilor.
- Instabile: Notino (a răspuns normal, apoi cu verificare anti-bot; scraper-ul se oprește singur).
- Scos (11 decembrie 2026): About You. Robotului nostru îi trimite, cu status 200, o pagină fără produs (doar meniul și
  subsolul: fără codul produsului, preț sau JSON-LD), în timp ce unui browser îi trimite pagina întreagă. Așa a fost la
  toate cele 6 produse încercate. Nu ne dăm drept browser; cerem acces.
- Blochează: Altex și Media Galaxy (nu răspund), PC Garage, Vexio, Cărturești, Sportisimo, Dr. Max (Cloudflare),
  Answear (403), itGalaxy (403 la robots.txt pentru `TagwatchBot`).
- Blochează (test 10 decembrie 2026): avstore, GSMnet, Germanos (Incapsula), Douglas, Sephora, H&M, Intersport, Otter (403).
- Nu mai există separat: dc-shop.ro și domo.ro redirecționează la cel.ro (vezi secțiunea 4).
- Bug reparat la acest test: când robots.txt redirecționa (www → fără www, cum face iSTYLE), fetcher-ul îl trata ca
  „robots.txt indisponibil” și oprea magazinul o oră. Acum urmează redirecționarea (RFC 9309).

### Verificare extinsă (11 decembrie 2026)

Am verificat încă ~145 de magazine care livrează în România: cele mai vizitate magazine online și brandurile din
mall-uri (listele din AFI Cotroceni și Iulius Mall Cluj; ParkLake, Promenada, Palas, Băneasa și Mega Mall nu au o listă
care se poate citi). Pentru fiecare: robots.txt, termenii (căutat după roboți, extragere, copiere), sitemap-ul și o
pagină de produs cerută cu `TagwatchBot`, la ≥5 s între cereri. Reddit nu se poate citi din mediul nostru, deci nu e sursă aici.

Termenii au fost citiți după cuvinte-cheie, nu de un jurist. Aproape toți au clauza standard de proprietate
intelectuală (nu copiem textele, pozele, designul); n-am tratat-o ca interdicție, pentru că păstrăm doar preț, stoc,
titlu și link, la fel ca la magazinele de mai sus.

**Merg cu robotul și termenii nu interzic roboții** (candidați pentru parser; prețul e în JSON-LD, unde nu scrie altfel):

- **Ozone, produse epuizate (citit pe 12 decembrie 2026):** pagina nu mai are JSON-LD; prețul rămâne în `product:price:amount`, iar stocul în `item_stock_status`.
- **Flip (citit pe 12 decembrie 2026):** vinde fiecare dispozitiv recondiționat în mai multe stări (Bun, Foarte bun, Excelent, Ca nou), fiecare cu prețul ei. JSON-LD-ul dă doar starea pe care o deschide pagina, iar ea diferă de la un produs la altul. Toate stările sunt într-o singură citire, în `__NEXT_DATA__` (lista `shape`: `value`, `inStock`, `product.price`). `?shape=Foarte%20bun` alege o stare; robots.txt permite parametrul. `retailPrice` și `previousPrice` există, dar nu știm sigur ce înseamnă, deci nu le citim. Parserul: `packages/scraper/src/stores/flip.ts`.
- Online: Dedeman (microdata `itemprop="price"`), Hornbach, IKEA, Bonami, iStyle, Technomani, Flip, Tefal
  (interzice roboții doar dacă încalcă robots.txt), Sport Vision, Springfarma, Animax, Anvelope Autobon, Libris, Okian,
  Freshful (prețul e în datele paginii; de verificat că e al produsului, nu al recomandărilor).
- Din mall-uri: Deichmann, Calzedonia, Intimissimi, Hamza, Teilor, DAAR, Parfois, Meli Melo, Rituals, KIKO, MAC,
  Obsentum, Profihairshop, Dormeo, Lensa, Motivi, BSB.
- Nu i-am găsit termenii automat (de citit de mână înainte de parser): Intimissimi, KIKO, Meli Melo, Dormeo, BSB.
- **Corectură (11 decembrie 2026):** Dedeman, Libris și iStyle sunt și în tabelul „Doar cu acordul lor” (secțiunea 2): termenii lor limitează folosirea conținutului, cu alte cuvinte decât cele căutate automat (roboți, extragere, copiere). Tabelul are prioritate; Libris și iStyle au fost scoase din magazinele citite. Căutarea automată prinde doar interdicțiile scrise explicit; înainte de un magazin nou, termenii se citesc de mână.

### Verificare 13 decembrie 2026 (termeni citiți de mână)

Am trecut prin robotul nostru cele 17 magazine rămase pe listă (sitemap, inclusiv `.gz`, pagină de produs, preț în pagină), apoi am citit termenii candidaților în browser. Au intrat doar Lidl și Motivi (secțiunea 1). Ceilalți merg tehnic, dar termenii lor cer acord (secțiunea 2): IKEA, Deichmann, Rituals, Calzedonia, Freshful, Profihairshop, Sport Vision, Under Armour, Vivre, Mega Image și grupul LPP (Reserved, Sinsay, Cropp, House, Mohito). dm și Philips nu au prețul în pagină, iar Parfois nu vinde online în România.

**Merg cu robotul, dar termenii interzic sau limitează** (nu le facem fără acordul lor):

- eMAG: interzice „orice robot, algoritm sau alte mijloace automatizate… pentru a extrage date din Site”.
- Nike: interzice tehnologiile automate neaprobate, data mining și scraping.
- Sabon: interzice colectarea automată de date fără acord scris.
- Bigotti (conținutul doar în scop necomercial), L'Occitane (interzice stocarea conținutului), Xpert Beauty (interzice
  exploatarea comercială a site-ului): de clarificat cu ei.

**Ne blochează robotul** (anti-bot, 403 sau 429): Flanco, Evomag (captcha), Leroy Merlin, Mathaus, Decathlon, Dyson,
Makeup.ro, Help Net, Pfarma, Noriel, Smyk, LEGO, Maxi Pet, Benvenuti, Musette, Trendyol, Zara, Zara Home, Bershka,
Pull&Bear, Stradivarius, Massimo Dutti, Oysho, LC Waikiki, adidas, Mango, Next, Levi's, Anna Cori, Pandora,
Swarovski, Yves Rocher, Kiehl's, Marionnaud, Optiblu, Cupio.

**robots.txt interzice tot pentru roboții obișnuiți**: QuickMobile, Euro GSM, Xiaomi (mi-home.ro), Photosmart,
Brico Depot, Somproduct, Homla, Kika, Bebe Tei, Farmacia Tei, U.S. Polo Assn., Skechers, Columbia, JD Sports,
Sizeer, 4F, Diverta (dol.ro), D&P Perfumum, New Balance, The North Face.

**Neclar, de verificat de mână**:

- Pagina de produs nu are prețul în HTML (se încarcă din JavaScript) sau ne trimite în altă parte: dm (trimite pe
  prima pagină), Philips (JSON-LD fără preț). Under Armour are prețul în JSON-LD, dar termenii cer acord.
- Parfois: `/ro/` duce la alegerea țării; nu vinde online în România.
- N-am găsit o pagină de produs (sitemap lipsă sau în alt format): Fashion Days, Modivo, Catena, Hervis, Domo,
  Autodoc, Petmart, Esteto, Librarie.net, Humanitas, CCC, Penti, Colin's, Tommy Hilfiger, Nissa, Il Passo,
  Office Shoes, Tezyo, Ecco, Sabrini, Samsonite, Beautik, Nespresso, Gant, Aldo, Crocs, Gerovital, Bath & Body Works,
  Samsung, zooplus, Auchan (produsul încercat a dat 404).
- Temu, Shein, AliExpress: n-am găsit automat termenii; sunt platforme cu vânzători terți.

### Verificare 13 decembrie 2026, a doua rundă (Top 100 eCommerce și nișe)

Sursa listei: clasamentul Top 100 eCommerce România de la Mixtazure (ecomm.mixtazure.com, ediția din noiembrie 2026, după traficul organic estimat), plus nișe: edituri, mobilă, farmacii, ceasuri, biciclete, vinuri. Pentru fiecare magazin nou: robots.txt, sitemap și o pagină de produs cerută cu `TagwatchBot` (≥5 s între cereri), apoi termenii citiți de mână. Termenii care se încarcă doar din JavaScript (Crocs, Penti, Modivo, Bookzone, epantofi) i-am citit în browser. Am folosit aceeași regulă ca până acum: o clauză care spune doar că site-ul e proprietatea lor nu oprește un magazin; una care cere acord pentru folosirea conținutului sau a informațiilor, da.

- **Trec, candidați pentru `simple-stores.ts`:** GymBeam (termenii sunt doar de vânzare; JSON-LD de produs, dar prețul nu e în `price`, de aflat unde stă), Beautymania (termeni doar de vânzare: livrare, retur, garanție; JSON-LD cu preț). **Au intrat pe 15 decembrie 2026** (secțiunea 1): la GymBeam prețul e `lowPrice` din `AggregateOffer`.
- **Termenii trec, dar n-am găsit încă o pagină de produs** (sitemap lipsă sau în alt format): Tommy Hilfiger (doar mențiunea de proprietate, fără interdicție), Office Shoes, Crocs, BebeBliss (pagina încercată a dat prea multe redirecționări), Splendor (termenii spun că prețurile sunt ale magazinelor fizice; de văzut dacă vinde online).
- **Termenii cer acord:** trecuți în secțiunea 2.
- **Ne blochează** (pagină anti-bot): Jumbo, XXXLutz, mömax, Mirjan24, SportGuru, Megaplaza, Arabesque, Lemet.
- **robots.txt interzice tot pentru roboții obișnuiți:** Zalando, Badabum, Casa Rusu, Farmacia Dona, Pharmashop, Merkury Market, Elmiplant, Proteinemania, Grupul Editorial Art.
- **Fără produs sau preț în pagină:** KIKO și BSB (site-ul românesc nu răspunde), Mobila Dalin, Farmec, Gerovital, Bath & Body Works, Il Passo, Pegas (nu răspunde).
- **Termenii nu se găsesc** (doar din JavaScript sau lipsă din subsol): CCC, Hervis (acum Sports Direct), Born2Be, Gant, Nespresso, bonprix, Ecco.
- **Alte note:** Aldo și Tezyo sunt ale grupului Otter (ne blochează); Mediadot e CEL (robots.txt interzice); autodoc.ro e un service auto din Cluj, nu magazinul AUTODOC; Buzz Sneakers e din grupul Sport Vision (cere acord); Skroutz e o platformă de comparare, nu un magazin.
- **epantofi, recitit:** regulamentul (`/b/regulament`, cap. XII „Licențe”) permite folosirea conținutului „exclusiv în scopuri personale”, iar pentru alte scopuri cere „acordul prealabil, expres… în scris”. Conținutul include explicit „informații despre Produse”. Același text are Modivo (aceeași firmă). Deci epantofi trece la secțiunea 2 și e scos din magazinele citite (migrarea `0015_drop_epantofi`); parserul rămâne.

### Ce citim de la fiecare

| Magazin | Preț | Preț tăiat | Stoc |
|---|---|---|---|
| Forit | JSON-LD | da | da |
| Carrefour | JSON-LD | da | da |
| About You | mărimea din link (`?vid=`); fără ea, „de la” (cea mai ieftină mărime în stoc) | da („Preț original”), când e al mărimii urmărite | al mărimii; fără ea, da dacă măcar o mărime e în stoc |
| Notino | prețul afișat al variantei din link (nu cel cu cod promoțional) | doar când e tăiat pe pagină | da |
| epantofi | „de la” (linkul nu alege mărimea) | „Prețul inițial”, din blocul de preț al produsului | da dacă măcar o mărime e în stoc; fiecare mărime are stocul ei în `variants` |
| Elefant | prețul afișat (pagina nu are JSON-LD) | blocul `old-price` | după butonul „Adaugă în coș” |
| JYSK | varianta din link | „A fost” (`beforeprice`) | nu (se încarcă prin JavaScript) |
| Ozone | JSON-LD | „PRP” (prețul recomandat), din blocul de preț al produsului | da |
| f64 | JSON-LD (`AggregateOffer`) | `ListPrice` din datele aplicației (VTEX), când e mai mare decât prețul | da (oferta interioară din JSON-LD) |
| Mobexpert | JSON-LD (Shopify) | `compare_at_price` din datele produsului | da |

Magazinele „simple” (preț, titlu și stoc din JSON-LD; restul în `packages/scraper/src/stores/simple-extras.ts`), verificate
pe pagini reale pe 12 decembrie 2026:

| Magazin | Preț tăiat | Ce mai corectăm |
|---|---|---|
| Teilor | prețul afișat tăiat | **la reduceri, JSON-LD-ul dă prețul vechi** (4.990 în loc de 2.994 lei); luăm prețul afișat |
| DAAR | din procentul `discount` (aceeași platformă ca Teilor); n-am văzut încă un produs redus | la fel ca Teilor |
| Bonami | „Preț de referință”, când pagina îl arată tăiat; „Preț standard” e scris simplu, deci nu | |
| Okian | `pold` | stocul din JSON-LD; cărțile aduse la comandă (4–6 săptămâni, `BackOrder`) apar fără stoc cunoscut, dar verificarea zilnică le socotește „stoc arătat în pagină” (`stockStated`): majoritatea cărților Okian sunt de import |
| Flip | `previousPrice` al stării („prețul anterior”); `retailPrice` e prețul unui dispozitiv nou, nu-l folosim | |
| Technomani | prețul din `<del>` | titlul din `<h1>`; stocul din pagină (JSON-LD dă „BackOrder” la produse în stoc); la variante, cea mai ieftină în stoc |
| Springfarma | „Pret vechi” (după ei, cel mai mic preț din ultimele 30 de zile) | |
| Animax, Hamza | `compare_at_price` (Shopify) | |
| Lensa | prețul din `<del>`, în blocul de preț | |
| MAC | `product_was_price`; n-am văzut încă un produs redus | „BackOrder” e epuizat dacă nu se poate pune în coș |
| Obsentum | `originalPrice` | |
| Lidl | `ods-price__stroke-price`, lângă prețul de acum (`listprice.ts`) | stocul nu-l citim: Lidl nu vinde online |
| Motivi | nu: n-am găsit un produs redus | |
| Beautymania | prețul tăiat (`line-through`) din blocul de preț de după titlu, doar când prețul de lângă el e cel din JSON-LD | |
| GymBeam | `regular_price` din datele paginii (ei îl numesc „Prețul inițial”), doar din perechile al căror `final_price` e prețul din JSON-LD și doar dacă toate spun același preț vechi | prețul e „de la” (`lowPrice`, gramajul sau aroma cea mai ieftină); la un produs epuizat JSON-LD-ul n-are ofertă, așa că luăm prețul cel mai mic din datele paginii, doar dacă toate variantele spun `OUT_OF_STOCK` (`stores/gymbeam.ts`) |
| Tefal | nu: afișează doar „PRP”, prețul recomandat, aproape la orice produs | |
| Hornbach | nu: n-am găsit un produs redus | stocul e al magazinului ales, deci nu-l luăm |
| Autobon | nu: n-am găsit un preț vechi în pagină | titlul întreg (marcă și sezon) din datele de analytics |

- **ePantofi nu are sitemap** (robots.txt nu declară unul, `/sitemap.xml` dă 404), deci nu apare în catalog; produsele se adaugă cu linkul.
- **Notino** ne dă acum o pagină de verificare: nu o ocolim, deci prețurile lui nu se citesc până nu ne lasă.
- **Mobexpert:** când prima variantă are prețul 0, luăm cea mai ieftină variantă cu preț.

Un preț 0 (Ozone și Mobexpert îl pun la unele produse epuizate) nu se salvează: e tratat ca „pagina nu are preț”.

Pentru produsele cu mărimi, cantități sau culori, scraper-ul întoarce și lista `variants` (nume, link, preț, stoc),
iar `variant` spune care e urmărită. În aplicație, un produs cu mărimi se urmărește pe mărime: utilizatorul
o alege la adăugare, iar prețul, stocul și alertele sunt ale ei. Mai rămâne de aflat cum alege epantofi
mărimea prin link; până atunci, prețul de acolo e „de la”.

## 2. Doar cu acordul lor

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
| bsgmag | termenii: datele se pot copia sau folosi doar în scop personal, neprofesional (tehnic merge: răspunde, JSON-LD cu preț și stoc) |
| Techstar | termenii: prețurile și datele tehnice sunt proprietatea lor, copierea fără acord scris e interzisă (tehnic merge) |
| iSTYLE | termenii: conținutul doar în scop personal, necomercial, cu acord scris (tehnic merge: Shopify, JSON-LD cu preț) |
| IKEA | termenii (PDF, pct. 1.2): folosirea oricărui material de pe site fără acordul scris prealabil se pedepsește |
| Deichmann | folosirea fără acordul lor a oricărui element al site-ului („imagini, texte… și alte date”) se sancționează |
| Rituals | termenii (3.7) interzic publicarea, copierea sau utilizarea conținutului fără permisiune |
| Calzedonia | conținutul e pentru uz personal și nu poate fi folosit fără acordul lor scris (și Intimissimi, Tezenis: același grup) |
| Freshful | interzic folosirea conținutului în alt context decât cel original; doar uz personal, necomercial |
| Profihairshop | materialele site-ului nu se folosesc sau reproduc fără permisiune scrisă |
| Sport Vision | aceiași termeni pentru Sport Vision, Buzz, Tike, Runnmore: alt context doar cu acordul lor, exploatarea ofertelor în scop comercial doar cu acord scris |
| Under Armour | aceeași clauză ca Sport Vision (alt context, ofertele în scop comercial doar cu acord scris) |
| Vivre | copierea sau utilizarea conținutului doar cu acordul lor; altfel doar uz personal, necomercial |
| Mega Image | reproducerea, chiar parțială, și chiar linkurile spre site cer acord scris |
| LPP (Reserved, Sinsay, Cropp, House, Mohito) | interzic folosirea oricărui element al site-ului în alt scop decât o comandă sau informarea despre produse |
| Trendyol | Termenii de utilizare (pct. 4.2) interzic explicit scraping-ul, roboții, crawlerele și data mining-ul fără acordul prealabil scris; robots.txt permite paginile de produs, dar termenii au prioritate |
| epantofi | regulamentul (cap. XII): conținutul, inclusiv informațiile despre produse, doar în scop personal; altfel acord scris prealabil (recitit pe 13 decembrie 2026; scos din magazinele citite) |
| Modivo | același regulament ca epantofi (aceeași firmă) |
| Secom, Nichiduța, Elvila, Litera, Nemira, Meli Melo, DyFashion, Vinimondo, Watchshop, Samsonite | folosirea fără acordul lor a oricărui element al site-ului (texte, imagini, date) se pedepsește |
| Kalenda, Dasha, Humanitas, Curtea Veche, Polirom, Bookzone | copierea sau folosirea conținutului doar cu acord scris prealabil |
| Marelbo, Mobila Laguna, Auchan, Esteto, Nissa, Bricolaj.ro, Catena | interzic folosirea conținutului în alt context decât cel original |
| AnveloShop | copierea informațiilor interzisă fără permisiune scrisă; site-ul nu poate fi reprodus |
| vidaXL | reproducerea și chiar linkurile directe (deeplink) spre pagini cer acord scris |
| Sezamo | interzic copierea conținutului „prin orice mijloace automate” fără acord scris |
| Ducfarm | interzic extragerea de informații în scop comercial fără acord |
| Librarie.net | interzic accesul cu programe de download automat fără permisiune |
| Kondela | preluarea conținutului doar cu acord scris (roboții sunt permiși în ritm uman, ca la Mobexpert) |
| Vellea Home | materialele doar pentru nevoi personale; folosirea lor în alte site-uri e interzisă |
| Dormeo, Penti | materialele site-ului se folosesc doar cu acordul lor prealabil |
| Colin's, Beautik, Sabrini, Editura Trei | reproducerea sau folosirea conținutului doar cu permisiune |
| Petmart | informațiile primite de la vânzător nu pot fi făcute publice |

Singura cale: un acord scris de acces la date (sau allowlist pentru `TagwatchBot`), fără comision și fără linkuri de afiliat. Feed-urile de afiliere sunt excluse.

## 3. Doar prin API de afiliat: exclus

- Amazon: singurul acces oficial e Creators API, care cere cont Amazon Associates (afiliere). Nu îl folosim, deci Amazon rămâne în afara Tagwatch până la un acord fără comision.

## 4. Nu / necunoscut

- Cel.ro: blochează roboții generici în robots.txt.
- Hornbach: robots.txt permite produsele, dar pagina de termeni nu și-a încărcat textul. De verificat de mână.
- Quickmobile: site în mentenanță (503) la verificare.
- OLX: anunțuri de la persoane fizice (date personale), nu se potrivește cu Tagwatch; termenii nu s-au încărcat.
- AliExpress: neverificat.
