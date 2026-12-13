/** Setările serverului, din variabilele de mediu (fișierul .env, vezi .env.example). */
export interface Config {
  port: number;
  /** Postgres pe server; fără el, PGlite local în `dataDir`. */
  databaseUrl: string | undefined;
  dataDir: string;
  /** Adresa frontendului, pentru linkul de resetare a parolei. */
  appUrl: string;
  /** Cookie-ul de sesiune merge doar pe HTTPS. Oprit local, pe http://localhost. */
  secureCookies: boolean;
  /** Contul demo (intră fără parolă, cu produsele demonstrative). Pornit implicit doar local. */
  demoAccount: boolean;
  /** Scraper-ul rulează în același proces. Oprit în teste. */
  worker: boolean;
  /** Catalogul pentru căutare (sitemap-urile magazinelor), reîmprospătat săptămânal. Merge doar cu worker-ul pornit. */
  catalog: boolean;
  /** Tokenul pentru rutele de admin (colectarea). Fără el, rutele sunt oprite. */
  adminToken: string | undefined;
  /** Unde trimitem alertele verificării zilnice a magazinelor (o pagină schimbată, o blocare). Fără ea, doar în jurnal. */
  alertEmail: string | undefined;
}

const flag = (v: string | undefined, fallback: boolean) => (v == null || v === "" ? fallback : v === "1" || v === "true");

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const production = env.NODE_ENV === "production";
  return {
    // `API_PORT`, nu `PORT`: uneltele care pornesc frontendul setează `PORT` pentru tot procesul.
    port: Number(env.API_PORT ?? 3000),
    databaseUrl: env.DATABASE_URL || undefined,
    dataDir: env.DATA_DIR ?? "data/pglite",
    appUrl: env.APP_URL ?? "http://localhost:5173",
    secureCookies: flag(env.SECURE_COOKIES, production),
    demoAccount: flag(env.DEMO_ACCOUNT, !production),
    worker: flag(env.WORKER, true),
    catalog: flag(env.CATALOG, true),
    adminToken: env.ADMIN_TOKEN || undefined,
    alertEmail: env.ALERT_EMAIL || undefined,
  };
}
