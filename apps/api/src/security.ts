import { createHash, randomBytes, randomUUID } from "node:crypto";
import { hash, verify } from "@node-rs/argon2";

/** argon2id cu parametrii recomandați de OWASP (19 MiB, 2 treceri). */
const ARGON = { memoryCost: 19456, timeCost: 2, parallelism: 1 };

export const hashPassword = (password: string) => hash(password, ARGON);

export async function verifyPassword(stored: string | null, password: string): Promise<boolean> {
  if (!stored) return false;
  try {
    return await verify(stored, password);
  } catch {
    return false;
  }
}

/** Un hash calculat degeaba, ca un email inexistent să răspundă la fel de încet ca unul existent. */
let dummy: Promise<string> | null = null;
export async function burnTime(password: string) {
  dummy ??= hashPassword("tagwatch-timing-equaliser");
  await verifyPassword(await dummy, password);
}

/** Token aleator pentru cookie sau link; în bază păstrăm doar hash-ul lui. */
export function newToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: tokenHash(token) };
}

export const tokenHash = (token: string) => createHash("sha256").update(token).digest("hex");

export const newId = (prefix: string) => `${prefix}_${randomUUID().replaceAll("-", "").slice(0, 20)}`;
