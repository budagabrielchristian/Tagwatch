import { AlertSender, linkTelegram, unlinkTelegramChat } from "./alerts.ts";
import { buildApp } from "./app.ts";
import { CatalogIndexer } from "./catalog.ts";
import { loadConfig } from "./config.ts";
import { openDatabase } from "./db/index.ts";
import { pickMailer } from "./mailer.ts";
import { StoreChecker } from "./store-check.ts";
import { TelegramBot } from "./telegram.ts";
import { Worker } from "./worker.ts";

const config = loadConfig();
const database = await openDatabase({ url: config.databaseUrl, dataDir: config.dataDir });

const mailer = pickMailer(config);
const telegram = config.telegramToken ? new TelegramBot(config.telegramToken, { log: (m) => console.log(`[telegram] ${m}`) }) : undefined;
const alerts = new AlertSender(database.db, { mailer, telegram, appUrl: config.appUrl, log: (m) => console.log(`[alerte] ${m}`) });

const worker = new Worker(database.db, { log: (m) => console.log(`[scraper] ${m}`) });
// Catalogul folosește același fetcher ca scraper-ul, deci același ritm politicos pe fiecare magazin.
const catalog = new CatalogIndexer(database.db, worker.fetcher, { log: (m) => console.log(`[catalog] ${m}`) });
const catalogOn = config.worker && config.catalog;
// Verificarea zilnică a magazinelor, tot prin fetcher-ul comun (banda lentă).
const storeChecker = new StoreChecker(database.db, worker.fetcher, {
  mailer,
  alertEmail: config.alertEmail,
  log: (m) => console.log(`[verificare] ${m}`),
});
const app = await buildApp({
  db: database.db,
  config,
  worker,
  mailer,
  catalog: catalogOn ? catalog : undefined,
  storeChecker: config.worker ? storeChecker : undefined,
  telegram,
});

await app.listen({ port: config.port, host: "127.0.0.1" });
console.log(`API pe http://127.0.0.1:${config.port} · baza: ${config.databaseUrl ? "Postgres" : `PGlite (${config.dataDir})`}`);
if (config.worker) await worker.start();
if (catalogOn) catalog.start();
if (config.worker) storeChecker.start();
if (telegram) {
  await telegram
    .start({
      onStart: (chatId, code) => linkTelegram(database.db, chatId, code, new Date()),
      onStop: (chatId) => unlinkTelegramChat(database.db, chatId),
    })
    .then(() => console.log(`Botul de Telegram: @${telegram.username}`))
    .catch((e) => console.log(`[telegram] botul nu pornește: ${e instanceof Error ? e.message : e}`));
}
alerts.start();
console.log(`Alertele pleacă pe email prin ${config.resendApiKey && config.mailFrom ? "Resend" : "consolă (fără RESEND_API_KEY)"}${telegram ? " și pe Telegram" : ""}.`);

const shutdown = async () => {
  catalog.stop();
  storeChecker.stop();
  telegram?.stop();
  await worker.stop();
  await alerts.stop();
  await app.close();
  await database.close();
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
