import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ADMIN_EMAIL, client, makeApp, type TestApp } from "./helpers.ts";

const PASSWORD = "Parola-lunga-123!";

let t: TestApp;
beforeEach(async () => {
  t = await makeApp();
});
afterEach(async () => {
  await t.close();
});

describe("conturile de admin", () => {
  it("un cont din ADMIN_EMAILS vede rutele de admin, fără token", async () => {
    const c = client(t.app);
    // Literele mari din email nu contează.
    const reg = await c.post("/api/auth/register", { name: "Șef", email: ADMIN_EMAIL.toUpperCase(), password: PASSWORD });
    expect(reg.body.isAdmin).toBe(true);
    expect((await c.get("/api/me")).body.isAdmin).toBe(true);
    expect((await c.get("/api/admin/stores")).status).toBe(200);
  });

  it("un cont obișnuit nu le vede", async () => {
    const c = client(t.app);
    const reg = await c.post("/api/auth/register", { name: "Ana", email: "ana@test.example", password: PASSWORD });
    expect(reg.body.isAdmin).toBeUndefined();
    expect((await c.get("/api/admin/stores")).status).toBe(404);
  });
});
