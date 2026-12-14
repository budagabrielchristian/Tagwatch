import type { AlertChannel, Condition, ProductVariant, ScrapeState, StoreCode, UserSettings, WatchRule } from "@tagwatch/shared";
import { sql } from "drizzle-orm";
import { boolean, index, integer, jsonb, pgTable, primaryKey, real, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const users = pgTable(
  "users",
  {
    id: text("id").primaryKey(),
    email: text("email").notNull(),
    name: text("name").notNull(),
    /** argon2id; null la un cont fără parolă, care și-o poate seta din profil. */
    passwordHash: text("password_hash"),
    settings: jsonb("settings").$type<UserSettings>().notNull(),
    /** Conversația cu botul Tagwatch, după legare; null cât contul nu e legat de Telegram. */
    telegramChatId: text("telegram_chat_id"),
    /** Codul de legare cerut din pagina Alerte, trimis apoi botului (`/start <cod>`). */
    telegramCode: text("telegram_code"),
    telegramCodeAt: timestamp("telegram_code_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  // Emailul e unic fără să conteze literele mari.
  (t) => [uniqueIndex("users_email_lower").on(sql`lower(${t.email})`)],
);

/** Sesiunile: păstrăm doar hash-ul tokenului din cookie, ca o scurgere a bazei să nu deschidă conturi. */
export const sessions = pgTable(
  "sessions",
  {
    tokenHash: text("token_hash").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("sessions_user").on(t.userId)],
);

export const passwordResets = pgTable("password_resets", {
  tokenHash: text("token_hash").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
});

/**
 * Un produs (o mărime, dacă are) dintr-un magazin. E comun tuturor celor care îl urmăresc:
 * îl citim o singură dată pe zi, oricâți utilizatori l-ar avea.
 */
export const products = pgTable(
  "products",
  {
    id: text("id").primaryKey(),
    store: text("store").$type<StoreCode>().notNull(),
    /** ID-ul din magazin; la mărimi include și varianta (About You: `123:456`). */
    externalId: text("external_id").notNull(),
    url: text("url").notNull(),
    title: text("title").notNull(),
    currency: text("currency").$type<"RON" | "EUR">().notNull(),
    variant: text("variant"),
    /** Nou, resigilat, recondiționat sau second-hand, din ultima citire; null = încă necitit, o deducem din nume. */
    condition: text("condition").$type<Condition>(),
    /** Toate mărimile de la ultima citire, pentru alegerea mărimii. */
    variants: jsonb("variants").$type<ProductVariant[]>(),
    state: text("state").$type<ScrapeState>().notNull().default("queued"),
    lastCheckedAt: timestamp("last_checked_at", { withTimezone: true }),
    /** Când îl citim din nou: zilnic, sau peste 30 de minute după o blocare. */
    nextCheckAt: timestamp("next_check_at", { withTimezone: true }).notNull().defaultNow(),
    lastError: text("last_error"),
    /** Eșecuri la rând (pagină necitibilă, robots.txt): pauza crește 1h → 4h → 24h. */
    failures: integer("failures").notNull().default(0),
    /** Răspunsuri 404/410 la rând; abia la al treilea produsul devine „nu se mai vinde”. */
    misses: integer("misses").notNull().default(0),
    /** Un preț nou care diferă cu peste 60% de ultimul: îl salvăm doar dacă îl vedem din nou peste 15 minute. */
    suspectPriceBani: integer("suspect_price_bani"),
    /**
     * Prețul afișat de magazin cât produsul nu e în stoc (null când e în stoc). Îl ținem separat de istoric: nu se poate
     * cumpăra la el, deci nu contează la verdict, la minime sau la alerte.
     */
    soldOutPriceBani: integer("sold_out_price_bani"),
    /** Adăugat de colectare (fără utilizator), ca să strângem istoric înainte de reduceri. */
    collect: boolean("collect").notNull().default(false),
    /**
     * Adresa pozei de pe serverul magazinului, citită din pagină sau din sitemap. Poza n-o copiem: browserul o cere
     * direct de la magazin.
     */
    imageUrl: text("image_url"),
    /**
     * Ultima deschidere a paginii produsului de cineva care nu-l urmărește. Cât e mai nouă de o zi, worker-ul îl
     * citește (o dată pe zi), ca pagina să aibă preț; apoi îl lasă în pace.
     */
    viewedAt: timestamp("viewed_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("products_store_external").on(t.store, t.externalId), index("products_next_check").on(t.nextCheckAt)],
);

/** Un preț pe zi. `priceBani` null: fără stoc în ziua aceea. */
export const pricePoints = pgTable(
  "price_points",
  {
    productId: text("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    day: text("day").notNull(),
    priceBani: integer("price_bani"),
    listPriceBani: integer("list_price_bani"),
    /** null: magazinul nu spune stocul. */
    inStock: boolean("in_stock"),
  },
  (t) => [primaryKey({ columns: [t.productId, t.day] })],
);

/** Ce produse urmărește fiecare utilizator. */
export const userProducts = pgTable(
  "user_products",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    productId: text("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    addedAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.productId] }), index("user_products_product").on(t.productId)],
);

export const watches = pgTable(
  "watches",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    productId: text("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    rule: jsonb("rule").$type<WatchRule>().notNull(),
    minDropPct: real("min_drop_pct"),
    active: boolean("active").notNull().default(true),
    /** Canalele alertei: email, Telegram sau amândouă. */
    channels: jsonb("channels").$type<AlertChannel[]>().notNull().default(["email"]),
    /** Când a plecat ultima alertă. */
    lastSentAt: timestamp("last_sent_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("watches_user_product").on(t.userId, t.productId)],
);

/** Fiecare încercare de citire, pentru sănătatea magazinelor. Păstrăm 30 de zile. */
export const scrapeAttempts = pgTable(
  "scrape_attempts",
  {
    id: serial("id").primaryKey(),
    productId: text("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    store: text("store").$type<StoreCode>().notNull(),
    outcome: text("outcome").$type<"ok" | "suspect" | "blocked" | "failed" | "gone">().notNull(),
    durationMs: integer("duration_ms").notNull(),
    error: text("error"),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("scrape_attempts_store_at").on(t.store, t.at)],
);

/**
 * Catalogul pentru căutare: produsele găsite în sitemap-urile magazinelor, fără preț.
 * Doar link, ID și titlu (din sitemap sau din link). Prețul se citește abia când cineva urmărește produsul.
 */
export const catalogItems = pgTable(
  "catalog_items",
  {
    store: text("store").$type<StoreCode>().notNull(),
    externalId: text("external_id").notNull(),
    url: text("url").notNull(),
    title: text("title").notNull(),
    /** Poza din sitemap (`<image:loc>`), unde magazinul o dă; tot pe serverul lui. */
    imageUrl: text("image_url"),
    /**
     * Textul de căutare: „ cuvânt cuvânt …”, litere mici fără diacritice, doar litere și cifre (`searchText`).
     * Are index de trigrame (GIN, `pg_trgm`), creat în migrația 0005, nu aici.
     */
    search: text("search").notNull(),
    seenAt: timestamp("seen_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.store, t.externalId] })],
);

/**
 * Verificarea zilnică a fiecărui magazin, pe trei produse cunoscute (`store-check.ts`): ne spune când magazinul și-a
 * schimbat pagina și scraper-ul nu mai găsește prețul, poza sau stocul. Prețurile citite aici nu se păstrează.
 */
export const storeChecks = pgTable("store_checks", {
  store: text("store").$type<StoreCode>().primaryKey(),
  /** Produsele verificate, aceleași de la o zi la alta; unul scos de pe site e înlocuit. */
  urls: jsonb("urls").$type<string[]>().notNull(),
  status: text("status").$type<StoreCheckStatus>().notNull(),
  /** Ce n-a mers, pe înțelesul nostru (gol când totul e în regulă). */
  problems: jsonb("problems").$type<string[]>().notNull(),
  /** Pagina avea poză la ultima verificare reușită: dacă dispare de la toate produsele, s-a schimbat ceva. */
  hadImage: boolean("had_image").notNull().default(false),
  checkedAt: timestamp("checked_at", { withTimezone: true }).notNull(),
  /** De când e starea de acum; alerta pleacă doar când starea se schimbă. */
  since: timestamp("since", { withTimezone: true }).notNull(),
});

/** „changed”: pagina nu mai are ce citim; „blocked”: magazinul nu ne răspunde; „empty”: n-avem încă produse de verificat. */
export type StoreCheckStatus = "ok" | "changed" | "blocked" | "empty";

/** Când am citit ultima dată sitemap-urile fiecărui magazin. */
export const catalogRuns = pgTable("catalog_runs", {
  store: text("store").$type<StoreCode>().primaryKey(),
  finishedAt: timestamp("finished_at", { withTimezone: true }).notNull(),
  items: integer("items").notNull(),
  error: text("error"),
});

/**
 * Alertele de trimis: robotul le pune aici după o citire care îndeplinește regula, iar trimițătorul (alerts.ts) le
 * trimite când vine `sendAfter` (după orele de liniște). Rândul rămâne după trimitere, ca istoric.
 */
export const alertEvents = pgTable(
  "alert_events",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    watchId: text("watch_id")
      .notNull()
      .references(() => watches.id, { onDelete: "cascade" }),
    productId: text("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    channel: text("channel").$type<AlertChannel>().notNull(),
    subject: text("subject").notNull(),
    text: text("text").notNull(),
    sendAfter: timestamp("send_after", { withTimezone: true }).notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    /** Pe ce canal a plecat de fapt (Telegram nelegat sau oprit: pe email). */
    sentVia: text("sent_via").$type<AlertChannel>(),
    attempts: integer("attempts").notNull().default(0),
    error: text("error"),
    createdAt: createdAt(),
  },
  (t) => [index("alert_events_pending").on(t.sendAfter).where(sql`${t.sentAt} is null`)],
);
