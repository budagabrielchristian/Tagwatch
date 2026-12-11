import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { APP_URL, client, makeApp, type TestApp } from "./helpers.ts";

const PASSWORD = "Parola-lunga-123!";

let t: TestApp;
beforeEach(async () => {
  t = await makeApp();
});
afterEach(() => t.close());

/** Un cont nou, conectat. */
async function account(email = "ana@test.example", name = "Ana") {
  const c = client(t.app);
  const res = await c.post("/api/auth/register", { name, email, password: PASSWORD });
  expect(res.status).toBe(201);
  return { c, user: res.body as { id: string; email: string; name: string } };
}

describe("conturi", () => {
  it("crearea contului deschide sesiunea și nu întoarce parola", async () => {
    const { c, user } = await account();
    expect(user).toMatchObject({ email: "ana@test.example", name: "Ana", hasPassword: true });
    expect(JSON.stringify(user)).not.toMatch(/hash|Parola-lunga/i);
    expect((await c.get("/api/me")).body).toMatchObject({ id: user.id });
  });

  it("un vizitator primește null la /me, dar 401 la datele contului", async () => {
    const c = client(t.app);
    expect(await c.get("/api/me")).toMatchObject({ status: 200, body: null });
    for (const url of ["/api/products", "/api/watches", "/api/me/settings", "/api/me/export"]) {
      expect((await c.get(url)).status).toBe(401);
    }
  });

  it("același email nu poate avea două conturi, nici scris cu altfel de litere", async () => {
    await account();
    const res = await client(t.app).post("/api/auth/register", { name: "Alt", email: "ANA@Test.Example", password: PASSWORD });
    expect(res).toMatchObject({ status: 409, body: { field: "email" } });
  });

  it("datele greșite la creare sunt refuzate cu câmpul vinovat", async () => {
    const c = client(t.app);
    expect(await c.post("/api/auth/register", { name: "Ana", email: "nu-e-email", password: PASSWORD })).toMatchObject({ status: 422, body: { field: "email" } });
    expect(await c.post("/api/auth/register", { name: "Ana", email: "ana@test.example", password: "scurta" })).toMatchObject({ status: 422, body: { field: "password" } });
  });

  it("conectarea: același răspuns pentru email necunoscut și parolă greșită", async () => {
    const { c } = await account();
    await c.post("/api/auth/logout");
    const wrong = await c.post("/api/auth/login", { email: "ana@test.example", password: "Gresita-123!" });
    const unknown = await c.post("/api/auth/login", { email: "nimeni@test.example", password: PASSWORD });
    expect(wrong).toEqual(unknown);
    expect(wrong.status).toBe(401);
    expect((await c.post("/api/auth/login", { email: "Ana@Test.example", password: PASSWORD })).status).toBe(200);
  });

  it("ieșirea din cont închide sesiunea pe server, nu doar cookie-ul", async () => {
    const res = await t.app.inject({
      method: "POST",
      url: "/api/auth/register",
      headers: { "content-type": "application/json", origin: APP_URL },
      payload: JSON.stringify({ name: "Ana", email: "ana@test.example", password: PASSWORD }),
    });
    const cookie = `tw_session=${res.cookies.find((c) => c.name === "tw_session")!.value}`;
    const me = () => t.app.inject({ method: "GET", url: "/api/me", headers: { cookie } }).then((r) => r.json());
    expect(await me()).toMatchObject({ email: "ana@test.example" });
    await t.app.inject({ method: "POST", url: "/api/auth/logout", headers: { cookie, "content-type": "application/json", origin: APP_URL } });
    // Cookie-ul vechi, trimis din nou (de exemplu, copiat), nu mai deschide contul.
    expect(await me()).toBeNull();
  });

  it("cookie-ul de sesiune e HttpOnly și SameSite=Lax", async () => {
    const res = await t.app.inject({
      method: "POST",
      url: "/api/auth/register",
      headers: { "content-type": "application/json", origin: APP_URL },
      payload: JSON.stringify({ name: "Ana", email: "ana@test.example", password: PASSWORD }),
    });
    const cookie = res.cookies.find((c) => c.name === "tw_session")!;
    expect(cookie.httpOnly).toBe(true);
    expect(String(cookie.sameSite).toLowerCase()).toBe("lax");
    expect(cookie.path).toBe("/");
  });

  it("schimbă numele și emailul, dar nu pe emailul altui cont", async () => {
    await account("bogdan@test.example", "Bogdan");
    const { c } = await account();
    expect((await c.patch("/api/me", { name: "  Ana Maria " })).body).toMatchObject({ name: "Ana Maria" });
    expect(await c.patch("/api/me", { email: "BOGDAN@test.example" })).toMatchObject({ status: 409, body: { field: "email" } });
    expect((await c.patch("/api/me", { email: "ana.maria@test.example" })).body).toMatchObject({ email: "ana.maria@test.example" });
  });

  it("setările se salvează pe cont, iar cele invalide sunt refuzate", async () => {
    const { c } = await account();
    const settings = (await c.get("/api/me/settings")).body;
    const next = { ...settings, preferences: { ...settings.preferences, stores: ["forit", "hornbach"] } };
    expect((await c.put("/api/me/settings", next)).status).toBe(200);
    expect((await c.get("/api/me/settings")).body.preferences.stores).toEqual(["forit", "hornbach"]);
    expect((await c.put("/api/me/settings", { ...next, preferences: { ...next.preferences, stores: ["nu-exista"] } })).status).toBe(422);

    // Setările unui cont nu se văd din altul.
    const { c: other } = await account("bogdan@test.example", "Bogdan");
    expect((await other.get("/api/me/settings")).body.preferences.stores).not.toEqual(["forit", "hornbach"]);
  });

  it("exportul are contul și setările, fără parolă", async () => {
    const { c } = await account();
    const res = await c.get("/api/me/export");
    expect(res.body).toMatchObject({ account: { email: "ana@test.example" }, settings: expect.any(Object) });
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|Parola-lunga/);
  });

  it("ștergerea contului îl scoate de tot: sesiunea și conectarea nu mai merg", async () => {
    const { c } = await account();
    expect((await c.del("/api/me")).status).toBe(204);
    expect((await c.get("/api/me")).body).toBeNull();
    expect((await c.post("/api/auth/login", { email: "ana@test.example", password: PASSWORD })).status).toBe(401);
    // Emailul se poate folosi din nou.
    expect((await client(t.app).post("/api/auth/register", { name: "Ana", email: "ana@test.example", password: PASSWORD })).status).toBe(201);
  });

  it("contul demo e oprit pe serverul de test", async () => {
    expect((await client(t.app).post("/api/auth/demo")).status).toBe(404);
  });
});

describe("CSRF", () => {
  const send = (headers: Record<string, string>, payload = JSON.stringify({ name: "Ana", email: "ana@test.example", password: PASSWORD })) =>
    t.app.inject({ method: "POST", url: "/api/auth/register", headers, payload });

  it("refuză o modificare trimisă de pe alt site", async () => {
    const res = await send({ "content-type": "application/json", origin: "https://site-strain.example" });
    expect(res.statusCode).toBe(403);
    expect(await client(t.app).post("/api/auth/login", { email: "ana@test.example", password: PASSWORD })).toMatchObject({ status: 401 });
  });

  it("refuză un formular obișnuit (nu JSON), chiar și de pe site-ul nostru", async () => {
    const form = await send({ "content-type": "application/x-www-form-urlencoded", origin: APP_URL }, "name=Ana&email=ana%40test.example");
    expect(form.statusCode).toBe(415);
    const text = await send({ "content-type": "text/plain", origin: APP_URL });
    expect(text.statusCode).toBe(415);
  });

  it("de pe alt site nu se poate nici șterge contul cu cookie-ul utilizatorului", async () => {
    const { c } = await account();
    const reg = await t.app.inject({
      method: "POST",
      url: "/api/auth/login",
      headers: { "content-type": "application/json", origin: APP_URL },
      payload: JSON.stringify({ email: "ana@test.example", password: PASSWORD }),
    });
    const cookie = `tw_session=${reg.cookies.find((x) => x.name === "tw_session")!.value}`;
    const res = await t.app.inject({
      method: "DELETE",
      url: "/api/me",
      headers: { cookie, origin: "https://site-strain.example", "content-type": "application/json" },
    });
    expect(res.statusCode).toBe(403);
    expect((await c.get("/api/me")).body).toMatchObject({ email: "ana@test.example" });
  });

  it("citirile (GET) merg de oriunde, iar o cerere JSON fără Origin (din scripturi) trece", async () => {
    const get = await t.app.inject({ method: "GET", url: "/api/showcase", headers: { origin: "https://site-strain.example" } });
    expect(get.statusCode).toBe(200);
    expect((await send({ "content-type": "application/json" })).statusCode).toBe(201);
  });
});
