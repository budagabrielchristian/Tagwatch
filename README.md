# Tagwatch

Urmărește prețul produselor din magazinele românești și spune dacă o reducere e reală, umflată, exagerată sau falsă, comparând cu prețul din cele 30 și 90 de zile dinainte (directiva Omnibus).

Fără comision de la magazine: linkurile duc direct la magazin, datele vin din paginile publice de produs, citite politicos (vezi [docs/surse-scraping.md](docs/surse-scraping.md)).

## Ce e în repo

| Pachet | Ce face |
|---|---|
| `apps/web` | Frontendul (Vite + React), legat de `apps/api` printr-un proxy Vite. Poate rula și singur, cu un API simulat în browser (MSW). |
| `apps/api` | Backend-ul: Fastify + Postgres (Drizzle), conturi, produse, istoric, alerte, scraper-ul în fundal. |
| `packages/shared` | Schemele Zod comune, detectorul de reduceri false (`computeVerdict`), recunoașterea linkurilor, datele demo. |
| `packages/scraper` | Scraper-ul politicos: robots.txt, o cerere la câteva secunde pe magazin, pauză de 30 de minute la blocare, parsere pentru Forit, Carrefour, Elefant, Notino, About You, epantofi, JYSK, Ozone, f64, Mobexpert. |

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
- **Catalogul pentru căutare** (`apps/api/src/catalog.ts`): o dată pe săptămână citește sitemap-urile declarate în robots.txt ale fiecărui magazin cu parser și păstrează doar link, ID și nume (din sitemap sau din link), fără prețuri. Prima rulare (10 decembrie 2026): ~600.000 de produse (Ozone ~248.000, Forit ~143.000, Carrefour ~87.000, Elefant, About You, Mobexpert, f64, JYSK). Prețul unui produs din catalog se citește abia când cineva îl urmărește (în câteva secunde). Indexul de căutare e `pg_trgm` (migrația 0005). `CATALOG=0` îl oprește; `POST /api/admin/catalog/refresh` (cu `ADMIN_TOKEN`, opțional `{"stores": [...]}`) îl recitește acum; `GET /api/stores/health` arată câte produse are fiecare magazin în catalog.
- **Colectarea:** `npm run collect -w @tagwatch/api -- linkuri.txt` (câte un link de produs pe linie, serverul pornit, `ADMIN_TOKEN` setat în `apps/api/.env`) urmărește produsele fără utilizator, ca să strângem istoric înainte de reduceri.
- **Testul live:** `npm run live -w @tagwatch/scraper -- 3 linkuri.txt` ia câte 3 produse din sitemap-urile fiecărui magazin, le citește și scrie linkurile reușite în `linkuri.txt` (gata pentru `collect`). Ultima rulare (10 decembrie 2026): Forit, Carrefour, Elefant și JYSK 3/3; About You 0/3 (pagini fără preț în date, de verificat pe produse care se vând acum); Notino blocat (anti-bot, ne oprim); epantofi nu publică sitemap.
- **Contul demo și vitrina:** produse inventate (linkuri cu „demo”), regenerate la fiecare pornire; scraper-ul nu le citește niciodată.

## Ce a rămas de făcut

**Viteza paginilor (rezolvat pe 10 decembrie 2026).** Pagina unui produs nou se încărca greu din trei motive, acum reparate:

- **Baza ocupată de catalog.** PGlite rulează în același fir cu serverul, la fel și citirea sitemap-urilor (fișiere de zeci de MB). Când se reîmprospătau opt magazine deodată, orice cerere aștepta 4–16 secunde. Acum magazinele se reindexează pe rând, sitemap-urile se citesc cu pauze între intrări, iar în bază se scriu doar rândurile noi sau schimbate, în loturi mici. În timpul unei reîmprospătări complete, o cerere obișnuită durează acum în jur de 60 ms (mediană; rar, câte un vârf de 2–3 s).
- **Coada de citire.** Un produs deschis aștepta trecerea în curs a worker-ului (până la 200 de produse, câte unul la 5 s) și descărcarea sitemap-urilor. Acum e citit imediat (`worker.kick(id)`), cu prioritate, pe un culoar separat de sitemap-uri (`PoliteFetcher`: culoarele `page` și `bulk`). Ritmul către magazin rămâne același: cel puțin 5 s între două cereri. Prețul apare în 6–10 s.
- **Pagina și pozele.** Pagina se deschide pe loc cu numele și poza din căutare, cu mesajul „Citim prețul de pe …”. Pozele se cer micșorate unde serverul magazinului permite (Mobexpert, Elefant, f64: de 3–6 ori mai mici). Carrefour (în jur de 200 KB pe poză) nu oferă asta în link.

Ce a rămas: vârfurile rare de 2–3 s în timpul reîmprospătării catalogului (probabil decodarea unui sitemap mare). Soluția de durată e Postgres separat (`DATABASE_URL`), cum e plănuit pentru găzduire.

1. **Pagina „Ai uitat parola?”** în frontend (`/resetare-parola?token=…`) și linkul spre ea de la conectare. API-ul e gata.
2. **Mai multe teste pentru API.** Worker-ul și colectarea au teste (`apps/api/test`); lipsesc cele pentru conturi, CSRF, resetarea parolei, doi utilizatori pe același produs și alerte.
3. **Colectarea propriu-zisă:** lista de 50–100 de produse reale (din sitemap-urile magazinelor) și serverul lăsat pornit, ca să avem istoric înainte de reduceri.
4. **Verificarea zilnică** a 3 produse cunoscute pe magazin, cu alertă către noi când un magazin își schimbă pagina.
5. **Trimiterea alertelor.** Evaluarea regulilor după fiecare citire (orice scădere, sub un preț, revine în stoc, pragul minim, orele de liniște) și canalele:
   - email: un serviciu (Resend sau Brevo) în locul `consoleMailer`;
   - Telegram: bot la @BotFather, token în `.env`; rutele `/api/channels/telegram/*` răspund deocamdată `available: false`, iar frontendul scrie „vin în curând”.
6. **Magazinele mari (Altex, eMAG, PC Garage etc.):** doar cu acordul lor, fără comision (Tagwatch nu folosește afilieri). Amazon e exclus cât timp singura cale e API-ul de afiliați. Până atunci, adăugarea răspunde „Încă nu putem citi prețurile de la …”.
7. **Prețul în alte magazine** pentru același produs (după codul de bare/GTIN). Acum pagina produsului arată doar magazinul urmărit.
8. **Titluri mai bune în catalog:** la magazinele fără nume în sitemap, titlul vine din link („Laptop hp c14p0et”) până urmărește cineva produsul. Hornbach poate intra după ce îi citim de mână termenii.
9. **Găzduire:** un VPS cu Docker (API + Postgres), HTTPS, `SECURE_COOKIES=1`, `DEMO_ACCOUNT=0`, backup zilnic al bazei.
10. **Paginile legale** (confidențialitate, termeni, cookie-uri) înainte de lansarea publică.
