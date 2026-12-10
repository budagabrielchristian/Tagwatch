# Tagwatch

Urmărește prețul produselor din magazinele românești și spune dacă o reducere e reală, umflată, exagerată sau falsă, comparând cu prețul din cele 30 și 90 de zile dinainte (directiva Omnibus).

Fără comision de la magazine: linkurile duc direct la magazin, datele vin din paginile publice de produs, citite politicos (vezi [docs/surse-scraping.md](docs/surse-scraping.md)).

## Ce e în repo

| Pachet | Ce face |
|---|---|
| `apps/web` | Frontendul (Vite + React). Rulează și singur, cu un API simulat în browser (MSW). |
| `apps/api` | Backend-ul: Fastify + Postgres (Drizzle), conturi, produse, istoric, alerte, scraper-ul în fundal. |
| `packages/shared` | Schemele Zod comune, detectorul de reduceri false (`computeVerdict`), recunoașterea linkurilor, datele demo. |
| `packages/scraper` | Scraper-ul politicos: robots.txt, o cerere la câteva secunde pe magazin, pauză de 30 de minute la blocare, parsere pentru Forit, Carrefour, Elefant, Notino, About You, epantofi, JYSK. |

## Pornire locală

Ai nevoie doar de Node 24. Baza de date e PGlite (Postgres care rulează în Node, datele în `apps/api/data/`), deci nu trebuie instalat Postgres.

```bash
npm install
npm run dev:api     # API pe http://127.0.0.1:3000, cu scraper-ul pornit
npm run dev         # frontendul pe http://localhost:5173 (deocamdată tot cu API-ul simulat, vezi mai jos)
npm test            # testele tuturor pachetelor
```

Setările API-ului sunt în [`apps/api/.env.example`](apps/api/.env.example). Cu `DATABASE_URL` setat, același cod merge pe un Postgres obișnuit; migrațiile (`apps/api/drizzle/`) rulează la pornire. După o schimbare în `apps/api/src/db/schema.ts`: `npm run db:generate -w @tagwatch/api`.

## Backend: ce e gata

- **Conturi:** înregistrare, conectare, deconectare, schimbarea parolei, schimbarea numelui și emailului, ștergerea contului, exportul datelor. Parole cu argon2id, sesiuni în cookie `httpOnly` + `SameSite=Lax` (în bază doar hash-ul tokenului), limită de 10 încercări la 15 minute pe conectare, apărare CSRF (JSON obligatoriu + verificarea `Origin`).
- **Parolă uitată:** `POST /api/auth/forgot` și `POST /api/auth/reset`. Linkul e valabil o oră și închide toate sesiunile vechi. Până alegem un serviciu de email, linkul apare în consola serverului.
- **Produse:** adăugare prin link (un produs e comun tuturor celor care îl urmăresc și se citește o singură dată), listă, detaliu cu tot istoricul, verificare la cerere (cel mult o dată la 5 minute), ștergere, previzualizarea unui link lipit (titlu, preț, mărimi), căutare după nume în produsele deja urmărite.
- **Alerte:** create, modificate, oprite, șterse (doar salvate; vezi mai jos).
- **Statistici și setări** din profil, inclusiv mărimile.
- **Scraper-ul în fundal:** la 15 secunde ia produsele scadente; magazinele merg în paralel, în același magazin cererile pleacă una câte una.
  - citire reușită → prețul zilei se salvează, următoarea citire peste ~24 de ore;
  - magazinul blochează sau nu răspunde → „blocat”, reîncercare peste 30 de minute (sau după `Retry-After`);
  - 404/410 → „Nu se mai vinde”, reverificare săptămânală;
  - pagina nu se poate citi → „eșuat”, reîncercare peste 6 ore.
- **Contul demo și vitrina:** produse inventate (linkuri cu „demo”), regenerate la fiecare pornire; scraper-ul nu le citește niciodată.

## Ce a rămas de făcut

1. **Legarea frontendului de API-ul real.** Un proxy Vite `/api` → `http://127.0.0.1:3000` și oprirea MSW (în `apps/web/src/main.tsx` mock-urile se opresc când e setat `VITE_API_URL`). De verificat cu fiecare pagină că răspunsurile reale arată ca cele simulate.
2. **Pagina „Ai uitat parola?”** în frontend (`/resetare-parola?token=…`) și linkul spre ea de la conectare. API-ul e gata.
3. **Teste pentru API** cu `fastify.inject` pe PGlite în memorie și un `fetch` fals pentru magazine: conturi, CSRF, resetarea parolei, adăugare și citire, blocare 30 min, produs scos, doi utilizatori pe același produs, alerte.
4. **Trimiterea alertelor.** Evaluarea regulilor după fiecare citire (orice scădere, sub un preț, revine în stoc, pragul minim, orele de liniște) și canalele:
   - email: un serviciu (Resend sau Brevo) în locul `consoleMailer`;
   - Telegram: bot la @BotFather, token în `.env`; rutele `/api/channels/telegram/*` răspund deocamdată 501.
5. **Altex și Amazon:** linkurile lor sunt recunoscute, dar nu au încă parser. Altex permite scraping-ul, dar nu ne-a răspuns la test; Amazon cere API-ul lor. Până atunci, adăugarea răspunde „Încă nu putem citi prețurile de la …”.
6. **Prețul în alte magazine** pentru același produs (după codul de bare/GTIN). Acum pagina produsului arată doar magazinul urmărit.
7. **Căutare în cataloagele magazinelor** (index din sitemap-uri), dacă vrem să găsim și produse pe care nu le urmărește încă nimeni.
8. **Găzduire:** un VPS cu Docker (API + Postgres), HTTPS, `SECURE_COOKIES=1`, `DEMO_ACCOUNT=0`, backup zilnic al bazei.
9. **Paginile legale** (confidențialitate, termeni, cookie-uri) înainte de lansarea publică.
