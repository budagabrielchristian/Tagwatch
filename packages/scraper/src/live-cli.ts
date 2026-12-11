/**
 * Test live: găsește câteva produse în fiecare magazin (prin sitemap) și le citește.
 *   npm run live -w @tagwatch/scraper -- [produse-pe-magazin=3] [fișier-linkuri.txt]
 * Magazinele merg în paralel; în același magazin cererile pleacă la cel puțin 5 secunde.
 * Linkurile citite cu succes se scriu în fișier, gata pentru `npm run collect`.
 */
import { writeFileSync } from "node:fs";
import { BlockedError, DisallowedError, discoverProducts, PoliteFetcher, scrapeProduct, STORES } from "./index.ts";

const perStore = Number(process.argv[2] ?? 3);
const out = process.argv[3];
const fetcher = new PoliteFetcher();
// itGalaxy ne blochează (403); nu-l mai încercăm.
// Al treilea argument, opțional: doar magazinele acestea (ex. `hornbach,teilor`).
const only = process.argv[4]?.split(",");
const stores = STORES.filter((s) => s.id !== "itgalaxy" && (!only || only.includes(s.id)));
const lei = (b: number | null) => (b == null ? "—" : `${(b / 100).toFixed(2)} lei`);
const ok: string[] = [];

const started = Date.now();
await Promise.all(
  stores.map(async (adapter) => {
    const lines: string[] = [];
    try {
      const urls = await discoverProducts(fetcher, adapter, { limit: perStore });
      if (!urls.length) lines.push("  n-am găsit produse în sitemap");
      for (const url of urls) {
        try {
          const r = await scrapeProduct(fetcher, url);
          if (!r.ok) {
            lines.push(`  404  ${url}`);
            continue;
          }
          const p = r.product;
          ok.push(url);
          const stock = p.inStock == null ? "stoc: nu există date" : p.inStock ? "în stoc" : "fără stoc";
          const extra = [p.listPriceBani ? `tăiat ${lei(p.listPriceBani)}` : "", p.variants.length > 1 ? `${p.variants.length} variante` : ""].filter(Boolean).join(", ");
          lines.push(`  ✓ ${lei(p.priceBani).padStart(12)}  ${stock.padEnd(20)} ${p.title.slice(0, 60)}${extra ? ` (${extra})` : ""}`);
        } catch (e) {
          lines.push(`  ✗ ${kind(e)}: ${url}\n      ${e instanceof Error ? e.message.slice(0, 160) : String(e)}`);
          if (e instanceof BlockedError) break;
        }
      }
    } catch (e) {
      lines.push(`  ✗ ${kind(e)} la sitemap: ${e instanceof Error ? e.message.slice(0, 160) : String(e)}`);
    }
    console.log(`\n${adapter.name}\n${lines.join("\n")}`);
  }),
);
console.log(`\nGata în ${Math.round((Date.now() - started) / 1000)} s: ${ok.length} produse citite.`);
if (out) {
  writeFileSync(out, `${ok.join("\n")}\n`);
  console.log(`Linkurile citite sunt în ${out}`);
}

function kind(e: unknown) {
  return e instanceof BlockedError ? "blocat" : e instanceof DisallowedError ? "interzis de robots.txt" : e instanceof Error && e.name === "ParseError" ? "nu s-a putut citi" : "eroare";
}
