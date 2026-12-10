/** `npm run seed`: pune contul demo și vitrina în bază, fără să pornească serverul. */
import { loadConfig } from "./config.ts";
import { openDatabase } from "./db/index.ts";
import { seedDemo } from "./seed.ts";

const config = loadConfig();
const database = await openDatabase({ url: config.databaseUrl, dataDir: config.dataDir });
await seedDemo(database.db);
await database.close();
console.log("Contul demo și vitrina sunt gata.");
