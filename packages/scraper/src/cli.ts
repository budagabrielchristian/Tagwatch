/**
 * Verifică manual câteva produse:  npm run scrape -w @tagwatch/scraper -- <link> [<link> …]
 * Cererile la același magazin pleacă la cel puțin 5 secunde una de alta.
 */
import { BlockedError, DisallowedError, PoliteFetcher, scrapeProduct } from "./index.ts";

const urls = process.argv.slice(2);
if (urls.length === 0) {
  console.error("Folosire: npm run scrape -w @tagwatch/scraper -- <link-produs> [<link-produs> …]");
  process.exit(2);
}

const fetcher = new PoliteFetcher();
let failed = 0;
for (const url of urls) {
  try {
    console.log(JSON.stringify(await scrapeProduct(fetcher, url), null, 2));
  } catch (e) {
    failed++;
    const kind = e instanceof BlockedError ? "blocat" : e instanceof DisallowedError ? "interzis de robots.txt" : "eroare";
    console.error(`[${kind}] ${url}: ${e instanceof Error ? e.message : String(e)}`);
  }
}
process.exit(failed ? 1 : 0);
