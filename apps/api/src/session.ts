import type { User } from "@tagwatch/shared";
import { and, eq, gt } from "drizzle-orm";
import type { FastifyReply, FastifyRequest } from "fastify";
import type { AppDeps } from "./app.ts";
import { sessions, users } from "./db/schema.ts";
import { newToken, tokenHash } from "./security.ts";
import { DAY } from "./time.ts";

export type UserRow = typeof users.$inferSelect;

export const COOKIE = "tw_session";
const TTL = 30 * DAY;

/** Contul e admin când emailul lui e în `ADMIN_EMAILS`. */
export const isAdminUser = (u: Pick<UserRow, "email"> | null | undefined, adminEmails: string[]) =>
  !!u && adminEmails.includes(u.email.toLowerCase());

export const publicUser = (u: UserRow, adminEmails: string[] = []): User => ({
  id: u.id,
  email: u.email,
  name: u.name,
  createdAt: u.createdAt.toISOString(),
  hasPassword: Boolean(u.passwordHash),
  ...(isAdminUser(u, adminEmails) ? { isAdmin: true } : {}),
});

const cookieOptions = (deps: AppDeps, maxAgeSec: number) => ({
  path: "/",
  httpOnly: true,
  sameSite: "lax" as const,
  secure: deps.config.secureCookies,
  maxAge: maxAgeSec,
});

export async function startSession(deps: AppDeps, reply: FastifyReply, userId: string) {
  const { token, hash } = newToken();
  await deps.db.insert(sessions).values({ tokenHash: hash, userId, expiresAt: new Date(Date.now() + TTL) });
  reply.setCookie(COOKIE, token, cookieOptions(deps, TTL / 1000));
}

export async function endSession(deps: AppDeps, req: FastifyRequest, reply: FastifyReply) {
  const token = req.cookies[COOKIE];
  if (token) await deps.db.delete(sessions).where(eq(sessions.tokenHash, tokenHash(token)));
  reply.clearCookie(COOKIE, { path: "/" });
}

/** Utilizatorul din cookie, sau null. O sesiune folosită în a doua jumătate a vieții ei se prelungește. */
export async function currentUser(deps: AppDeps, req: FastifyRequest, reply: FastifyReply): Promise<UserRow | null> {
  const token = req.cookies[COOKIE];
  if (!token) return null;
  const hash = tokenHash(token);
  const [row] = await deps.db
    .select({ user: users, expiresAt: sessions.expiresAt })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, hash), gt(sessions.expiresAt, new Date())))
    .limit(1);
  if (!row) {
    reply.clearCookie(COOKIE, { path: "/" });
    return null;
  }
  if (row.expiresAt.getTime() - Date.now() < TTL / 2) {
    await deps.db.update(sessions).set({ expiresAt: new Date(Date.now() + TTL) }).where(eq(sessions.tokenHash, hash));
    reply.setCookie(COOKIE, token, cookieOptions(deps, TTL / 1000));
  }
  return row.user;
}
