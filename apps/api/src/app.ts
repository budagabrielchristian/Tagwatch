import cookie from "@fastify/cookie";
import rateLimit from "@fastify/rate-limit";
import Fastify, { type FastifyReply, type FastifyRequest } from "fastify";
import type { z } from "zod";
import type { Config } from "./config.ts";
import type { Db } from "./db/index.ts";
import { accountRoutes } from "./routes/account.ts";
import { adminRoutes } from "./routes/admin.ts";
import { channelRoutes } from "./routes/channels.ts";
import { productRoutes } from "./routes/products.ts";
import { storeRoutes } from "./routes/stores.ts";
import { currentUser, type UserRow } from "./session.ts";
import type { Mailer } from "./mailer.ts";
import type { TelegramBot } from "./telegram.ts";
import type { StoreChecker } from "./store-check.ts";
import type { CatalogIndexer } from "./catalog.ts";
import type { Worker } from "./worker.ts";

export interface AppDeps {
  db: Db;
  config: Config;
  worker: Worker;
  /** Catalogul pentru căutare; lipsește în teste și când e oprit. */
  catalog?: CatalogIndexer;
  /** Verificarea zilnică a magazinelor; lipsește în teste și când worker-ul e oprit. */
  storeChecker?: StoreChecker;
  mailer: Mailer;
  /** Botul de Telegram; lipsește fără `TELEGRAM_BOT_TOKEN` și în teste. */
  telegram?: TelegramBot;
}

declare module "fastify" {
  interface FastifyRequest {
    user: UserRow | null;
  }
}

export type Ctx = AppDeps;

/** Primul mesaj de eroare din Zod, cu câmpul lui, cum îl așteaptă formularele. */
export function invalid(reply: FastifyReply, error: z.ZodError) {
  const issue = error.issues[0];
  return reply.code(422).send({ error: issue?.message ?? "Date invalide.", field: String(issue?.path[0] ?? "") });
}

export function requireUser(req: FastifyRequest, reply: FastifyReply): UserRow | null {
  if (!req.user) {
    void reply.code(401).send({ error: "Conectează-te ca să continui." });
    return null;
  }
  return req.user;
}

const MUTATING = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export async function buildApp(deps: AppDeps) {
  const app = Fastify({ logger: false, trustProxy: true, bodyLimit: 64 * 1024 });

  // Un corp gol (POST /logout, DELETE) e permis; restul trebuie să fie JSON valid.
  app.removeContentTypeParser("application/json");
  app.addContentTypeParser("application/json", { parseAs: "string" }, (_req, body, done) => {
    const text = String(body);
    if (!text.trim()) return done(null, undefined);
    try {
      done(null, JSON.parse(text));
    } catch {
      const err = Object.assign(new Error("JSON invalid"), { statusCode: 400 });
      done(err, undefined);
    }
  });

  await app.register(cookie);
  await app.register(rateLimit, { global: false });

  /**
   * Apărare CSRF: cookie-ul e SameSite=Lax, iar orice modificare trebuie să vină ca JSON
   * (un formular de pe alt site nu poate trimite asta) și, dacă browserul spune de unde vine, de pe site-ul nostru.
   */
  const appOrigin = new URL(deps.config.appUrl).origin;
  app.addHook("onRequest", async (req, reply) => {
    if (!MUTATING.has(req.method)) return;
    const origin = req.headers.origin;
    if (origin && !sameSite(origin, appOrigin)) return reply.code(403).send({ error: "Cerere respinsă." });
    if (!String(req.headers["content-type"] ?? "").startsWith("application/json")) {
      return reply.code(415).send({ error: "Cererea trebuie trimisă ca JSON." });
    }
  });

  app.decorateRequest("user", null);
  app.addHook("preHandler", async (req, reply) => {
    req.user = await currentUser(deps, req, reply);
  });

  app.setErrorHandler((err: Error & { statusCode?: number }, req, reply) => {
    const status = err.statusCode ?? 500;
    if (status >= 500) req.log.error(err);
    if (status >= 500) console.error(err);
    const error = status === 429 ? "Prea multe încercări. Așteaptă câteva minute." : status >= 500 ? "Ceva n-a mers. Încearcă din nou." : err.message;
    return reply.code(status).send({ error });
  });

  app.get("/api/health", async () => ({ ok: true }));
  await app.register(accountRoutes(deps), { prefix: "/api" });
  await app.register(productRoutes(deps), { prefix: "/api" });
  await app.register(adminRoutes(deps), { prefix: "/api" });
  await app.register(channelRoutes(deps), { prefix: "/api" });
  await app.register(storeRoutes(deps), { prefix: "/api" });
  return app;
}

const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * Aceeași origine ca frontendul. Local, `localhost`, `127.0.0.1` și `[::1]` sunt același calculator: pe același port
 * le primim pe toate, altfel deschiderea site-ului la 127.0.0.1 ar respinge orice modificare (și ieșirea din cont).
 */
export function sameSite(origin: string, appOrigin: string): boolean {
  if (origin === appOrigin) return true;
  try {
    const a = new URL(origin);
    const b = new URL(appOrigin);
    return a.protocol === b.protocol && a.port === b.port && LOOPBACK.has(a.hostname) && LOOPBACK.has(b.hostname);
  } catch {
    return false;
  }
}
