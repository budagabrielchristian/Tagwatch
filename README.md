# Tagwatch

Urmărește prețul produselor din magazinele românești și spune dacă o reducere e reală, umflată, exagerată sau falsă, comparând cu prețul din cele 30 și 90 de zile dinainte (directiva Omnibus).

Fără comision de la magazine: linkurile duc direct la magazin, datele vin din paginile publice de produs, citite politicos (vezi [docs/surse-scraping.md](docs/surse-scraping.md)).

## Ce e în repo

| Pachet | Ce face |
|---|---|
| `apps/web` | Frontendul (Vite + React), legat de `apps/api` printr-un proxy Vite. Poate rula și singur, cu un API simulat în browser (MSW). |
| `apps/api` | Backend-ul: Fastify + Postgres (Drizzle), conturi, produse, istoric, alerte, scraper-ul în fundal. |
| `packages/shared` | Schemele Zod comune, detectorul de reduceri false (`computeVerdict`), recunoașterea linkurilor, datele demo. |
| `packages/scraper` | Scraper-ul politicos: robots.txt, o cerere la câteva secunde pe magazin, pauză de 30 de minute la blocare, parsere pentru Forit, Carrefour, Elefant, Notino, JYSK, Ozone, f64, Mobexpert, plus 17 magazine „simple” citite din JSON-LD (`simple-stores.ts`). Citește și sitemap-urile `.gz`. About You și epantofi sunt scoși deocamdată (vezi mai jos); parserele lor rămân. |

## Pornire locală

Ai nevoie doar de Node 24. Baza de date e PGlite (Postgres care rulează în Node, datele în `apps/api/data/`), deci nu trebuie instalat Postgres.

```bash
npm install
npm run dev         # API-ul (http://127.0.0.1:3000, cu scraper-ul) și frontendul (http://localhost:5173)
npm run dev:mock    # doar frontendul, cu API-ul simulat în browser, fără backend
npm test            # testele tuturor pachetelor
```

Frontendul cere `/api/…` de la aceeași adresă, iar Vite le trimite mai departe la API (`API_PROXY` schimbă ținta), așa că cookie-ul de sesiune merge fără CORS. `npm run dev` pornește frontendul abia după ce API-ul răspunde. Contul demo intră cu un clic din pagina de conectare.

Setările API-ului sunt în [`apps/api/.env.example`](apps/api/.env.example). Cu `DATABASE_URL` setat, același cod merge pe un Postgres obișnuit; migrațiile (`apps/api/drizzle/`) rulează la pornire. După o schimbare în `apps/api/src/db/schema.ts`: `npm run db:generate -w @tagwatch/api`.

## Backend: ce e gata

- **Conturi:** înregistrare, conectare, deconectare, schimbarea parolei, schimbarea numelui și emailului, ștergerea contului, exportul datelor. Parole cu argon2id, sesiuni în cookie `httpOnly` + `SameSite=Lax` (în bază doar hash-ul tokenului), limită de 10 încercări la 15 minute pe conectare, apărare CSRF (JSON obligatoriu + verificarea `Origin`).
- **Parolă uitată:** `POST /api/auth/forgot` și `POST /api/auth/reset`. Linkul e valabil o oră și închide toate sesiunile vechi. Până alegem un serviciu de email, linkul apare în consola serverului.
- **Produse:** adăugare prin link (un produs e comun tuturor celor care îl urmăresc și se citește o singură dată), listă, detaliu cu tot istoricul, verificare la cerere (cel mult o dată la 5 minute), ștergere, previzualizarea unui link lipit (titlu, preț, mărimi), pagina oricărui produs din căutare, și fără să-l urmărești (prețul se citește la deschidere, apoi o dată pe zi cât îl mai deschide cineva), poze afișate direct de pe serverul magazinului (nu le copiem), căutare după nume: întâi în produsele deja urmărite (cu preț), apoi în catalog (fără diacritice, după începutul cuvintelor: „casti” găsește „Căști”, „lego” nu găsește „Elegoo”; produsele demo le vede doar contul demo).
- **Alerte:** create, modificate, oprite, șterse (doar salvate; vezi mai jos).
- **Statistici și setări** din profil, inclusiv mărimile.
- **Scraper-ul în fundal:** la 15 secunde ia produsele scadente; magazinele merg în paralel, în același magazin cererile pleacă una câte una, la cel puțin 5 secunde (asta ne ține neblocați).
  - citire reușită → prețul zilei se salvează; următoarea citire peste o zi, sau peste 6 ore la produsele urmărite de cel puțin 3 oameni ori cu prețul schimbat în ultima săptămână;
  - un preț care sare cu peste 60% → nu-l salvăm încă; îl citim din nou peste 15 minute și îl păstrăm doar dacă se confirmă;
  - magazinul blochează sau nu răspunde → „blocat”, reîncercare peste 30 de minute (sau după `Retry-After`);
  - pagina nu se poate citi → „eșuat”, reîncercare peste 1h, apoi 4h, apoi 24h;
  - 404/410 → abia după 3 la rând „Nu se mai vinde” (un link care n-a mers niciodată, imediat), apoi reverificare săptămânală;
  - fiecare încercare e notată 30 de zile; `GET /api/stores/health` arată pe magazine reușitele, blocările și eșecurile din ultimele 24 de ore.
- **Verificarea zilnică a magazinelor** (`apps/api/src/store-check.ts`): o dată pe zi citește 3 produse cunoscute din fiecare magazin, pe banda lentă, fără să le salveze prețul. Dacă pagina nu mai are preț, sau poza ori stocul dispar de la toate trei, magazinul trece pe „changed” și primim un email la `ALERT_EMAIL` (doar când starea se schimbă: problemă, blocare, „merge din nou”). Un produs din catalog care nu se mai vinde (fără preț) e înlocuit, nu raportat. Pagina **`/admin`** (cu `ADMIN_TOKEN`) arată toate magazinele: bifă la cele care merg, problema scrisă la celelalte, plus un buton „Verifică” (`POST /api/admin/stores/check`).
- **Catalogul pentru căutare** (`apps/api/src/catalog.ts`): o dată pe săptămână citește sitemap-urile declarate în robots.txt ale fiecărui magazin cu parser și păstrează doar link, ID și nume (din sitemap sau din link), fără prețuri. Prima rulare (10 decembrie 2026): ~600.000 de produse (Ozone ~248.000, Forit ~143.000, Carrefour ~87.000, Elefant, Mobexpert, f64, JYSK; About You a fost scos pe 11 decembrie, migrația 0007). Prețul unui produs din catalog se citește abia când cineva îl urmărește (în câteva secunde). Indexul de căutare e `pg_trgm` (migrația 0005). `CATALOG=0` îl oprește; `POST /api/admin/catalog/refresh` (cu `ADMIN_TOKEN`, opțional `{"stores": [...]}`) îl recitește acum; `GET /api/stores/health` arată câte produse are fiecare magazin în catalog. Pe 13 decembrie, catalogul local avea în jur de 2,8 milioane de produse de la 26 de magazine; Motivi nu e în catalog (sitemap-urile lui n-au paginile în română).
- **Colectarea:** `npm run collect -w @tagwatch/api -- linkuri.txt` (câte un link de produs pe linie, serverul pornit, `ADMIN_TOKEN` setat în `apps/api/.env`) urmărește produsele fără utilizator, ca să strângem istoric înainte de reduceri.
- **Testul live:** `npm run live -w @tagwatch/scraper -- 3 linkuri.txt` ia câte 3 produse din sitemap-urile fiecărui magazin, le citește și scrie linkurile reușite în `linkuri.txt` (gata pentru `collect`). Ultima rulare (10 decembrie 2026): Forit, Carrefour, Elefant și JYSK 3/3; About You 0/3 (scos, vezi mai jos); Notino blocat (anti-bot, ne oprim); epantofi nu publică sitemap.
- **Contul demo și vitrina:** produse inventate (linkuri cu „demo”), regenerate la fiecare pornire; scraper-ul nu le citește niciodată.

## Ce s-a făcut recent

- **13 decembrie 2026: prețul tăiat la magazinele „simple” și verificarea zilnică.** Prețul tăiat se citește după platforma magazinului (`packages/scraper/src/listprice.ts`: Shopify, Magento, WooCommerce, Sylius și formatele Lidl și Lensa), doar din perechea al cărei preț de acum e chiar prețul din JSON-LD, ca să nu luăm prețul unui produs recomandat. Magazinele care cer mai mult au regula lor în `simple-extras.ts`: Teilor și DAAR (la reduceri, JSON-LD-ul dă prețul vechi), Bonami, Okian, MAC, Technomani, Autobon și altele. Se citește la 13 din 17 magazine „simple”, plus Elefant, epantofi, JYSK și Mobexpert. Verificarea zilnică și pagina `/admin`: vezi mai sus. Prima rulare a găsit o alarmă falsă la f64 (produse indisponibile din catalog, fără preț), de unde regula că un produs nou din catalog care nu se poate citi e doar înlocuit.
- **13 decembrie 2026: sitemap-uri `.gz`, Lidl și Motivi.** `PoliteFetcher` dezarhivează sitemap-urile `.gz` (după primii octeți ai fișierului, cel mult 50 MB de text; dintr-o arhivă citită pe jumătate păstrează linkurile întregi). Au intrat Lidl (catalog din sitemap-ul `.gz`; stocul nu-l citim, pagina spune mereu „fără stoc” pentru că Lidl nu vinde online) și Motivi (doar din link: sitemap-urile lor n-au paginile în română, deci Motivi nu e în catalog). Ceilalți 15 candidați verificați merg tehnic, dar termenii lor cer acord (vezi „Magazine noi” și „Acordul magazinelor” mai jos).
- **13 decembrie 2026: căutarea de pantofi.** „Adidas” e marcă, „adidași” e tip; „New Balance” se caută ca un singur nume, iar cărțile cu „shoes” în titlu nu mai apar. Mărimea din căutare („pantofi nike marimea 42”, „asics 42,5”) alege produsele care o au; cele cu mărimi necunoscute rămân mai jos. Același pantof vândut câte o mărime pe pagină (Elefant, Forit, Ozone) apare o dată, cu mărimile lui, iar filtrul „Mărime” merge și pe produsele din catalog (`packages/shared/src/sizes.ts`). Numele Ozone și Carrefour, care vin din linkuri fără diacritice întregi („nc l minte”), se repară dintr-o listă de cuvinte (`titles.ts`). „Shoes” răspunde în ~2,5 s, față de ~6 s.
- **13 decembrie 2026: potriviri mai sigure între magazine.** Caratele, mililitrii, greutățile, mărimile de anvelope și numerele simple nu mai trec drept model (un lanț „0.02ct” ajunsese lângă un inel „02ct”). Un cod lung ajunge singur; un model scurt („S7”) cere și marca, și tipul (`modelKey`, `sameModelScore` din `packages/shared/src/search.ts`).
- **12 decembrie: starea produselor.** Fiecare produs e nou, resigilat, recondiționat sau second-hand (`packages/shared/src/condition.ts`), cu etichetă peste tot, filtrul „Stare” în căutare și explicații la `/stare-produse`. Doar produsele noi pot primi „cel mai mic preț”. La Flip se urmărește o stare anume („Bun” … „Ca nou”), fiecare cu prețul și alerta ei. Produsele Flip citite înainte au trecut pe starea din nume (migrația 0011); dacă pagina își schimbase starea, istoricul lor vechi poate amesteca două prețuri.
- **12 decembrie: prețul la produsele fără stoc.** Arătăm „ultimul preț”: cel afișat de magazin (`sold_out_price_bani`) sau ultimul din istoric. Nu intră în istoric, verdict sau minime.
- **11 decembrie: 15 magazine „simple”.** Hornbach, Bonami, Okian, Flip, Technomani, Tefal, Springfarma, Animax, Anvelope Autobon, Hamza, Teilor, DAAR, Lensa, MAC, Obsentum. Toate sunt rânduri în [packages/shared/src/simple-stores.ts](packages/shared/src/simple-stores.ts); prețul, titlul și stocul vin din JSON-LD. Libris și iStyle au fost scoase în aceeași zi (termenii cer acord), About You la fel (vezi mai jos).
- **11 decembrie: căutarea.** Sinonime și engleză („nike shoes”, „sofa”), plural, tipul produsului ghicit din nume („samsung s25” arată telefoanele înaintea huselor), filtrele tip, marcă și „Doar cu preț citit” (`packages/shared/src/search.ts`). Pozele vin și din sitemap-urile de poze (Bonami, Teilor, DAAR); primele 6 rezultate își cer pozele imediat, iar cardurile se desenează câte 24.
- **11 decembrie: prețul în alte magazine (parțial).** Pagina produsului caută același model în catalog după nume, cel mult un rezultat pe magazin, fără accesorii (`apps/api/src/matches.ts`); „Urmărește-l și în celelalte magazine” le adaugă pe toate.
- **11 decembrie: parola uitată și testele API.** Pagina `/resetare-parola` (emailul, apoi parola nouă din link; parola nouă trebuie să difere de cea veche). Testele din `apps/api/test` acoperă conturile, CSRF, parolele, doi utilizatori pe același produs și alertele.
- **10 decembrie: viteza paginilor.** Catalogul se reindexează pe rând, cu pauze și loturi mici, deci o cerere durează în jur de 60 ms și în timpul reîmprospătării. Un produs deschis e citit imediat, pe un culoar separat (`worker.kick(id)`, culoarele `page` și `bulk`), cu prețul în 6–10 s. Pozele se cer micșorate unde magazinul permite.

## Ce a rămas de făcut

În ordinea din [PLAN.md](PLAN.md) (acolo e și motivul fiecărui pas).

1. **Găzduirea și colectarea.** Un VPS cu Docker (API + Postgres), HTTPS, `SECURE_COOKIES=1`, `DEMO_ACCOUNT=0`, backup zilnic, serverul pornit non-stop. Apoi 50–100 de produse reale urmărite pe magazin (`npm run collect`), ca să avem istoric înainte de reducerile din ianuarie: verdictul are nevoie de 30–90 de zile. Postgres separat rezolvă și vârfurile rare de 2–3 s din timpul reîmprospătării catalogului (PGlite rulează în firul serverului).
2. **Prețul tăiat la restul magazinelor „simple”.** Lipsește la 4 din 17: Tefal (afișează doar „PRP”, prețul recomandat), Hornbach, Autobon și Motivi (n-am găsit încă un produs redus). La DAAR și MAC regula e scrisă, dar neverificată pe o reducere adevărată. Un magazin nou pe Shopify, Magento, WooCommerce sau Sylius pune doar platforma în `listPrice`; altfel, o regulă în `simple-extras.ts`, cu test.
3. **Trimiterea alertelor.** Evaluarea regulilor după fiecare citire (orice scădere, sub un preț, revine în stoc, pragul minim, orele de liniște) și canalele:
   - email: un serviciu (Resend sau Brevo) în locul `consoleMailer`; tot el trimite și linkul de resetare a parolei, care acum apare doar în consola serverului;
   - Telegram: bot la @BotFather, token în `.env`; rutele `/api/channels/telegram/*` răspund deocamdată `available: false`, iar frontendul scrie „vin în curând”.
4. **Verificarea zilnică, ce lipsește:** emailul pleacă de fapt abia când alegem serviciul de email (punctul 3; până atunci alerta apare în consola serverului). HTML-ul paginilor care nu merg nu-l păstrăm: ar fi copii ale paginilor magazinului; problema scrie linkul, ca să-l deschidem noi.
5. **Magazine noi.** Candidații ușori s-au terminat. Au rămas (detalii în [docs/surse-scraping.md](docs/surse-scraping.md)):
   - **Fără sitemap cu produse găsit automat** (de căutat linkurile de mână): Fashion Days, Modivo, Hervis, Domo, Autodoc, Librarie.net, Humanitas, CCC, Penti, Colin's, Tommy Hilfiger, Office Shoes, Ecco, Samsonite, Beautik, Nespresso, Gant, Aldo, Crocs, Gerovital, Bath & Body Works, Samsung, zooplus, Auchan.
   - **De citit termenii de mână:** KIKO, Meli Melo, Dormeo, BSB (Intimissimi are termenii Calzedonia, deci cere acord). De clarificat cu ei: Bigotti, L'Occitane, Xpert Beauty.
   - **Prețul nu e în pagină** (se încarcă din JavaScript): dm, Philips. Fără browser nu se pot face, deci rămân pe dinafară. Parfois nu vinde online în România.
   - **Verificare 13 decembrie 2026** (lista Top 100 eCommerce România de la Mixtazure, din noiembrie 2026, plus nișe: edituri, mobilă, farmacii, ceasuri). Robots.txt, sitemap și o pagină de produs cerută cu `TagwatchBot`, apoi termenii citiți de mână:
     - **Trec, de adăugat:** GymBeam (termenii sunt doar de vânzare; de aflat unde e prețul, JSON-LD-ul n-are `price`) și Beautymania (termeni doar de vânzare; JSON-LD cu preț).
     - **Termenii trec, dar n-am găsit încă o pagină de produs** (sitemap lipsă sau în alt format; de căutat linkurile de mână, apoi de verificat prețul în pagină): Tommy Hilfiger (doar mențiunea de proprietate, fără interdicție), Office Shoes, Crocs și BebeBliss (termeni doar de vânzare; la BebeBliss pagina încercată a dat prea multe redirecționări), Splendor (termenii spun că prețurile sunt ale magazinelor fizice; de văzut dacă vinde online).
     - **Termenii cer acord** (o parte merg tehnic): Secom, Kalenda, AnveloShop, Marelbo, Dasha, DyFashion, vidaXL (interzice și linkurile directe), Nichiduța, Vellea Home, Kondela, Sezamo (interzice copierea automată), Mobila Laguna, Auchan, Meli Melo, Dormeo, Ducfarm (interzice extragerea în scop comercial), Elvila, Litera, Watchshop, Nemira, Vinimondo, Librarie.net (interzice „programele de download automat”), Humanitas, Colin's, Samsonite, Beautik, Petmart, Esteto, Sabrini, Polirom, Curtea Veche, Nissa, Bricolaj.ro, Editura Trei, Catena, Penti, Bookzone, Modivo (informațiile despre produse doar pentru uz personal).
     - **Ne blochează sau robots.txt interzice:** Jumbo, XXXLutz, mömax, Mirjan24, SportGuru, Megaplaza, Arabesque, Lemet (anti-bot); Zalando, Badabum, Casa Rusu, Farmacia Dona, Pharmashop, Merkury Market, Elmiplant, Proteinemania, Grupul Art (robots.txt).
     - **Fără produs sau preț găsit:** KIKO și BSB (site-ul românesc nu răspunde), Mobila Dalin, Farmec, Gerovital, Bath & Body Works, Il Passo, Pegas (nu răspunde).
     - **Termenii nu se găsesc** (pagina se încarcă doar din JavaScript sau lipsește din subsol): CCC, Hervis (acum Sports Direct), Born2Be, Gant, Nespresso, bonprix, Ecco. Aldo și Tezyo sunt ale grupului Otter (ne blochează), Mediadot e CEL (robots.txt interzice), autodoc.ro e un service auto din Cluj, nu magazinul AUTODOC.
     - **epantofi cere acord (recitit pe 13 decembrie 2026).** Regulamentul (cap. XII) permite folosirea conținutului, inclusiv a informațiilor despre produse, doar în scop personal; altfel acord scris. Același text la Modivo. Scos din `STORES` și `LIVE_STORES` (migrarea `0015_drop_epantofi`), ca About You, până la un acord; parserul rămâne.
   - Un magazin care trece regulile e un rând în `simple-stores.ts`, codul în `StoreCode`, o migrație pentru setările utilizatorilor și o linie în docs (vezi `CLAUDE.md`).
6. **Acordul magazinelor, fără comision.** Tagwatch nu folosește afilieri, deci magazinele de mai jos intră doar cu un acord scris sau un allowlist pentru `TagwatchBot`. Până atunci, adăugarea răspunde „Încă nu putem citi prețurile de la …”.
   - **Termenii cer acord** (tehnic merg): eMAG, Altex, Flanco, evoMAG, Dedeman, Mathaus, Leroy Merlin, Decathlon, Libris, iStyle, Fashion Days, Bebe Tei, Noriel, Electrolux, bsgmag, Techstar, Trendyol, Temu, Shein, Nike, Sabon, IKEA, Deichmann, Rituals, Calzedonia (cu Intimissimi), Freshful, Profihairshop, Sport Vision, Under Armour, Vivre, Mega Image, grupul LPP (Reserved, Sinsay, Cropp, House, Mohito), epantofi și Modivo (recitit pe 13 decembrie 2026; epantofi e scos) și cele din verificarea din 13 decembrie de la punctul 5. Tiparele de link pentru Libris și iStyle sunt notate în `simple-stores.ts`.
   - **Ne blochează robotul sau robots.txt nu permite:** Evomag, Makeup.ro, Pfarma, Smyk, LEGO, Zara și restul grupului Inditex, Mango, adidas, Pandora, Swarovski, Marionnaud, QuickMobile, Euro GSM, Brico Depot, Kika, Farmacia Tei, JD Sports, Skechers, New Balance și ceilalți din docs.
   - **About You** (scos pe 11 decembrie 2026): robotului nostru îi trimite pagina fără produs, deși unui browser îi trimite pagina întreagă. Nu ne dăm drept browser, deci îi cerem acces. Parserul (`packages/scraper/src/stores/aboutyou.ts`) și testele rămân; la acces, îl punem înapoi în `STORES` și `LIVE_STORES`.
   - **Amazon** e exclus cât timp singura cale e API-ul de afiliați.
7. **Legarea produselor între magazine** (continuarea „prețului în alte magazine”):
   - **Codul de bare (GTIN/EAN)** din JSON-LD, salvat la citire: potrivire sigură, fără ghicit după nume.
   - **Produsele cu mărimi** (încălțăminte, haine): după model și cod de produs, apoi aceeași mărime.
   - **Produsele fără cod de model în nume:** după ISBN la cărți, după nume și dimensiuni la mobilă.
   - **Alte variante de memorie sau culoare:** un rând „și în alte variante”.
   - **Corecturi de la utilizatori:** un buton „nu e același produs”, ca potrivirile greșite să dispară pentru toți.
   - **Un grup de produse urmărite** cu o singură alertă („oricare scade sub X”).
   - **Potrivirile salvate în bază**, nu doar 30 de minute în memorie.
8. **Titluri mai bune în catalog:** la magazinele fără nume în sitemap, titlul vine din link („Laptop hp c14p0et”) până urmărește cineva produsul.
9. **Lansarea publică:** paginile legale (confidențialitate, termeni, cookie-uri), un avocat pentru dreptul asupra bazelor de date (Legea 8/1996, vezi docs) și Sentry.

## Idei pentru mai târziu

Din căutările din 11 decembrie 2026, de la cel mai potrivit pentru Tagwatch. Primele trei sunt și în [PLAN.md](PLAN.md), faza 7.

- **Verificarea „prețului vechi” după regula celor 30 de zile.** Prețul tăiat trebuie să fie cel mai mic din ultimele 30 de zile înainte de reducere. Avem istoricul și prețul tăiat, deci putem scrie pe produs: „Prețul tăiat e mai mare decât cel mai mic preț din ultimele 30 de zile”. Consiliul Concurenței a găsit că majoritatea reducerilor de Black Friday nu erau reale; nimeni din România nu arată asta pe produs.
- **Preț mic / obișnuit / mare la orice preț, nu doar la reduceri**, cu bara „intervalul obișnuit” și locul prețului de azi pe ea (Google Shopping).
- **Pagina „Scăderi reale”**: cele mai mari scăderi verificate, pe categorii și magazine, cu filtre pentru Black Friday (Keepa, PriceRunner). Bună și pentru vizitatorii fără cont.
- **Raportul de Black Friday**: câte reduceri au fost reale, pe magazine (cum a făcut Pickly). Bun pentru presă.
- **Pagina fiecărui magazin, cu „scorul de sinceritate”**: câte reduceri au fost reale, cât de des schimbă prețul, reducerea medie reală.
- **Extensie de browser** cu istoricul și verdictul pe pagina magazinului (Keepa, Istoric Prețuri, xPrice, Pricy). Cere grijă la confidențialitate: trimitem doar linkul produsului cerut.
- **Pe pagina produsului:** „Cumpără acum sau așteaptă?” spus cinstit din istoric, fără predicții („în ultimele 90 de zile a fost mai ieftin de 4 ori, ultima dată acum 12 zile”); de câte zile ține prețul; istoricul cu perioadă la alegere și cât de des schimbă magazinul prețul; prețul pe unitate (lei/kg, lei/100 ml) și „micșorarea ambalajului”; istoricul ca CSV.
- **Alerte:** pe o perioadă („urmărește 30 de zile și anunță-mă la minimum 15%”, Honey Droplist); pe cuvinte („o reducere reală la «televizor 55»”), potrivite cu catalogul; rezumat zilnic sau săptămânal pe email; notificări în browser și flux RSS pe produs.
- **Răsfoire și liste:** pe categorii și magazine, cu sortarea „cel mai sub prețul obișnuit”; „Populare acum”; compararea a două produse alăturat; liste de produse care se pot trimite altcuiva (de exemplu cadouri).
- **Indicele prețurilor** pe categorii, lunar (cum publică PriceSpy). Bun pentru presă.
- **Mai târziu:** prețul total, cu transportul; scanarea codului de bare în magazinul fizic, din telefon; vot pe reduceri, comentarii și „raportează un preț greșit” (cer moderare).
- *De legat, nu de copiat*: pentru alimente există Monitorul prețurilor al Consiliului Concurenței (în jur de 30.000 de produse din supermarketuri); putem trimite spre el, nu-l preluăm.

Site-uri asemănătoare din România: Compari.ro (comparare, istoric, alertă sub un preț; promovează doar magazine partenere), Istoric Prețuri (site și extensie), Pricy și xPrice (extensii), Pickly (analize de Black Friday). Din afară: Keepa și CamelCamelCamel (doar Amazon), PriceSpy/Prisjakt, idealo, Geizhals, PriceRunner, Google Shopping, Honey. Toți câștigă din comisioane sau reclame; Tagwatch rămâne fără comision.
