import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { client, makeApp, type TestApp } from "./helpers.ts";

const OLD = "Parola-veche-123!";
const NEW = "Parola-noua-456!";

describe("parola: resetare și schimbare", () => {
  let t: TestApp;
  beforeEach(async () => {
    t = await makeApp();
  });
  afterEach(() => t.close());

  /** Contul de test, deconectat, și tokenul din emailul de resetare. */
  async function resetToken() {
    const c = client(t.app);
    expect((await c.post("/api/auth/register", { name: "Ana", email: "ana@test.example", password: OLD })).status).toBe(201);
    await c.post("/api/auth/logout");
    expect((await c.post("/api/auth/forgot", { email: "ana@test.example" })).status).toBe(204);
    const token = t.mail.at(-1)!.text.match(/token=([\w-]+)/)![1]!;
    return { c, token };
  }

  it("trimite linkul doar pentru un cont existent, cu același răspuns", async () => {
    const c = client(t.app);
    expect((await c.post("/api/auth/forgot", { email: "nimeni@test.example" })).status).toBe(204);
    expect(t.mail).toHaveLength(0);
  });

  it("refuză parola de acum, fără să consume linkul", async () => {
    const { c, token } = await resetToken();
    const same = await c.post("/api/auth/reset", { token, password: OLD });
    expect(same).toMatchObject({ status: 422, body: { field: "password" } });

    expect((await c.post("/api/auth/reset", { token, password: NEW })).status).toBe(200);
    expect((await c.get("/api/me")).body).toMatchObject({ email: "ana@test.example" });
  });

  it("linkul merge o singură dată, iar parola nouă e cea bună", async () => {
    const { c, token } = await resetToken();
    expect((await c.post("/api/auth/reset", { token, password: NEW })).status).toBe(200);
    expect((await c.post("/api/auth/reset", { token, password: "Alta-parola-789!" })).status).toBe(410);
    await c.post("/api/auth/logout");
    expect((await c.post("/api/auth/login", { email: "ana@test.example", password: OLD })).status).toBe(401);
    expect((await c.post("/api/auth/login", { email: "ana@test.example", password: NEW })).status).toBe(200);
  });

  it("la schimbarea din profil, parola nouă trebuie să fie alta", async () => {
    const c = client(t.app);
    await c.post("/api/auth/register", { name: "Ana", email: "ana@test.example", password: OLD });
    expect(await c.post("/api/me/password", { current: OLD, next: OLD })).toMatchObject({ status: 422, body: { field: "next" } });
    expect((await c.post("/api/me/password", { current: OLD, next: NEW })).status).toBe(204);
  });
});
