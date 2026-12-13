# Plan de implementare: tracker de prețuri cu alerte și detectare de reduceri false

Urmărește produse din magazine românești, păstrează istoricul de preț, trimite alerte și detectează reducerile false (de exemplu, prețul umflat înainte de Black Friday). Părțile grele: scraping politicos și robust, plus procesarea în fundal.

Numele proiectului: **Tagwatch**. Starea la zi și pornirea locală sunt în [README.md](README.md); sursele și regulile de scraping în [docs/surse-scraping.md](docs/surse-scraping.md). Planul de față spune **de ce** și **ce urmează**.

Actualizat: 10 decembrie 2026.

---

## 0. Decizii de bază

**Stack: TypeScript peste tot**, într-un monorepo cu npm workspaces. Aceleași scheme Zod (`packages/shared`) validează datele în scraper, în API și în frontend.

- **Fastify + Zod** pentru API, **Drizzle** pentru bază. Local rulează pe **PGlite** (Postgres în Node, datele în `apps/api/data/`), fără nimic de instalat; cu `DATABASE_URL` același cod merge pe Postgres. Migrațiile (`apps/api/drizzle/`) rulează la pornire.
- **Scraper-ul în același proces cu API-ul** (`apps/api/src/worker.ts`), cu coada ținută în bază (`products.next_check_at`). Am renunțat la Redis + BullMQ: la volumul nostru (sute–câteva mii de produse) e infrastructură în plus fără câștig. Revenim la o coadă separată doar dacă un singur proces nu mai ține pasul.
- **fetch + parsere pe JSON-LD și HTML** în `packages/scraper`, cu `PoliteFetcher` (robots.txt, ritm per magazin, pauză la blocare). **Fără Playwright**: dacă un preț apare doar prin JavaScript, notăm „Nu există date” sau cerem acces.
- Frontend: **React + Tailwind v4 + Motion + TanStack Query**, în `apps/web`. Vorbește cu API-ul real prin proxy-ul Vite; `npm run dev:mock` îl pornește singur, pe MSW.
- Conturi: **argon2id**, sesiuni în cookie `httpOnly`, apărare CSRF prin JSON obligatoriu + verificarea `Origin`.
- **Imparțial, fără afilieri:** nu folosim programe de afiliere, feed-uri sau linkuri de afiliat (2Performant, Profitshare, Amazon Associates) și nu primim comision. Linkurile duc direct la magazin. Magazinele care interzic sau blochează scraping-ul intră doar printr-un acord direct de acces la date, fără comision.
- Notificări: **email** (Resend sau Brevo) și **Telegram**. Deocamdată nimic nu pleacă: emailurile apar în consolă, Telegram răspunde `available: false`.
- Teste: **Vitest** peste tot.

**Magazinele s-au schimbat față de planul inițial.** eMAG interzice extragerea automată, Altex nu răspunde robotului nostru, iar Amazon dă acces doar prin API-ul de afiliați, pe care nu-l folosim. Am început cu magazinele care permit și răspund: Forit, Carrefour, Elefant, JYSK, Ozone, f64 și Mobexpert, plus Notino, mai instabil. About You (nu ne trimite produsul) și epantofi (termenii cer acord) au fost scoși, cu parserele păstrate. Analiza completă e în `docs/surse-scraping.md`.

**Cel mai important lucru rămâne același:** detectarea reducerilor false are nevoie de istoric **dinainte** de reducere. Colectarea (`npm run collect`) trebuie să ruleze cât mai devreme, pe un server lăsat pornit.

---

## 1. Arhitectură

```
[apps/web] ──proxy Vite /api──► [apps/api: Fastify] ──► Postgres / PGlite
                                       │                    ▲
                                       │ produs nou → citire imediată
                                       ▼                    │
                                [Worker, același proces] ───┘
                                  la 15 s: produsele scadente
                                  └─► PoliteFetcher (packages/scraper)
                                        robots.txt · ≥5 s între cereri pe magazin
                                        magazinele în paralel · pauză 30 min la blocare
```

O citire trece prin: robots.txt → fetch → detectare blocare → parsare (JSON-LD, apoi HTML) → validare → salt suspect? → salvarea prețului zilei → programarea următoarei citiri → (urmează) evaluarea alertelor.

### Structura proiectului

```
apps/
  web/                 frontendul; real prin proxy sau pe mock-uri MSW (dev:mock)
  api/
    src/routes/        account.ts, products.ts, admin.ts (health + collect)
    src/worker.ts      scraper-ul în fundal (programare, retry, suspect, gone)
    src/db/schema.ts   schema Drizzle; drizzle/ are migrațiile
    src/seed.ts        contul demo și vitrina (produse inventate, „demo” în link)
packages/
  shared/              scheme Zod, recunoașterea linkurilor, detectorul de reduceri, datele demo
  scraper/
    src/fetcher.ts     PoliteFetcher: robots, ritm, blocări, Retry-After
    src/stores/*.ts    un parser per magazin
    src/live-cli.ts    test live pe produse luate din sitemap
    test/              fixture-uri HTML și teste offline
docs/surse-scraping.md ce magazine putem citi și cum
```

---

## 2. Model de date (implementat)

```
users, sessions, password_resets

products(id, store, external_id, url, title, currency,
         variant, variants jsonb,           -- mărimea urmărită și lista mărimilor
         state,                             -- queued | fetching | ok | blocked | failed | gone
         last_checked_at, next_check_at, last_error,
         failures, misses, suspect_price_bani,
         collect bool,                      -- urmărit fără utilizator, pentru istoric
         showcase bool, demo bool, image_url)

price_points(product_id, day, price_bani, list_price_bani, in_stock)   -- un rând pe zi
user_products(user_id, product_id)          -- un produs e comun tuturor celor care îl urmăresc
watches(id, user_id, product_id, rule jsonb, min_drop_pct, active)
scrape_attempts(product_id, store, outcome, duration_ms, error, at)   -- păstrat 30 de zile
```

- **Prețurile în bani (int), nu float.**
- **Un preț pe zi**, nu fiecare observație. Detectorul lucrează pe zile, iar `scrape_attempts` păstrează jurnalul tehnic.
- **`list_price`** e prețul tăiat afișat de magazin, cât îl publică magazinul (`STORE_DATA` spune unde lipsește: Hornbach, Tefal, Autobon). Lipsa apare în interfață ca „Nu există date”, nu ca „fără reducere”.
- **Mărimi:** un produs cu mărimi se urmărește **pe mărimea aleasă**, nu pe cea mai ieftină. Utilizatorul o alege la adăugare, iar prețul, stocul și alertele sunt ale ei. Preferințele de mărimi stau în profil.
- **Pozele magazinelor doar prin link, nu copiate** (decizie din 10 decembrie 2026): păstrăm adresa pozei, iar browserul o cere de la magazin, fără referrer. Dacă un magazin obiectează, îi arătăm numele în loc de poză. Fără descrieri. Pozele din vitrina demo sunt fotografii libere, cu credite.
- **Încă lipsesc:** `alerts_sent` (deduplicarea alertelor) și `discount_verdicts`/`price_daily` (verdictele se calculează acum la cerere, din `price_points`).

---

## 3. Scraping (partea grea #1): ce e gata

### 3.1 Un parser per magazin

`packages/scraper/src/stores/*.ts`: Forit, Carrefour, Elefant, Notino, About You, epantofi, JYSK (plus itGalaxy, care ne blochează). Fiecare primește HTML-ul și întoarce `{ title, priceBani, listPriceBani, inStock, variant, variants }`, validat. `parseProductUrl` (în `shared`) recunoaște linkurile și scoate ID-ul, ca un produs adăugat de 10 oameni să fie citit o singură dată.

Strategiile de extragere, în ordinea preferinței: **JSON-LD**, apoi JSON-ul de stare din pagină, apoi selectori HTML. Ce se citește de la fiecare magazin e în tabelul din `docs/surse-scraping.md`.

### 3.2 Reguli implementate

- robots.txt respectat (`DisallowedError`); doar pagini de produs, găsite prin sitemap; fără căutare, filtre sau `/ajax/`.
- Cel puțin 5 secunde între cereri pe același magazin; magazinele merg în paralel.
- 429, 403 sau pagină de verificare → `blocked`, pauză 30 de minute pe tot magazinul (sau `Retry-After`). **Nu ocolim blocările.**
- Salt de peste 60% → `suspect`, recitire peste 15 minute, salvat doar dacă se confirmă.
- Eșec de parsare → reîncercare după 1h, 4h, apoi 24h.
- 404/410 → abia după 3 la rând „Nu se mai vinde”, apoi reverificare săptămânală.
- Frecvență: o dată pe zi; la 6 ore pentru produsele urmărite de cel puțin 3 oameni sau cu prețul schimbat în ultima săptămână; jitter 10%.
- `GET /api/stores/health`: reușite, blocări, eșecuri pe magazin în ultimele 24 de ore.

### 3.3 Ce mai trebuie

- **Canary zilnic:** 3 produse cunoscute pe magazin; alertă către noi când un parser pică (semn că s-a schimbat pagina).
- **HTML-ul paginilor eșuate salvat**, ca să devină fixture după reparare.
- **About You:** pagini fără preț în date; de verificat pe produse care se vând acum.
- **epantofi** (scos, termenii cer acord): cum se alege mărimea prin link (prețul era „de la”).
- **Altex, eMAG și ceilalți din secțiunea 2 a `docs/surse-scraping.md`:** doar cerere de acces (allowlist sau acord scris), fără comision. **Amazon:** exclus, cât timp singura cale e API-ul de afiliați. Până atunci, adăugarea răspunde „Încă nu putem citi prețurile de la …”.

---

## 4. Procesare în fundal (partea grea #2)

Gata: worker-ul în proces (vezi 3.2), coada în bază, citirea imediată a produselor noi, colectarea fără utilizator (`POST /api/admin/collect`, protejat de `ADMIN_TOKEN`), curățarea jurnalului după 30 de zile.

**Catalogul de căutare** (`apps/api/src/catalog.ts`): săptămânal, pe fiecare magazin, citește sitemap-urile din robots.txt (maximum 80 de fișiere, sărind peste cele de imagini, articole, categorii) prin același `PoliteFetcher`, deci cu același ritm. Păstrează doar link, ID, nume și, unde sitemap-ul o dă, adresa pozei; prețurile nu. Să citim prețul a sute de mii de pagini zilnic ar însemna exact extragerea în masă pe care o evităm (ritm politicos, dreptul asupra bazelor de date). Un produs ieșit din sitemap e scos din catalog doar după o trecere completă, fără erori; o trecere eșuată se reîncearcă după 12 ore.

**Pagina unui produs neurmărit:** din căutare se poate deschide orice produs. Serverul îl creează fără legătură cu contul (`viewed_at`), iar worker-ul îl citește doar cât a fost deschis în ultima zi, o dată pe zi. Așa pagina are preț și poză fără să citim tot catalogul; istoricul zilnic începe abia când cineva îl urmărește.

De făcut:

- **Alerte**, evaluate imediat după salvarea prețului zilei:
  - reguli: orice scădere (cu prag minim opțional), sub un preț țintă, revine în stoc;
  - orele de liniște din setări (mesajele se amână, nu se pierd);
  - anti-spam: `alerts_sent` unic pe (watch, zi) și cooldown de 24h, cu excepția cazului în care prețul coboară sub ultimul notificat;
  - canale: email prin Resend/Brevo în locul `consoleMailer`; Telegram prin bot (@BotFather, token în `.env`).
- **Verdictele noaptea**, salvate, ca lista de produse să nu le recalculeze la fiecare cerere.
- **Monitorizare:** pagina internă de health în frontend (API-ul există), Sentry pentru excepții.

---

## 5. Detectarea reducerilor false

**Baza legală:** Directiva Omnibus (art. 6a din Directiva 98/6/CE, transpusă și în România) cere ca, la anunțul unei reduceri, prețul de referință să fie cel mai mic preț din ultimele 30 de zile **dinaintea reducerii**. Detectorul merge mai departe: compară și cu prețul de acum 1–3 luni. Așa prinde și trucul legal de a crește prețul cu peste 30 de zile înainte de Black Friday.

**Ferestrele pornesc de la prima zi a reducerii, nu de la azi.** Altfel, după câteva zile de reducere, minimul pe ultimele 30 de zile ar include chiar prețul redus, iar orice reducere reală ar ieși „falsă”. Prima zi a reducerii (`since`) e prima dintre zilele consecutive cu preț tăiat, mergând înapoi de azi (maximum 60).

Implementarea e în `packages/shared/src/verdict.ts`, cu teste. Pe scurt:

```ts
function computeVerdict(history: PricePoint[], today: string): Verdict | null {
  if (!isDiscounted(history[today])) return null;              // azi nu e anunțată nicio reducere
  const since = firstDayOfCurrentDiscount(history, today);     // max. 60 de zile înapoi

  const before30 = prices(since - 30, since - 1);              // cele 30 de zile dinaintea reducerii
  const base     = prices(since - 90, since - 31);             // prețul „normal”, înainte de o eventuală umflare
  if (before30.length / 30 < 0.7 || base.length / 60 < 0.5) return "DATE_INSUFICIENTE";

  const min30 = Math.min(...before30);
  const peak30 = Math.max(...before30);
  const normal = median(base);
  const advertised = 1 - price / listPrice;
  const real = 1 - price / normal;

  if (price >= min30 * 0.99) return "FALSA";                   // nu e sub minimul din cele 30 de zile
  if (peak30 >= normal * 1.1 && real < 0.03) return "UMFLATA"; // prețul a fost crescut înainte
  if (advertised > 2 * Math.max(real, 0)) return "EXAGERATA";  // reducerea există, dar e mai mică decât pare
  return "REALA";
}
```

Zilele fără stoc nu se numără ca date. Magazinele la care nu citim prețul tăiat (Hornbach, Tefal, Autobon) nu pot avea verdict: pagina spune asta explicit.

**Exemplu:** un produs costă 2.000 lei din august, crește la 2.500 pe 20 octombrie, iar de Black Friday apare „−20%” la 2.000. Verdictul e `UMFLATA`: anunțat −20%, real 0%.

**Afișare** (gata): graficul cu banda celor 30 de zile dinaintea reducerii și linia prețului „normal”, diferența față de prețul normal, o propoziție de explicație.

**Validare:**

- Seriile sintetice cu verdict cunoscut (`packages/shared/src/demo.ts`) sunt teste și alimentează contul demo.
- După prima campanie reală (reducerile de ianuarie) verifici manual 20–30 de cazuri.
- Parametrii (30/90 de zile, 10%, de 2 ori) se calibrează pe date reale; sunt toți în `VERDICT_THRESHOLDS`.

---

## 6. API și frontend

Contractul e în `packages/shared/src/schemas.ts`. API-ul real și mock-urile MSW răspund la aceleași rute:

- **Conturi:** `/api/me` (GET, PATCH, DELETE), `/api/auth/register|login|demo|logout|forgot|reset`, `/api/me/password|settings|stats|export`.
- **Produse:** `GET/POST /api/products`, `GET/DELETE /api/products/:id` (orice produs se poate vedea cu cont; `tracked: false` când nu-l urmărești), `POST /api/products/open` (pagina unui produs din catalog, fără să-l urmărești; cel mult 60 de produse noi pe oră pe cont), `POST /api/products/:id/refresh` (cel mult o dată la 5 minute), `GET /api/preview?url=` (titlu, preț și mărimi pentru un link lipit), `GET /api/search?q=` (produsele urmărite, apoi catalogul din sitemap-uri; marcate `source: "catalog"`, fără preț), `GET /api/showcase`.
- **Alerte:** `GET/PUT /api/watches`, `PATCH/DELETE /api/watches/:id`, `/api/channels/telegram[/link|confirm|unlink]`.
- **Intern:** `GET /api/stores/health` (și mărimea catalogului), `POST /api/admin/collect`, `POST /api/admin/catalog/refresh`.

Pagini: acasă (vitrina pentru vizitatori, lista proprie pentru cei conectați), căutare cu filtre `/cautare` (magazin, mărime, sortare, reducere), detaliul produsului (grafic, verdict, prețul în fiecare magazin, alertă), alerte, profil (setări, mărimi, statistici, export, ștergere), conectare și cont nou.

**Lipsesc în frontend:** pagina „Ai uitat parola?” (`/resetare-parola?token=…`, API-ul e gata), pagina de health per magazin, paginile legale.

---

## 7. Faze

Gata (până pe 11 decembrie 2026): frontendul, schemele comune și detectorul; scraper-ul politicos cu 25 de magazine
(10 cu parser propriu, 15 „simple” din tabel); catalogul din sitemap-uri (~2 milioane de produse); API-ul cu conturi,
produse, mărimi, alerte salvate, resetarea parolei și 48 de teste; pagina oricărui produs fără urmărire; pozele prin
link; paginile rapide (citire urgentă, catalog pe rând).

Ce urmează, în ordine. Fiecare fază e utilă singură; ordinea vine din ce ne costă să amânăm.

| Faza | Ce livrezi | De ce acum |
|---|---|---|
| 1 | **Găzduire și colectare:** VPS cu Docker (API + Postgres), HTTPS, `SECURE_COOKIES=1`, `DEMO_ACCOUNT=0`, backup zilnic; serverul pornit non-stop, cu 50–100 de produse urmărite pe magazin | Verdictul are nevoie de 30–90 de zile de istoric, iar fiecare zi fără server e istoric pierdut. Postgres scoate și ultimele încetiniri (PGlite rulează în firul serverului). Reducerile de ianuarie trebuie prinse. |
| 2 | ~~**Prețul tăiat la magazinele „simple”**~~ Gata (13 decembrie 2026), împreună cu Elefant, epantofi și JYSK; lipsește la Hornbach, Tefal, Autobon și Motivi (README, punctul 2; detalii în `docs/surse-scraping.md`) | Fără preț tăiat nu există verdict. E diferența dintre „urmărim prețul” și „spunem dacă reducerea e reală”. |
| 3 | **Trimiterea alertelor:** evaluarea regulilor după fiecare citire, ore de liniște, fără dubluri; email (Resend sau Brevo) și Telegram | Alertele sunt motivul pentru care cineva își face cont; acum se salvează, dar nu pleacă. |
| 4 | **Ținerea magazinelor în viață:** făcut pe 13 decembrie: verificarea zilnică a 3 produse cunoscute pe magazin (`store-check.ts`), alertă pe email (`ALERT_EMAIL`) când starea se schimbă, pagina `/admin`. HTML-ul eșecurilor nu-l păstrăm (copii ale paginilor magazinului). Rămâne doar serviciul de email, din faza 3 | Cu 25 de magazine, unul se strică aproape sigur în fiecare lună; fără verificare aflăm de la utilizatori. |
| 5 | **Mai multe magazine, după efort:** termenii citiți de mână: Intimissimi, KIKO, Meli Melo, Dormeo, BSB; magazinele fără sitemap cu produse găsit automat (README, punctul 5). Făcut pe 13 decembrie: sitemap-urile `.gz`, Lidl și Motivi; ceilalți 15 din vechile grupe (a)–(c) au termeni care cer acord și au trecut la faza 6 | Lista de candidați „ușori” s-a terminat: restul cer muncă de mână sau acord. Fiecare magazin intră doar după regulile din `docs/surse-scraping.md`. |
| 6 | **Cereri de acces fără comision:** eMAG, Altex, Flanco, Dedeman, Decathlon, Libris, iStyle, About You și ceilalți din „Doar cu acordul lor” | Răspunsurile durează săptămâni; scrisoarea se poate trimite oricând, în paralel cu restul. |
| 7 | **Ce face Tagwatch diferit, pe pagini publice:** verificarea regulii celor 30 de zile pe fiecare produs redus; prețul de azi față de intervalul obișnuit; pagina „Scăderi reale”; scorul de sinceritate al fiecărui magazin; raportul de reduceri reale (Black Friday, ianuarie) | Are nevoie de istoric (faza 1) și de prețul tăiat (faza 2). Aduce vizitatori fără cont și presă. |
| 8 | **Lansarea publică:** pagini legale (confidențialitate, termeni, cookie-uri), un avocat pentru dreptul asupra bazelor de date, Sentry | Înainte să anunțăm site-ul. |
| 9 | **Calibrarea verdictelor** pe reducerile de ianuarie; verdicte salvate noaptea | După ~30–90 de zile de date. |
| Mai târziu | Același produs în alte magazine după cod de bare (după nume e gata, vezi README punctul 8); alertă pe cuvinte („televizor 55”); rezumat pe email; extensie de browser; răsfoire pe categorii; prețul pe unitate | Ideile din README, punctul 12. |

**Reparații mici, oricând:** mesajul „robots.txt nu permite …/robots.txt” când robots.txt n-a putut fi citit;
lista de sub căutare deschide și ea pagina produsului (acum doar îl urmărește); un produs fără preț pe pagină apare
„Fără stoc” (ar trebui „Magazinul nu afișează prețul”); titlurile din link în catalog, până la prima citire; numele de la Technomani se termină în „ - Technomani.ro”. Test live pe 11 decembrie 2026: toate cele 15 magazine noi, 30 din 30 de produse citite.

---

## 8. Riscuri

- **Termeni și drept:** Tagwatch va fi folosit comercial, deci contează și dreptul „sui generis” asupra bazelor de date (Directiva 96/9, Legea 8/1996). Înainte de lansare: avocat, plus acord scris unde se poate (fără afiliere). Peste tot: volum mic, fără ocolirea blocărilor, fără republicarea datelor, imaginilor (pozele se afișează doar prin link, de pe serverul magazinului) sau descrierilor.
- **Acoperire mai mică fără afilieri:** eMAG, Amazon și alții pot lipsi mult timp. Compensăm cu magazinele care permit citirea, cu căutarea în cataloagele lor și cu cereri directe de acces.
- **Blocări tehnice:** multe magazine (Altex, PC Garage, Dr. Max etc.) blochează roboții chiar dacă termenii permit. Răspunsul e cererea de acces, nu ocolirea.
- **Schimbări de layout:** le acoperă ordinea strategiilor de extragere, fixture-urile și verificarea zilnică a magazinelor (`apps/api/src/store-check.ts`, pagina `/admin`).
- **Date lipsă pe magazin:** fără preț tăiat nu există verdict; fără stoc publicat, stocul apare „Nu există date”.
- **Lipsa istoricului:** fără 30–90 de zile de date, detectorul răspunde `DATE_INSUFICIENTE`. De asta colectarea e faza următoare.
- **Un singur proces:** API-ul și worker-ul cad împreună. La volumul actual e acceptabil; separăm worker-ul dacă crește volumul sau dacă scraper-ul încetinește API-ul.
