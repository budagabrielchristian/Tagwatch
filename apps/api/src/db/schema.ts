import type { ProductVariant, ScrapeState, StoreCode, UserSettings, WatchRule } from "@tagwatch/shared";
import { sql } from "drizzle-orm";
import { boolean, index, integer, jsonb, pgTable, primaryKey, real, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const users = pgTable(
  "users",
  {
    id: text("id").primaryKey(),
    email: text("email").notNull(),
    name: text("name").notNull(),
    /** argon2id; null la contul demo, care intră fără parolă. */
    passwordHash: text("password_hash"),
    settings: jsonb("settings").$type<UserSettings>().notNull(),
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
    /** Toate mărimile de la ultima citire, pentru alegerea mărimii. */
    variants: jsonb("variants").$type<ProductVariant[]>(),
    state: text("state").$type<ScrapeState>().notNull().default("queued"),
    lastCheckedAt: timestamp("last_checked_at", { withTimezone: true }),
    /** Când îl citim din nou: zilnic, sau peste 30 de minute după o blocare. */
    nextCheckAt: timestamp("next_check_at", { withTimezone: true }).notNull().defaultNow(),
    lastError: text("last_error"),
    /** Vizibil și fără cont, în vitrina paginii principale. */
    showcase: boolean("showcase").notNull().default(false),
    /** Produs demonstrativ, cu link inventat: scraper-ul nu-l citește niciodată. */
    demo: boolean("demo").notNull().default(false),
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
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("watches_user_product").on(t.userId, t.productId)],
);
