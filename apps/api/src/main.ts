import { buildApp } from "./app.ts";
import { CatalogIndexer } from "./catalog.ts";
import { loadConfig } from "./config.ts";
import { openDatabase } from "./db/index.ts";
import { consoleMailer } from "./mailer.ts";
import { seedDemo } from "./seed.ts";
import { StoreChecker } from "./store-check.ts";
import { Worker } from "./worker.ts";

const config = loadConfig();
const database = await openDatabase({ url: config.databaseUrl, dataDir: config.dataDir });
if (config.demoAccount) await seedDemo(database.db);

const worker = new Worker(database.db, { log: (m) => console.log(`[scraper] ${m}`) });
// Catalogul folosește același fetcher ca scraper-ul, deci același ritm politicos pe fiecare magazin.
const catalog = new CatalogIndexer(database.db, worker.fetcher, { log: (m) => console.log(`[catalog] ${m}`) });
const catalogOn = config.worker && config.catalog;
// Verificarea zilnică a magazinelor, tot prin fetcher-ul comun (banda lentă).
const storeChecker = new StoreChecker(database.db, worker.fetcher, {
  mailer: consoleMailer,
  alertEmail: config.alertEmail,
  log: (m) => console.log(`[verificare] ${m}`),
});
const app = await buildApp({
  db: database.db,
  config,
  worker,
  mailer: consoleMailer,
  catalog: catalogOn ? catalog : undefined,
  storeChecker: config.worker ? storeChecker : undefined,
});

await app.listen({ port: config.port, host: "127.0.0.1" });
console.log(`API pe http://127.0.0.1:${config.port} · baza: ${config.databaseUrl ? "Postgres" : `PGlite (${config.dataDir})`}`);
if (config.worker) await worker.start();
if (catalogOn) catalog.start();
if (config.worker) storeChecker.start();

const shutdown = async () => {
  catalog.stop();
  storeChecker.stop();
  await worker.stop();
  await app.close();
  await database.close();
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
