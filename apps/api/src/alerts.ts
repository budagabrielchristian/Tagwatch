import { STORE_NAME, type AlertChannel, type UserSettings, type WatchRule } from "@tagwatch/shared";
import { and, asc, eq, gte, isNull, lt, lte, sql } from "drizzle-orm";
import { randomBytes } from "node:crypto";
import type { Db } from "./db/index.ts";
import { alertEvents, products, users, watches } from "./db/schema.ts";
import type { Mailer } from "./mailer.ts";
import { TelegramGoneError, type TelegramBot } from "./telegram.ts";
import { MINUTE } from "./time.ts";

/** Starea produsului la o citire: prețul (null fără stoc) și stocul. */
export interface Reading {
  priceBani: number | null;
  inStock: boolean | null;
}

const nf0 = new Intl.NumberFormat("ro-RO", { maximumFractionDigits: 0 });
const nf2 = new Intl.NumberFormat("ro-RO", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export function money(bani: number, currency = "RON"): string {
  const num = bani % 100 === 0 ? nf0.format(bani / 100) : nf2.format(bani / 100);
  return currency === "EUR" ? `${num} €` : `${num} lei`;
}

/**
 * Sună alerta la citirea asta? Doar la o schimbare față de citirea dinainte, ca aceeași stare să nu trimită
 * același mesaj în fiecare zi: prețul scade, trece sub prag, produsul revine în stoc.
 */
export function fires(rule: WatchRule, minDropPct: number | null, before: Reading, after: Reading): boolean {
  const was = before.priceBani;
  const now = after.priceBani;
  switch (rule.kind) {
    case "any_drop":
      return was != null && now != null && now < was && (minDropPct == null || (was - now) / was >= minDropPct - 1e-9);
    case "below":
      return now != null && now <= rule.targetBani && (was == null || was > rule.targetBani);
    case "restock":
      return before.inStock === false && after.inStock === true;
  }
}

function message(rule: WatchRule, p: { title: string; store: keyof typeof STORE_NAME; currency: string }, before: Reading, after: Reading) {
  const store = STORE_NAME[p.store];
  const now = after.priceBani!;
  const m = (b: number) => money(b, p.currency);
  switch (rule.kind) {
    case "any_drop": {
      const pct = Math.round(((before.priceBani! - now) / before.priceBani!) * 100);
      return {
        subject: `A scăzut prețul: ${p.title}`,
        text: `${p.title}\n${store}: ${m(before.priceBani!)} → ${m(now)}${pct >= 1 ? ` (−${pct}%)` : ""}.`,
      };
    }
    case "below":
      return {
        subject: `Sub prețul tău: ${p.title}`,
        text: `${p.title}\n${store}: ${m(now)}, sub pragul tău de ${m(rule.targetBani)}.`,
      };
    case "restock":
      return {
        subject: `Din nou în stoc: ${p.title}`,
        text: `${p.title}\n${store} îl are din nou în stoc${after.priceBani != null ? `, la ${m(now)}` : ""}.`,
      };
  }
}

/** Minutul zilei la București. */
function minuteInBucharest(at: Date): number {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Bucharest", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(at);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return get("hour") * 60 + get("minute");
}

/** Când poate pleca o alertă: acum, sau la sfârșitul orelor de liniște (ora României). */
export function sendAfter(quiet: UserSettings["notifications"]["quietHours"] | undefined, now: Date): Date {
  if (!quiet?.enabled) return now;
  const clock = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
  const from = clock(quiet.from);
  const to = clock(quiet.to);
  if (from === to) return now;
  const m = minuteInBucharest(now);
  // Intervalul poate trece de miezul nopții (22:00–08:00).
  const inside = from < to ? m >= from && m < to : m >= from || m < to;
  if (!inside) return now;
  const wait = (to - m + 24 * 60) % (24 * 60);
  return new Date(now.getTime() + wait * MINUTE - now.getSeconds() * 1000 - now.getMilliseconds());
}

/**
 * După o citire: pune în coadă alertele care sună, câte un mesaj pe fiecare canal ales. Un mesaj care așteaptă încă
 * (orele de liniște) e înlocuit cu starea nouă, ca dimineața să vină unul singur, cu prețul de acum.
 */
export async function queueAlerts(db: Db, productId: string, before: Reading, after: Reading, now: Date): Promise<number> {
  const rows = await db
    .select({ watch: watches, settings: users.settings, product: { title: products.title, store: products.store, currency: products.currency } })
    .from(watches)
    .innerJoin(users, eq(users.id, watches.userId))
    .innerJoin(products, eq(products.id, watches.productId))
    .where(and(eq(watches.productId, productId), eq(watches.active, true)));
  let queued = 0;
  for (const { watch, settings, product } of rows) {
    if (!fires(watch.rule, watch.minDropPct, before, after)) continue;
    const { subject, text } = message(watch.rule, product, before, after);
    for (const channel of watch.channels) {
      const [waiting] = await db
        .select({ id: alertEvents.id })
        .from(alertEvents)
        .where(
          and(
            eq(alertEvents.watchId, watch.id),
            eq(alertEvents.channel, channel),
            isNull(alertEvents.sentAt),
            lt(alertEvents.attempts, MAX_ATTEMPTS),
          ),
        )
        .limit(1);
      if (waiting) {
        await db.update(alertEvents).set({ subject, text }).where(eq(alertEvents.id, waiting.id));
      } else {
        await db.insert(alertEvents).values({
          userId: watch.userId,
          watchId: watch.id,
          productId,
          channel,
          subject,
          text,
          sendAfter: sendAfter(settings.notifications?.quietHours, now),
        });
      }
    }
    queued++;
  }
  return queued;
}

const MAX_ATTEMPTS = 5;

export interface AlertSenderOptions {
  mailer: Mailer;
  telegram?: TelegramBot;
  appUrl: string;
  now?: () => Date;
  log?: (msg: string) => void;
  intervalMs?: number;
}

/** Trimite alertele din coadă al căror moment a venit. Telegram nelegat sau oprit: pleacă pe email. */
export class AlertSender {
  private timer: NodeJS.Timeout | null = null;
  private running: Promise<number> | null = null;
  private readonly now: () => Date;
  private readonly log: (msg: string) => void;

  constructor(
    private readonly db: Db,
    private readonly opts: AlertSenderOptions,
  ) {
    this.now = opts.now ?? (() => new Date());
    this.log = opts.log ?? (() => {});
  }

  start() {
    this.timer ??= setInterval(() => void this.flush(), this.opts.intervalMs ?? 30_000);
    void this.flush();
  }

  async stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    await this.running;
  }

  /** O trecere prin coadă; întoarce câte alerte au plecat. */
  flush(): Promise<number> {
    this.running ??= this.sendDue().finally(() => (this.running = null));
    return this.running;
  }

  private async sendDue(): Promise<number> {
    const now = this.now();
    const due = await this.db
      .select({ event: alertEvents, email: users.email, chatId: users.telegramChatId, channels: watches.channels })
      .from(alertEvents)
      .innerJoin(users, eq(users.id, alertEvents.userId))
      .innerJoin(watches, eq(watches.id, alertEvents.watchId))
      .where(and(isNull(alertEvents.sentAt), lte(alertEvents.sendAfter, now), lt(alertEvents.attempts, MAX_ATTEMPTS)))
      .orderBy(asc(alertEvents.sendAfter))
      .limit(50);
    let sent = 0;
    for (const { event, email, chatId, channels } of due) {
      const link = `${this.opts.appUrl}/p/${event.productId}`;
      const viaTelegram = event.channel === "telegram" && this.opts.telegram && chatId;
      // Telegram nu merge, dar alerta pleacă oricum și pe email: nu trimitem același email de două ori.
      if (event.channel === "telegram" && !viaTelegram && channels.includes("email")) {
        await this.db
          .update(alertEvents)
          .set({ sentAt: now, sentVia: null, attempts: event.attempts + 1, error: "Telegram nelegat; a plecat doar emailul" })
          .where(eq(alertEvents.id, event.id));
        continue;
      }
      try {
        if (viaTelegram) await this.opts.telegram!.send(chatId, `${event.text}\n\n${link}`);
        else await this.opts.mailer.send(email, event.subject, `${event.text}\n\nVezi istoricul prețului: ${link}\n\nPrimești emailul pentru că ai pus o alertă pe Tagwatch. O oprești din pagina Alerte.`);
        const via: AlertChannel = viaTelegram ? "telegram" : "email";
        await this.db.update(alertEvents).set({ sentAt: now, sentVia: via, attempts: event.attempts + 1, error: null }).where(eq(alertEvents.id, event.id));
        await this.db.update(watches).set({ lastSentAt: now }).where(eq(watches.id, event.watchId));
        sent++;
      } catch (e) {
        const reason = e instanceof Error ? e.message : String(e);
        // Botul a fost blocat: dezlegăm contul, iar alerta pleacă pe email la încercarea următoare.
        if (e instanceof TelegramGoneError) await this.db.update(users).set({ telegramChatId: null }).where(eq(users.id, event.userId));
        const attempts = event.attempts + 1;
        this.log(`alerta ${event.id} n-a plecat (${attempts}/${MAX_ATTEMPTS}): ${reason}`);
        await this.db
          .update(alertEvents)
          .set({ attempts, error: reason.slice(0, 300), sendAfter: new Date(now.getTime() + attempts * 5 * MINUTE) })
          .where(eq(alertEvents.id, event.id));
      }
    }
    return sent;
  }
}

/* ---------------------------------------------------------------- legarea contului de Telegram */

/** Cât e valabil un cod de legare. */
export const TELEGRAM_CODE_TTL = 30 * MINUTE;

export async function newTelegramCode(db: Db, userId: string, now: Date): Promise<string> {
  // Fără litere care se confundă (0/O, 1/I), ca să poată fi și tastat.
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const code = [...randomBytes(8)].map((b) => alphabet[b % alphabet.length]).join("");
  await db.update(users).set({ telegramCode: code, telegramCodeAt: now }).where(eq(users.id, userId));
  return code;
}

/** `/start <cod>` primit de bot: leagă conversația de contul care a cerut codul. */
export async function linkTelegram(db: Db, chatId: string, code: string, now: Date): Promise<string> {
  const [user] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.telegramCode, code.toUpperCase()), gte(users.telegramCodeAt, new Date(now.getTime() - TELEGRAM_CODE_TTL))))
    .limit(1);
  if (!user) return "Codul nu e bun sau a expirat. Cere unul nou din pagina Alerte pe Tagwatch.";
  // O conversație Telegram e legată de un singur cont.
  await db.update(users).set({ telegramChatId: null }).where(eq(users.telegramChatId, chatId));
  await db.update(users).set({ telegramChatId: chatId, telegramCode: null, telegramCodeAt: null }).where(eq(users.id, user.id));
  return "Gata, contul tău Tagwatch e legat. Alertele pentru care alegi Telegram vin aici. Scrie /stop ca să le oprești.";
}

export async function unlinkTelegramChat(db: Db, chatId: string): Promise<string> {
  const gone = await db.update(users).set({ telegramChatId: null }).where(eq(users.telegramChatId, chatId)).returning({ id: users.id });
  return gone.length
    ? "Am dezlegat contul. Alertele pe Telegram vor veni de acum pe email."
    : "Conversația asta nu e legată de niciun cont Tagwatch.";
}

/** Câte alerte așteaptă să plece (pentru jurnal și teste). */
export async function pendingAlerts(db: Db): Promise<number> {
  const [r] = await db.select({ n: sql<number>`count(*)::int` }).from(alertEvents).where(isNull(alertEvents.sentAt));
  return r?.n ?? 0;
}
