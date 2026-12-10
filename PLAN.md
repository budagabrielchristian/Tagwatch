# Plan de implementare: tracker de prețuri cu alerte și detectare de reduceri false

Urmărește produse de pe eMAG, Altex și Amazon, păstrează istoricul de preț, trimite alerte și detectează reducerile false (de exemplu, prețul umflat înainte de Black Friday). Părțile grele: scraping robust și procesarea în fundal.

Numele proiectului: **Tagwatch**.

---

## 0. Decizii de bază

**Stack: TypeScript peste tot**, într-un monorepo cu npm workspaces. Aceleași scheme Zod validează datele în scraper, în API și în frontend.

- **Fastify + Zod** pentru API, **PostgreSQL + Drizzle** pentru istoric (migrații cu `drizzle-kit`), **Redis** pentru cozi.
- **BullMQ** pentru procesarea în fundal: job schedulers în loc de cron, rate limit și retry incluse. **Bull Board** pentru monitorizare.
- **fetch (undici) + Cheerio** pentru scraping. **Playwright** doar ca fallback.
- Frontend: **React + Tailwind v4 + Motion + TanStack Query**, în `apps/web`. E deja construit și rulează pe date simulate (MSW).
- Notificări: bot de **Telegram** (cel mai simplu), apoi email.
- Teste: **Vitest** peste tot.
- Postgres și Redis în **Docker Compose**. Node, BullMQ și Playwright rulează și nativ pe Windows, deci API-ul și workerii pot porni direct, fără container, în dezvoltare.

**Ordin de mărime:** 2.000 de produse × 6 verificări pe zi înseamnă 12.000 de request-uri pe zi, cam unul la 7 secunde, împărțit pe 3 site-uri. Un rate limit politicos acoperă asta, nu ai nevoie de infrastructură mare.

**Cel mai important lucru:** detectarea reducerilor false are nevoie de istoric **dinainte** de reducere. Pornește colectarea din prima săptămână, chiar fără UI. Datele sunt resursa pe care nu o poți recupera mai târziu.

---

## 1. Arhitectură

```
[Frontend] ─► [Fastify] ─► PostgreSQL ◄────────────────────────────┐
                  │ (produs nou → scrape prioritar)                │
                  ▼                                                │
[BullMQ scheduler] ─► Redis ─► scrape-emag    ─► worker HTTP ──────┤
 (dispatch 1/min)           ─► scrape-altex   ─► worker HTTP ──────┤
                            ─► scrape-amazon  ─► worker HTTP ──────┤
                            ─► scrape-browser ─► worker Playwright ┤
                            ─► alerts         ─► notifier (Telegram/email)
                            ─► analytics      ─► agregări zilnice, verdicte
```

Un job trece prin pașii: fetch → detectare blocare → parsare → validare → salvare observație → evaluare alerte → job de notificare, dacă e cazul.

### Structura proiectului

```
apps/
  web/                    frontend (React, Tailwind, Motion, TanStack Query); gata, pe mock-uri MSW
  api/                    rute Fastify, validare Zod
  worker/
    scraping/adapters/    emag.ts, altex.ts, amazon.ts
    scraping/http.ts      client, timeout, detectare blocare, circuit breaker
    scraping/browser.ts   pool Playwright
    queues/               dispatch, scrape, alerts, analytics (BullMQ)
packages/
  shared/                 scheme Zod, parsarea URL-urilor, detectorul de reduceri; gata, cu teste
  db/                     schema Drizzle, migrații
fixtures/emag/*.html      HTML real salvat pentru testele de parsare
fixtures/altex/*.html
fixtures/amazon/*.html
docker-compose.yml        Postgres + Redis
```

---

## 2. Model de date

```sql
stores(id, code)                       -- 'emag', 'altex', 'amazon_de'

products(id, store_id, external_id, canonical_url, title,
         status,                       -- active | unavailable | broken
         check_every interval, next_check_at timestamptz,
         consecutive_failures int,
         UNIQUE (store_id, external_id))

price_observations(id, product_id, observed_at,
         price_bani int, list_price_bani int NULL,   -- prețul tăiat afișat
         currency, in_stock bool, seller text, parser_version text)
         -- INDEX (product_id, observed_at DESC)

scrape_attempts(id, product_id, at, outcome, http_status, duration_ms, error)
         -- outcome: ok | blocked | not_found | parse_error | timeout

watches(id, user_id, product_id, rule jsonb, min_drop_pct, active)
         -- rule: { kind: any_drop } | { kind: below, targetBani } | { kind: restock }

alerts_sent(watch_id, observation_id, sent_at, UNIQUE (watch_id, observation_id))

discount_verdicts(product_id, computed_at, verdict, since date, advertised_pct, real_pct, details jsonb)
```

- **Prețurile în bani (int), nu float.**
- **Salvezi fiecare observație**, nu doar schimbările de preț. La volumul de mai sus ies cam 4 milioane de rânduri pe an, ceea ce Postgres duce fără probleme. Așa poți arăta că produsul a stat la prețul X timp de N zile.
- **`list_price`** e prețul tăiat afișat de magazin. Detectarea reducerilor se bazează pe el.
- **`price_daily`** e un view materializat cu minimul și prețul de închidere pe zi, doar pentru zilele cu stoc. Îl folosești pentru grafice și pentru analiză.
- **Fără imagini și descrieri:** nu stocăm și nu republicăm imaginile sau textele magazinelor. Interfața arată doar titlul și un chip text cu magazinul.
- **Marketplace:** la eMAG și Amazon același produs poate avea mai mulți vânzători. Decide de la început dacă urmărești oferta principală sau pe cea mai ieftină.

---

## 3. Scraping robust (partea grea #1)

### 3.1 Un adapter per magazin

```ts
interface StoreAdapter {
  code: StoreCode;
  matches(url: string): boolean;
  canonicalize(url: string): { externalId: string; canonicalUrl: string };
  fetch(url: string): Promise<FetchResult>;        // HTTP sau browser
  parse(html: string): ProductSnapshot;            // validat cu Zod
}
```

`canonicalize` scoate parametrii de tracking și extrage ID-ul: `/pd/<cod>/` la eMAG, `/cpd/<cod>/` la Altex, `/dp/<ASIN>` la Amazon. Așa, același produs adăugat de 10 utilizatori se verifică o singură dată. Partea asta există deja, cu teste: `parseProductUrl` din `packages/shared/src/url.ts`.

### 3.2 Strategii de extragere, de la cea mai stabilă la cea mai fragilă

1. **JSON-LD** (`<script type="application/ld+json">` cu `Product`/`Offer`): e standard și se schimbă rar.
2. **JSON-ul de stare din pagină** (`__NEXT_DATA__`, `window.__INITIAL_STATE__` etc.).
3. **API-ul intern** pe care îl cheamă pagina. Îl găsești în DevTools, la tab-ul Network.
4. **Selectori CSS** (Cheerio).
5. **Playwright**, doar dacă prețul apare exclusiv prin JavaScript.

Verifică la fiecare site ce expune de fapt. Parserul încearcă strategiile în ordine și înregistrează care a reușit. Dacă eMAG trece brusc de la JSON-LD la selectori, e un semn timpuriu că s-a schimbat pagina.

### 3.3 Validare

- Parsezi formatul românesc: `1.299,99 lei` devine `129999` bani. La eMAG, zecimalele sunt într-un `<sup>`.
- Verifici cu Zod că prețul e > 0 și moneda e cea așteptată.
- Dacă prețul se schimbă cu peste 60% față de ultima observație, îl marchezi `suspect` și îl verifici din nou peste 15 minute, înainte de orice alertă. Așa eviți alertele declanșate de erori de parsare.

### 3.4 Rețea și politețe

- Timeout-uri explicite (`AbortSignal.timeout`). Retry-ul îl face BullMQ: `attempts` plus `backoff` exponențial, cu jitter. La 429, respecți `Retry-After` și amâni jobul (`moveToDelayed`).
- **Rate limit per domeniu** prin limiter-ul cozii BullMQ: un request la 3–5 secunde, maximum 1–2 simultan pe site (`concurrency` al workerului).
- **Circuit breaker per domeniu:** după N eșecuri la rând, pui coada domeniului pe pauză 30 de minute (`queue.pause()`).
- **Pagini de blocare sau CAPTCHA:** le marchezi `blocked`, nu `parse_error`. Răspunsul e să aștepți, nu să le ocolești.
- Nu descarci imagini și CSS. Respecți `robots.txt`: la Altex, `/cauta/` e interzis, deci nu folosești căutarea lor.

### 3.5 Amazon e un caz aparte

Termenii Amazon interzic explicit scraping-ul, iar protecția anti-bot e cea mai agresivă dintre cele trei. Opțiunile, în ordinea preferinței:

1. **API-ul oficial pentru afiliați.** Cere cont de Associates cu vânzări calificate. Verifică varianta actuală, pentru că Amazon tot schimbă programul.
2. **Volum foarte mic:** 1–2 verificări pe zi, acceptând că unele vor eșua.
3. În documentație îl prezinți ca sursă „best effort”.

Prețurile de pe amazon.de etc. sunt în EUR. Păstrezi moneda originală și convertești la afișare cu cursul BNR (XML zilnic).

### 3.6 Teste și canary

- **Fixture-uri:** salvezi HTML-ul real pentru 5–10 produse per magazin în `fixtures/`. Testele Vitest pe parsere rulează offline, în câteva secunde.
- **La fiecare `parse_error` în producție** salvezi HTML-ul brut. După ce repari parserul, el devine fixture nou.
- **Canary zilnic:** 3 produse cunoscute per magazin. Dacă parsarea pică, primești tu alertă pe Telegram și afli de schimbarea de layout înaintea utilizatorilor.

---

## 4. Procesare în fundal (partea grea #2)

- **Programarea verificărilor:** fiecare produs are `next_check_at`. Un job scheduler BullMQ (`upsertJobScheduler`, la fiecare minut) rulează `dispatch-due`:

  ```sql
  SELECT id FROM products
  WHERE status = 'active' AND next_check_at <= now()
  FOR UPDATE SKIP LOCKED LIMIT 500;
  ```

  Produsele găsite intră în coada domeniului lor. `next_check_at` se mută imediat înainte, cu jitter, ca să nu fie trimise de două ori.

- **Frecvență adaptivă:**
  - Produsele volatile sau urmărite de mulți utilizatori: la 2–4 ore.
  - Produsele stabile: o dată pe zi.
  - Mai des în săptămânile dinaintea marilor campanii.
  - După eșecuri: backoff de 1h, apoi 4h, apoi 24h. Dacă primești 404 de mai multe ori, produsul devine `unavailable`.

- **Cozi separate per domeniu, plus una pentru Playwright.** Un site blocat sau un browser lent nu oprește restul.

- **Idempotență:** jobul primește `jobId: scrape:{productId}`. BullMQ nu adaugă un al doilea job cu același ID cât timp primul așteaptă sau rulează.

- **Coadă prioritară** pentru produsele abia adăugate (`priority: 1`): utilizatorul vede primul preț în câteva secunde. Frontend-ul arată deja stările „În coadă → Se citește prețul → Gata”.

- **Alerte:**
  - Se evaluează imediat după salvarea observației.
  - Condiții: orice scădere (opțional, de cel puțin X%), preț sub o țintă, revenire în stoc.
  - Anti-spam: `alerts_sent` e unic pe perechea (watch, observație). Plus un cooldown de 24h per watch, cu excepția cazului în care prețul scade sub ultimul preț notificat.

- **Joburi de noapte:** refresh la `price_daily`, recalcularea verdictelor, ștergerea înregistrărilor vechi din `scrape_attempts`.

- **Monitorizare:**
  - Bull Board pentru cozi.
  - O pagină internă cu rata de succes per magazin în ultimele 24h, calculată din `scrape_attempts`.
  - Sentry pentru excepții.

---

## 5. Detectarea reducerilor false

**Baza legală:** Directiva Omnibus (art. 6a din Directiva 98/6/CE, transpusă și în România) cere ca, la anunțul unei reduceri, prețul de referință să fie cel mai mic preț din ultimele 30 de zile **dinaintea reducerii**. Detectorul tău merge mai departe: compară și cu prețul de acum 1–3 luni. Așa prinde și trucul legal de a crește prețul cu peste 30 de zile înainte de Black Friday.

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

Zilele fără stoc nu se numără ca date.

**Exemplu:** un produs costă 2.000 lei din august, crește la 2.500 pe 20 octombrie, iar de Black Friday apare „−20%” la 2.000. Verdictul e `UMFLATA`: anunțat −20%, real 0%.

**Afișare:** detaliile contează la fel de mult ca verdictul. Pagina produsului arată deja:

- graficul cu banda celor 30 de zile dinaintea reducerii și linia prețului „normal”;
- diferența față de prețul normal, nu față de prețul tăiat;
- o propoziție de explicație, de exemplu:

> Prețul a fost crescut înainte de reducere. Magazinul anunță −20%, dar față de prețul de acum 1–3 luni diferența e 0%.

**Validare:**

- Seriile sintetice cu verdictul cunoscut există deja (`apps/web/src/mocks/series.ts`) și sunt teste:
  - preț constant, apoi scădere reală;
  - preț umflat 6 săptămâni, apoi „reducere”;
  - preț crescut 2 săptămâni, apoi readus;
  - procent anunțat mult peste cel real;
  - istoric prea scurt;
  - goluri în date (fără stoc).
- După prima campanie reală verifici manual 20–30 de cazuri.
- Parametrii (30/90 de zile, 10%, de 2 ori) îi calibrezi pe date reale. Sunt toți în `VERDICT_THRESHOLDS`.

---

## 6. API și frontend

Frontend-ul (`apps/web`) e construit și rulează pe un API simulat cu MSW. Contractul e cel din `packages/shared/src/schemas.ts`; API-ul real trebuie doar să răspundă la aceleași rute:

- `GET /api/products`, `POST /api/products {url}`: canonicalizare, deduplicare (409 cu `existingId`), scrape prioritar.
- `GET /api/products/:id`: produsul cu istoricul zilnic și verdictul.
- `POST /api/products/:id/refresh`, `DELETE /api/products/:id`.
- `GET /api/watches`, `PUT /api/watches`, `PATCH /api/watches/:id`, `DELETE /api/watches/:id`.
- `GET /api/channels/telegram`, `POST /api/channels/telegram/link|confirm|unlink`.

Când API-ul real pornește, setezi `VITE_API_URL` și mock-urile se opresc.

Pagini: lista de produse, detaliul produsului (grafic, verdict, explicație, alertă), alertele și canalul Telegram. Urmează: pagina internă de health per magazin și autentificarea.

---

## 7. Faze

| Faza | Ce livrezi | E gata când |
|---|---|---|
| ✓ | Frontend pe date simulate, scheme Zod comune, detectorul de reduceri cu teste | `npm run dev`, `npm test` și `npm run build` trec |
| 0 (1–2 zile) | Docker Compose (Postgres, Redis), `packages/db` cu Drizzle și migrații, schelet `apps/api` și `apps/worker` | API-ul și workerul pornesc și văd baza de date |
| 1 (săpt. 1) | Primul adapter (vezi riscurile: probabil Altex), CLI `scrape <url>`, teste pe fixture-uri, salvare în DB | Colectezi date pentru 50–100 de produse reale |
| 2 (săpt. 2) | Scheduler, cozi per domeniu, rate limit, retry, circuit breaker | Rulează 48h fără intervenție, cu peste 95% succes |
| 3 (săpt. 3) | Celelalte surse, fallback Playwright, detectare blocare, canary | Toate sursele apar în pagina de health |
| 4 (săpt. 4) | API-ul real în locul mock-urilor | Fluxul de la URL la grafic merge cap-coadă pe date reale |
| 5 (săpt. 5) | Alerte Telegram/email, deduplicare, cooldown | Primești alertă la o scădere reală, fără duplicate |
| 6 (săpt. 6) | Verdicte calculate noaptea pe `price_daily`, calibrarea pragurilor | Verdictele pe date reale trec verificarea manuală |
| 7 (săpt. 7) | Sentry, curățenie, deploy (ajunge un VPS mic), documentație | Rulează o săptămână fără supraveghere |

---

## 8. Riscuri

- **Termenii de utilizare:**
  - **eMAG:** termenii (punctul 4.2 j) interzic extragerea automată a conținutului. Alternativa curată sunt feed-urile de afiliere (de exemplu, Profitshare), care dau prețurile cu acordul magazinului. Decizia între scraping și feed e încă deschisă.
  - **Altex:** termenii nu au o clauză explicită despre scraping, dar interzic „utilizarea abuzivă” (5.1.1). `robots.txt` permite paginile de produs și interzice `/cauta/`. E candidatul cel mai bun pentru primul adapter, cu volum mic.
  - **Amazon** interzice scraping-ul; vezi 3.5.
  - Peste tot: volum mic, fără ocolirea CAPTCHA-urilor, fără republicarea în masă a datelor, imaginilor sau descrierilor. Pentru un produs public ai nevoie de API-uri oficiale sau de acorduri.
- **Schimbări de layout:** le acoperă ordinea strategiilor de extragere, fixture-urile și canary-ul.
- **Lipsa istoricului:** fără 30–90 de zile de date, detectorul răspunde `DATE_INSUFICIENTE`. De asta colectarea pornește din faza 1, ca să ai date pentru reducerile de Crăciun și ianuarie.
