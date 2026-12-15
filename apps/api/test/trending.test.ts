import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { products, userProducts, users } from "../src/db/schema.ts";
import { client, makeApp, trackedProduct, type TestApp } from "./helpers.ts";

let t: TestApp;
beforeEach(async () => {
  t = await makeApp();
});
afterEach(async () => {
  await t.close();
});

describe("trending", () => {
  it("cele mai urmărite întâi, cu numărul de conturi, fără produsele scoase de pe site", async () => {
    await trackedProduct(t, "https://www.forit.ro/unu-test/p", "unu", 1);
    await trackedProduct(t, "https://www.forit.ro/trei-test/p", "trei", 3);
    await trackedProduct(t, "https://www.forit.ro/doi-test/p", "doi", 2);
    const gone = await trackedProduct(t, "https://www.forit.ro/vechi-test/p", "vechi", 5);
    await t.database.db.update(products).set({ state: "gone" }).where(eq(products.id, gone));

    const c = client(t.app);
    expect((await c.get("/api/trending")).status).toBe(401);
    const reg = await c.post("/api/auth/register", { name: "Ana", email: "ana@test.example", password: "Parola-lunga-123!" });
    const [me] = await t.database.db.select().from(users).where(eq(users.email, "ana@test.example"));
    await t.database.db.insert(userProducts).values({ userId: me!.id, productId: "p-doi" });
    expect(reg.status).toBe(201);

    const { body } = await c.get("/api/trending?limit=2");
    expect(body.map((p: { id: string; watchers: number; mine: boolean }) => [p.id, p.watchers, p.mine])).toEqual([
      ["p-doi", 3, true],
      ["p-trei", 3, false],
    ]);
  });
});
