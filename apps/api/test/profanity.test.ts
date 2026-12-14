import { PROFANITY_WARNING } from "@tagwatch/shared";
import { afterEach, beforeEach, expect, it } from "vitest";
import { client, makeApp, type TestApp } from "./helpers.ts";

let t: TestApp;
let c: ReturnType<typeof client>;
beforeEach(async () => {
  t = await makeApp();
  c = client(t.app);
  await c.post("/api/auth/register", { email: "vulgar@test.example", password: "Parola-lunga-123!", name: "Ana" });
});
afterEach(async () => {
  await t.close();
});

it("o căutare vulgară primește avertismentul, nu rezultate", async () => {
  const res = await c.get(`/api/search?q=${encodeURIComponent("televizor pula")}`);
  expect(res.status).toBe(400);
  expect(res.body).toEqual({ error: PROFANITY_WARNING });
});

it("cuvintele care doar seamănă trec", async () => {
  const res = await c.get(`/api/search?q=${encodeURIComponent("pulover")}`);
  expect(res.status).toBe(200);
});
