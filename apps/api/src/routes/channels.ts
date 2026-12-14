import type { TelegramChannel } from "@tagwatch/shared";
import { eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { newTelegramCode, TELEGRAM_CODE_TTL } from "../alerts.ts";
import { requireUser, type AppDeps } from "../app.ts";
import { users } from "../db/schema.ts";
import type { UserRow } from "../session.ts";

/** Legarea contului de Telegram: un cod din pagina Alerte, trimis botului cu `/start <cod>`. */
export const channelRoutes = (deps: AppDeps) => async (app: FastifyInstance) => {
  const { db } = deps;

  const state = (u: Pick<UserRow, "telegramChatId" | "telegramCode" | "telegramCodeAt">): TelegramChannel => {
    const fresh = u.telegramCodeAt && Date.now() - u.telegramCodeAt.getTime() < TELEGRAM_CODE_TTL;
    return {
      linked: !!u.telegramChatId,
      code: !u.telegramChatId && fresh ? u.telegramCode : null,
      available: !!deps.telegram?.username,
      botUsername: deps.telegram?.username ?? null,
    };
  };
  const reread = async (id: string) => (await db.select().from(users).where(eq(users.id, id)).limit(1))[0]!;

  app.get("/channels/telegram", async (req, reply) => {
    const me = requireUser(req, reply);
    if (!me) return;
    return state(await reread(me.id));
  });

  app.post("/channels/telegram/link", async (req, reply) => {
    const me = requireUser(req, reply);
    if (!me) return;
    if (!deps.telegram?.username) return reply.code(503).send({ error: "Botul de Telegram nu e pornit pe server." });
    await newTelegramCode(db, me.id, new Date());
    return state(await reread(me.id));
  });

  /** „Am trimis codul”: botul leagă contul singur, aici doar citim starea din nou. */
  app.post("/channels/telegram/confirm", async (req, reply) => {
    const me = requireUser(req, reply);
    if (!me) return;
    return state(await reread(me.id));
  });

  app.post("/channels/telegram/unlink", async (req, reply) => {
    const me = requireUser(req, reply);
    if (!me) return;
    await db.update(users).set({ telegramChatId: null, telegramCode: null, telegramCodeAt: null }).where(eq(users.id, me.id));
    return state(await reread(me.id));
  });
};
