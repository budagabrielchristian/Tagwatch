/**
 * Colectarea: urmărește o listă de produse fără utilizator, ca să strângem istoric înainte de reduceri.
 *   npm run collect -w @tagwatch/api -- linkuri.txt
 * Fișierul are câte un link de produs pe linie (liniile cu # sunt ignorate). Serverul trebuie să fie pornit,
 * cu același ADMIN_TOKEN în apps/api/.env; el pune produsele în coadă, iar scraper-ul le citește politicos.
 */
import { readFileSync } from "node:fs";

const file = process.argv[2];
const token = process.env.ADMIN_TOKEN;
if (!file || !token) {
  console.error("Folosire: npm run collect -w @tagwatch/api -- <fișier-cu-linkuri>  (cu ADMIN_TOKEN în apps/api/.env)");
  process.exit(2);
}
const urls = readFileSync(file, "utf8")
  .split(/\r?\n/)
  .map((l) => l.trim())
  .filter((l) => l && !l.startsWith("#"));

const res = await fetch(`http://127.0.0.1:${process.env.API_PORT ?? 3000}/api/admin/collect`, {
  method: "POST",
  headers: { "content-type": "application/json", "x-admin-token": token },
  body: JSON.stringify({ urls }),
}).catch(() => null);
if (!res) {
  console.error("Serverul nu răspunde. Pornește-l întâi cu npm run dev:api.");
  process.exit(1);
}
const out = (await res.json()) as { added?: number; existing?: number; rejected?: { url: string; reason: string }[]; error?: string };
if (!res.ok) {
  console.error(out.error ?? `Eroare ${res.status}`);
  process.exit(1);
}
console.log(`Adăugate: ${out.added}, deja în bază: ${out.existing}, respinse: ${out.rejected?.length ?? 0}`);
for (const r of out.rejected ?? []) console.log(`  ✗ ${r.url}: ${r.reason}`);
