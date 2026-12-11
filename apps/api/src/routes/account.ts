import {
  ChangePasswordInput,
  defaultSettings,
  ForgotPasswordInput,
  LoginInput,
  RegisterInput,
  ResetPasswordInput,
  UpdateAccountInput,
  UserSettings,
} from "@tagwatch/shared";
import { and, eq, gt, isNull, ne, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { invalid, requireUser, type AppDeps } from "../app.ts";
import { passwordResets, sessions, users } from "../db/schema.ts";
import { exportFor, statsFor } from "../routes/products.ts";
import { burnTime, hashPassword, newId, newToken, tokenHash, verifyPassword } from "../security.ts";

const SAME_PASSWORD = "Parola nouă trebuie să fie diferită de cea de acum.";
import { endSession, publicUser, startSession } from "../session.ts";
import { HOUR } from "../time.ts";

/** Contul demonstrativ, creat de `npm run seed`. */
export const DEMO_USER_ID = "u-demo";

/** Încercări de conectare: 10 la 15 minute de la aceeași adresă. */
const strict = { config: { rateLimit: { max: 10, timeWindow: "15 minutes" } } };

export const accountRoutes = (deps: AppDeps) => async (app: FastifyInstance) => {
  const { db } = deps;
  const byEmail = async (email: string) =>
    (await db.select().from(users).where(sql`lower(${users.email}) = lower(${email})`).limit(1))[0];

  // Vizitatorul primește null, nu 401: nu e o eroare să nu ai cont.
  app.get("/me", async (req) => (req.user ? publicUser(req.user) : null));

  app.post("/auth/register", strict, async (req, reply) => {
    const body = RegisterInput.safeParse(req.body);
    if (!body.success) return invalid(reply, body.error);
    if (await byEmail(body.data.email)) {
      return reply.code(409).send({ error: "Există deja un cont cu emailul ăsta. Conectează-te.", field: "email" });
    }
    const [user] = await db
      .insert(users)
      .values({
        id: newId("u"),
        email: body.data.email.trim(),
        name: body.data.name.trim(),
        passwordHash: await hashPassword(body.data.password),
        settings: defaultSettings(),
      })
      .returning();
    await startSession(deps, reply, user!.id);
    return reply.code(201).send(publicUser(user!));
  });

  app.post("/auth/login", strict, async (req, reply) => {
    const body = LoginInput.safeParse(req.body);
    if (!body.success) return invalid(reply, body.error);
    const user = await byEmail(body.data.email);
    // Același răspuns și același timp pentru email necunoscut și parolă greșită: nu dezvăluim cine are cont.
    const ok = user ? await verifyPassword(user.passwordHash, body.data.password) : (await burnTime(body.data.password), false);
    if (!user || !ok) return reply.code(401).send({ error: "Emailul sau parola nu se potrivesc." });
    await startSession(deps, reply, user.id);
    return publicUser(user);
  });

  app.post("/auth/demo", async (_req, reply) => {
    const [demo] = deps.config.demoAccount ? await db.select().from(users).where(eq(users.id, DEMO_USER_ID)).limit(1) : [];
    if (!demo) return reply.code(404).send({ error: "Contul demo nu e pornit pe serverul ăsta." });
    await startSession(deps, reply, demo.id);
    return publicUser(demo);
  });

  app.post("/auth/logout", async (req, reply) => {
    await endSession(deps, req, reply);
    return reply.code(204).send();
  });

  /** Linkul de resetare pleacă doar dacă emailul are cont; răspunsul e același oricum. */
  app.post("/auth/forgot", strict, async (req, reply) => {
    const body = ForgotPasswordInput.safeParse(req.body);
    if (!body.success) return invalid(reply, body.error);
    const user = await byEmail(body.data.email);
    if (user) {
      const { token, hash } = newToken();
      await db.insert(passwordResets).values({ tokenHash: hash, userId: user.id, expiresAt: new Date(Date.now() + HOUR) });
      const link = `${deps.config.appUrl}/resetare-parola?token=${token}`;
      await deps.mailer.send(
        user.email,
        "Resetează parola Tagwatch",
        `Ai cerut o parolă nouă. Deschide linkul în următoarea oră:\n${link}\n\nDacă n-ai cerut tu, ignoră mesajul.`,
      );
    }
    return reply.code(204).send();
  });

  app.post("/auth/reset", strict, async (req, reply) => {
    const body = ResetPasswordInput.safeParse(req.body);
    if (!body.success) return invalid(reply, body.error);
    const hash = tokenHash(body.data.token);
    const [reset] = await db
      .select()
      .from(passwordResets)
      .where(and(eq(passwordResets.tokenHash, hash), gt(passwordResets.expiresAt, new Date()), isNull(passwordResets.usedAt)))
      .limit(1);
    if (!reset) return reply.code(410).send({ error: "Linkul a expirat sau a fost folosit. Cere unul nou.", field: "token" });
    // Înainte să consumăm linkul, ca omul să poată încerca altă parolă cu același link.
    const [current] = await db.select({ passwordHash: users.passwordHash }).from(users).where(eq(users.id, reset.userId)).limit(1);
    if (current?.passwordHash && (await verifyPassword(current.passwordHash, body.data.password))) {
      return reply.code(422).send({ error: SAME_PASSWORD, field: "password" });
    }
    await db.update(passwordResets).set({ usedAt: new Date() }).where(eq(passwordResets.tokenHash, hash));
    const [user] = await db
      .update(users)
      .set({ passwordHash: await hashPassword(body.data.password) })
      .where(eq(users.id, reset.userId))
      .returning();
    // Parola nouă închide toate sesiunile vechi, inclusiv pe ale cuiva care o știa pe cea veche.
    await db.delete(sessions).where(eq(sessions.userId, reset.userId));
    await startSession(deps, reply, reset.userId);
    return publicUser(user!);
  });

  app.patch("/me", async (req, reply) => {
    const me = requireUser(req, reply);
    if (!me) return;
    const body = UpdateAccountInput.safeParse(req.body);
    if (!body.success) return invalid(reply, body.error);
    const { name, email } = body.data;
    if (email) {
      const [taken] = await db
        .select({ id: users.id })
        .from(users)
        .where(and(sql`lower(${users.email}) = lower(${email})`, ne(users.id, me.id)))
        .limit(1);
      if (taken) return reply.code(409).send({ error: "Emailul ăsta e folosit de alt cont.", field: "email" });
    }
    const [user] = await db
      .update(users)
      .set({ ...(name ? { name: name.trim() } : {}), ...(email ? { email: email.trim() } : {}) })
      .where(eq(users.id, me.id))
      .returning();
    return publicUser(user!);
  });

  app.post("/me/password", strict, async (req, reply) => {
    const me = requireUser(req, reply);
    if (!me) return;
    const body = ChangePasswordInput.safeParse(req.body);
    if (!body.success) return invalid(reply, body.error);
    // Contul demo n-are parolă: și-o poate seta direct.
    if (me.passwordHash && !(await verifyPassword(me.passwordHash, body.data.current))) {
      return reply.code(422).send({ error: "Parola de acum nu se potrivește.", field: "current" });
    }
    if (me.passwordHash && (await verifyPassword(me.passwordHash, body.data.next))) {
      return reply.code(422).send({ error: SAME_PASSWORD, field: "next" });
    }
    await db.update(users).set({ passwordHash: await hashPassword(body.data.next) }).where(eq(users.id, me.id));
    return reply.code(204).send();
  });

  app.delete("/me", async (req, reply) => {
    const me = requireUser(req, reply);
    if (!me) return;
    // Sesiunile, produsele urmărite și alertele pleacă odată cu contul (ON DELETE CASCADE).
    await db.delete(users).where(eq(users.id, me.id));
    reply.clearCookie("tw_session", { path: "/" });
    return reply.code(204).send();
  });

  app.get("/me/settings", async (req, reply) => {
    const me = requireUser(req, reply);
    if (!me) return;
    return UserSettings.parse(me.settings);
  });

  app.put("/me/settings", async (req, reply) => {
    const me = requireUser(req, reply);
    if (!me) return;
    const body = UserSettings.safeParse(req.body);
    if (!body.success) return invalid(reply, body.error);
    await db.update(users).set({ settings: body.data }).where(eq(users.id, me.id));
    return body.data;
  });

  app.get("/me/stats", async (req, reply) => {
    const me = requireUser(req, reply);
    if (!me) return;
    return statsFor(deps, me.id);
  });

  app.get("/me/export", async (req, reply) => {
    const me = requireUser(req, reply);
    if (!me) return;
    return { account: publicUser(me), settings: me.settings, ...(await exportFor(deps, me.id)) };
  });
};
