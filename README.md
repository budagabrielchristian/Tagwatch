# Tagwatch

Urmărește prețul produselor din magazinele românești și spune dacă o reducere e reală, umflată, exagerată sau falsă, comparând cu prețul din cele 30 și 90 de zile dinainte (directiva Omnibus).

Fără comision de la magazine: linkurile duc direct la magazin, datele vin din paginile publice de produs, citite politicos (vezi [docs/surse-scraping.md](docs/surse-scraping.md)).

## Ce e în repo

| Pachet | Ce face |
|---|---|
| `apps/web` | Frontendul (Vite + React), legat de `apps/api` printr-un proxy Vite. Poate rula și singur, cu un API simulat în browser (MSW). |
| `apps/api` | Backend-ul: Fastify + Postgres (Drizzle), conturi, produse, istoric, alerte, scraper-ul în fundal. |
| `packages/shared` | Schemele Zod comune, detectorul de reduceri false (`computeVerdict`), recunoașterea linkurilor, datele demo. |
| `packages/scraper` | Scraper-ul politicos: robots.txt, o cerere la câteva secunde pe magazin, pauză de 30 de minute la blocare, parsere pentru Forit, Carrefour, Elefant, Notino, epantofi, JYSK, Ozone, f64, Mobexpert (și About You, scos deocamdată: vezi mai jos). |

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
- **Catalogul pentru căutare** (`apps/api/src/catalog.ts`): o dată pe săptămână citește sitemap-urile declarate în robots.txt ale fiecărui magazin cu parser și păstrează doar link, ID și nume (din sitemap sau din link), fără prețuri. Prima rulare (10 decembrie 2026): ~600.000 de produse (Ozone ~248.000, Forit ~143.000, Carrefour ~87.000, Elefant, Mobexpert, f64, JYSK; About You a fost scos pe 11 decembrie, migrația 0007). Prețul unui produs din catalog se citește abia când cineva îl urmărește (în câteva secunde). Indexul de căutare e `pg_trgm` (migrația 0005). `CATALOG=0` îl oprește; `POST /api/admin/catalog/refresh` (cu `ADMIN_TOKEN`, opțional `{"stores": [...]}`) îl recitește acum; `GET /api/stores/health` arată câte produse are fiecare magazin în catalog.
- **Colectarea:** `npm run collect -w @tagwatch/api -- linkuri.txt` (câte un link de produs pe linie, serverul pornit, `ADMIN_TOKEN` setat în `apps/api/.env`) urmărește produsele fără utilizator, ca să strângem istoric înainte de reduceri.
- **Testul live:** `npm run live -w @tagwatch/scraper -- 3 linkuri.txt` ia câte 3 produse din sitemap-urile fiecărui magazin, le citește și scrie linkurile reușite în `linkuri.txt` (gata pentru `collect`). Ultima rulare (10 decembrie 2026): Forit, Carrefour, Elefant și JYSK 3/3; About You 0/3 (scos, vezi mai jos); Notino blocat (anti-bot, ne oprim); epantofi nu publică sitemap.
- **Contul demo și vitrina:** produse inventate (linkuri cu „demo”), regenerate la fiecare pornire; scraper-ul nu le citește niciodată.

## Ce a rămas de făcut

**Viteza paginilor (rezolvat pe 10 decembrie 2026).** Pagina unui produs nou se încărca greu din trei motive, acum reparate:

- **Baza ocupată de catalog.** PGlite rulează în același fir cu serverul, la fel și citirea sitemap-urilor (fișiere de zeci de MB). Când se reîmprospătau opt magazine deodată, orice cerere aștepta 4–16 secunde. Acum magazinele se reindexează pe rând, sitemap-urile se citesc cu pauze între intrări, iar în bază se scriu doar rândurile noi sau schimbate, în loturi mici. În timpul unei reîmprospătări complete, o cerere obișnuită durează acum în jur de 60 ms (mediană; rar, câte un vârf de 2–3 s).
- **Coada de citire.** Un produs deschis aștepta trecerea în curs a worker-ului (până la 200 de produse, câte unul la 5 s) și descărcarea sitemap-urilor. Acum e citit imediat (`worker.kick(id)`), cu prioritate, pe un culoar separat de sitemap-uri (`PoliteFetcher`: culoarele `page` și `bulk`). Ritmul către magazin rămâne același: cel puțin 5 s între două cereri. Prețul apare în 6–10 s.
- **Pagina și pozele.** Pagina se deschide pe loc cu numele și poza din căutare, cu mesajul „Citim prețul de pe …”. Pozele se cer micșorate unde serverul magazinului permite (Mobexpert, Elefant, f64: de 3–6 ori mai mici). Carrefour (în jur de 200 KB pe poză) nu oferă asta în link.

**Căutarea (11 decembrie 2026).** Enter deschide toate rezultatele; un produs din listă se alege cu săgețile. Căutarea înțelege sinonime și engleză („nike shoes” → pantofi și adidași Nike, „sofa” → canapele), pluralul („telefoane”) și tipul produsului ghicit din nume, așa că „samsung s25” arată telefoanele înaintea huselor. Filtrele noi: tipul produsului, marca și „Doar cu preț citit”. Un nume repetat la același magazin apare o singură dată. Cuvintele și tipurile sunt în `packages/shared/src/search.ts`.

**Pozele în căutare (11 decembrie 2026).** Catalogul ia adresa pozei și din sitemap-urile de poze (Bonami, Teilor, DAAR), citite la urmă și doar pentru produsele fără poză; o poză sau un nume bun deja salvat nu se mai șterg la trecerea următoare. Primele 6 rezultate își cer pozele imediat, cu prioritate, iar conexiunea la serverul de poze al magazinului se deschide din timp. Pagina de căutare desenează cardurile câte 24, pe măsură ce derulezi: pozele primului rând pornesc la 0,1 s după rezultate, nu la 0,9 s. Magazinele fără poze în sitemap (Ozone, Elefant, Carrefour, f64 și altele) își arată poza abia după prima citire a produsului.

**Produse recondiționate și resigilate (12 decembrie 2026).** Fiecare produs are o stare: nou, resigilat, recondiționat sau second-hand, dedusă din magazin, nume și `itemCondition` (`packages/shared/src/condition.ts`). Cele care nu sunt noi au o etichetă peste tot, căutarea are filtrul „Stare” și înțelege „recondiționat”, „resigilat” și „iphone sh”, iar în „Prețul în magazine” doar produsele noi pot primi „cel mai mic preț”. La Flip se urmărește o stare anume („Bun” … „Ca nou”), fiecare cu prețul, istoricul și alerta ei, ca o schimbare de stare să nu pară reducere. Explicațiile pentru cumpărători sunt la `/stare-produse`. Produsele Flip citite înainte au trecut pe starea din numele lor (migrarea 0011); dacă pagina își schimbase între timp starea, istoricul lor vechi poate amesteca două prețuri.

**Prețul la produsele fără stoc (12 decembrie 2026).** Când produsul nu e în stoc, arătăm „ultimul preț”: cel afișat de magazin (`sold_out_price_bani`) sau, dacă nu afișează unul, ultimul din istoric. Nu intră în istoric, verdict, minime sau „cel mai mic preț”, fiindcă nu se poate cumpăra la el.

Ce a rămas: vârfurile rare de 2–3 s în timpul reîmprospătării catalogului (probabil decodarea unui sitemap mare). Soluția de durată e Postgres separat (`DATABASE_URL`), cum e plănuit pentru găzduire.

1. ~~**Pagina „Ai uitat parola?”**~~ Gata: `/resetare-parola` cere emailul, iar `/resetare-parola?token=…` (linkul din email) cere parola nouă și conectează contul; linkul e sub parolă, la conectare. În modul demo, linkul apare în consola browserului. Rămâne de pus un serviciu de email adevărat (punctul 6).
2. ~~**Mai multe teste pentru API.**~~ Gata: în `apps/api/test` sunt acum și conturile și CSRF (`accounts.test.ts`), resetarea și schimbarea parolei (`password.test.ts`), doi utilizatori pe același produs și alertele (`shared-products.test.ts`). Trimiterea alertelor primește teste când există (punctul 6).
3. **Colectarea propriu-zisă:** lista de 50–100 de produse reale (din sitemap-urile magazinelor) și serverul lăsat pornit, ca să avem istoric înainte de reduceri.
4. **Verificarea zilnică** a 3 produse cunoscute pe magazin, cu alertă către noi când un magazin își schimbă pagina.
5. **Magazine noi.** Verificate pe 11 decembrie 2026: robotul nostru primește pagina de produs cu prețul în ea, robots.txt permite, iar termenii nu interzic roboții sau extragerea de date. Detalii în [docs/surse-scraping.md](docs/surse-scraping.md), „Verificare extinsă”.
   - **Adăugate (15, magazine „simple”):** Hornbach, Bonami, Okian, Flip, Technomani, Tefal, Springfarma, Animax, Anvelope Autobon, Hamza, Teilor, DAAR, Lensa, MAC, Obsentum. Toate sunt într-un singur tabel, [packages/shared/src/simple-stores.ts](packages/shared/src/simple-stores.ts) (host, tiparul linkului de produs, linkul curat); prețul, titlul și stocul vin din JSON-LD (`packages/scraper/src/stores/simple.ts`). Un magazin nou de același fel e un rând în tabel plus codul lui în `StoreCode`. Prețul tăiat se citește la toate în afară de Hornbach, Tefal și Autobon; el și corecturile fiecărui magazin sunt în `packages/scraper/src/stores/simple-extras.ts`.
   - **Libris și iStyle, scoase tot pe 11 decembrie:** merg tehnic (tiparele lor sunt notate în `simple-stores.ts`), dar sunt pe lista „Doar cu acordul lor” din docs. Intră la loc cu acordul scris.

   **Magazine de adăugat pe viitor**, după ce trebuie făcut pentru fiecare (detalii în [docs/surse-scraping.md](docs/surse-scraping.md)):
   - **Cu un parser al lor** (prețul nu e în JSON-LD sau e amestecat cu altele): Freshful, Profihairshop, Sport Vision.
   - **De pe pagina românească** (robotul primește site-ul altei țări din rețea): IKEA, Deichmann, Motivi, Parfois, Rituals; Calzedonia, de verificat.
   - **Cu citirea sitemap-urilor `.gz`** (scraper-ul nu știe încă): Reserved, Sinsay, Cropp, House, Mohito, Vivre, Mega Image, Lidl.
   - **Fără sitemap cu produse găsit automat** (de căutat linkurile de mână): Fashion Days, Modivo, Hervis, Domo, Autodoc, Librarie.net, Humanitas, CCC, Penti, Colin's, Tommy Hilfiger, Office Shoes, Ecco, Samsonite, Beautik, Nespresso, Gant, Aldo, Crocs, Gerovital, Bath & Body Works, Samsung, zooplus, Auchan.
   - **Prețul se încarcă din JavaScript** (nu e în pagină): dm, Under Armour, Philips.
   - **De citit termenii de mână înainte**: Intimissimi, KIKO, Meli Melo, Dormeo, BSB; de clarificat cu ei: Bigotti, L'Occitane, Xpert Beauty.
   - **Doar cu acordul lor** (punctul 7): eMAG, Altex, Flanco, evoMAG, Dedeman, Mathaus, Leroy Merlin, Decathlon, Libris, iStyle, Fashion Days, Bebe Tei, Noriel, Electrolux, bsgmag, Techstar, Trendyol, Temu, Shein, Nike, Sabon.
   - **Ne blochează robotul sau robots.txt nu permite** (doar dacă ne dau acces): Evomag, Makeup.ro, Pfarma, Smyk, LEGO, Zara și restul grupului Inditex, Mango, adidas, Pandora, Swarovski, Marionnaud, QuickMobile, Euro GSM, Brico Depot, Kika, Farmacia Tei, JD Sports, Skechers, New Balance și ceilalți din docs.
6. **Trimiterea alertelor.** Evaluarea regulilor după fiecare citire (orice scădere, sub un preț, revine în stoc, pragul minim, orele de liniște) și canalele:
   - email: un serviciu (Resend sau Brevo) în locul `consoleMailer`;
   - Telegram: bot la @BotFather, token în `.env`; rutele `/api/channels/telegram/*` răspund deocamdată `available: false`, iar frontendul scrie „vin în curând”.
7. **Magazinele mari (Altex, eMAG, PC Garage etc.):** doar cu acordul lor, fără comision (Tagwatch nu folosește afilieri). Amazon e exclus cât timp singura cale e API-ul de afiliați. Până atunci, adăugarea răspunde „Încă nu putem citi prețurile de la …”.
   - **About You, scos pe 11 decembrie 2026:** robotului nostru îi trimite pagina fără produs (doar meniul și subsolul, fără cod, preț sau JSON-LD), deși unui browser îi trimite pagina întreagă. Nu ne dăm drept browser, deci îi cerem acces. Parserul (`packages/scraper/src/stores/aboutyou.ts`) și testele lui rămân; la acces, îl punem înapoi în `STORES` (scraper) și `LIVE_STORES` (shared).
8. ~~**Prețul în alte magazine**~~ Parțial gata (11 decembrie 2026): pagina produsului caută același model în catalog, după nume (marcă, cuvintele de model ca „S25” sau „16”, varianta ca „Ultra” sau „Pro” și memoria), cel mult un rezultat pe magazin, fără accesorii (`apps/api/src/matches.ts`, `packages/shared/src/search.ts`). Prețurile lor se citesc o dată, când cineva deschide pagina, iar butonul „Urmărește-l și în celelalte magazine” le adaugă pe toate, cu aceeași alertă. Nu se potrivesc produsele cu mărimi (încălțăminte, haine) și cele fără cod de model în nume (mobilă, cărți). Rămâne potrivirea exactă după codul de bare/GTIN, unde magazinul îl arată.
   **Potriviri mai sigure (13 decembrie 2026):** caratele, mililitrii, greutățile, mărimile de anvelope și numerele simple nu mai trec drept model (un lanț „0.02ct” ajunsese lângă un inel „02ct”). Un cod lung ajunge singur; un model scurt („S7”) cere și marca, și tipul.

   Ce mai e de lucrat la legarea produselor între magazine:
   - **Codul de bare (GTIN/EAN)** din JSON-LD-ul paginii, salvat la citire: potrivire sigură, fără ghicit după nume.
   - **Produsele cu mărimi** (încălțăminte, haine): potrivire după model și cod de produs, apoi aceeași mărime.
   - **Produsele fără cod de model în nume** (mobilă, cărți, electrocasnice mici): după ISBN la cărți, după nume și dimensiuni la mobilă.
   - **Mai multe variante de memorie sau culoare:** acum arătăm doar aceeași memorie; ar ajuta un rând „și în alte variante”.
   - **Corecturi de la utilizatori:** un buton „nu e același produs”, ca potrivirile greșite să dispară pentru toți.
   - **Un grup de produse urmărite:** o singură alertă pentru tot grupul („anunță-mă când oricare scade sub X”), nu câte una pe magazin.
   - **Potrivirile salvate în bază**, nu doar în memorie 30 de minute, ca să nu le recalculăm la fiecare repornire.
9. **Titluri mai bune în catalog:** la magazinele fără nume în sitemap, titlul vine din link („Laptop hp c14p0et”) până urmărește cineva produsul. Hornbach: termenii nu interzic roboții (verificat pe 11 decembrie), deci intră la punctul 5.
10. **Găzduire:** un VPS cu Docker (API + Postgres), HTTPS, `SECURE_COOKIES=1`, `DEMO_ACCOUNT=0`, backup zilnic al bazei.
11. **Paginile legale** (confidențialitate, termeni, cookie-uri) înainte de lansarea publică.
12. **Idei de la site-uri asemănătoare** (căutare din 11 decembrie 2026). Ce au alții și n-avem încă, de la cel mai potrivit pentru Tagwatch:
    - **Verificarea „prețului vechi” după regula celor 30 de zile.** Legea spune că prețul tăiat trebuie să fie cel mai mic din ultimele 30 de zile înainte de reducere. Noi avem și istoricul, și prețul tăiat (la magazinele unde îl citim), deci putem scrie pe produs: „Prețul tăiat e mai mare decât cel mai mic preț din ultimele 30 de zile”. Consiliul Concurenței a găsit că majoritatea reducerilor de Black Friday nu erau reale; nimeni din România nu arată asta pe produs.
    - **Preț mic / obișnuit / mare la orice preț, nu doar la reduceri**, cu o bară „intervalul obișnuit” și locul prețului de azi pe ea (Google Shopping, „price insights”).
    - **Pagina „Scăderi reale”**: cele mai mari scăderi verificate din ultimele zile, pe categorii și magazine, cu filtre pentru Black Friday (Keepa „deals”, PriceRunner „price drops”). Bună și pentru vizitatorii fără cont.
    - **Raportul de Black Friday**: câte reduceri au fost reale, pe magazine, după datele noastre (cum a făcut Pickly). Bun pentru presă.
    - **Extensie de browser** care arată istoricul și verdictul direct pe pagina magazinului (Keepa, Istoric Prețuri, xPrice, Pricy). E cel mai folosit mod la toți; cere grijă la confidențialitate (să nu trimitem ce vizitează omul, doar linkul produsului cerut).
    - **Istoricul cu perioadă la alegere** (1 lună, 3 luni, tot) și **cât de des schimbă magazinul prețul** (PriceRunner, PriceSpy).
    - **Alertă pe o perioadă**: „urmărește 30 de zile și anunță-mă la minimum 15%” (Honey Droplist). Avem deja pragul minim; lipsește durata.
    - **Același produs în alte magazine** (punctul 8; Compari, idealo, PriceSpy): după cod de bare.
    - **Liste de produse** care se pot trimite altcuiva, de exemplu o listă de cadouri (Istoric Prețuri, Geizhals).
    - **Scanarea codului de bare în magazinul fizic**, din telefon (PriceSpy, idealo): mai târziu, cu aplicație.
    - **Prețul total, cu transportul** (Google îl folosește la „cel mai mic preț din 30 de zile”): mai târziu, cere citirea costului de livrare.

    Site-uri asemănătoare din România: Compari.ro (comparare, istoric cu minim și medie, alertă sub un preț; promovează doar magazine partenere), Istoric Prețuri (site și extensie, liste de favorite, alerte), Pricy și xPrice (extensii), Pickly (analize de Black Friday). Din afară: Keepa și CamelCamelCamel (doar Amazon), PriceSpy/Prisjakt, idealo, Geizhals, PriceRunner (al Klarna), Google Shopping, Honey. Toți câștigă din comisioane sau reclame; Tagwatch rămâne fără comision.

    **Mai multe idei, ca site-ul să aibă ce arăta și fără cont** (a doua căutare, 11 decembrie 2026):
    - *Pagini publice*
      - **Pagina fiecărui magazin, cu „scorul de sinceritate”**: din reducerile văzute la el, câte au fost reale, cât de des schimbă prețul, reducerea medie reală. Nimeni nu are asta; e chiar ce face Tagwatch.
      - **Răsfoire pe categorii și magazine** în catalog (acum se poate doar căuta), cu sortarea „cel mai sub prețul obișnuit” (PriceSpy sortează după diferența dintre prețul de azi și cel așteptat din trend).
      - **„Populare acum”**: produsele urmărite sau deschise cel mai des (CamelCamelCamel „Popular Products”, PriceSpy „what's popular”).
      - **Cum s-au mișcat prețurile**: un indice pe categorii, lunar (PriceSpy publică unul zilnic, de exemplu telefoane −24,9% în 2023). Bun și pentru presă.
      - **Compară două produse alăturat** (PriceSpy): preț, istoric, verdict.
    - *Pe pagina produsului*
      - **„Cumpără acum sau așteaptă?”**, spus cinstit din istoric: „în ultimele 90 de zile a fost mai ieftin de 4 ori, ultima dată acum 12 zile” (aplicațiile de urmărire promit „șansa de scădere”; noi arătăm doar ce s-a întâmplat, fără predicții).
      - **Cât ține reducerea**: de câte zile e prețul ăsta și cât a stat la el în ultimele 90.
      - **Prețul pe unitate** (lei/kg, lei/100 ml, lei/bucată) la Carrefour, Springfarma, Animax, Notino, MAC, și **„micșorarea ambalajului”**: același produs cu cantitate mai mică la același preț (Mouse Print și Shrinkflation Tracker o urmăresc în SUA).
      - **Istoricul ca fișier CSV** pentru produsele tale.
    - *Alerte*
      - **Alertă pe cuvinte**: „anunță-mă când apare o reducere reală la «televizor 55»” sau la o marcă (alertele pe cuvinte de la hotukdeals/mydealz). Se potrivește cu catalogul pe care îl avem.
      - **Rezumat zilnic sau săptămânal** pe email: ce s-a ieftinit din lista ta și cele mai mari scăderi reale (hotukdeals trimite „cele mai fierbinți oferte ale zilei”).
      - **Alte canale**: notificări în browser (web push), pe lângă email și Telegram (Keepa are email, web și Telegram); flux RSS pe produs (CamelCamelCamel).
    - *Comunitate (mai târziu, cere moderare)*
      - **Vot pe reduceri** și comentarii (temperatura de la hotukdeals/mydealz) și **„raportează un preț greșit”**, ca să prindem repede o pagină de magazin schimbată.
    - *De legat, nu de copiat*: pentru alimente există Monitorul prețurilor al Consiliului Concurenței (în jur de 30.000 de produse din supermarketuri); putem trimite spre el, nu-l preluăm.
