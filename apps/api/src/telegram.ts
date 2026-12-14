/**
 * Botul de Telegram al alertelor. Citește mesajele prin `getUpdates` (fără webhook, deci merge și local) și
 * trimite alertele cu `sendMessage`. Utilizatorul îl leagă trimițând `/start <cod>`, codul din pagina Alerte.
 */
export interface TelegramHandlers {
  /** `/start <cod>`: întoarce răspunsul botului. */
  onStart(chatId: string, code: string): Promise<string>;
  /** `/stop`: dezleagă contul legat de conversația asta. */
  onStop(chatId: string): Promise<string>;
}

/** Telegram a refuzat mesajul pentru că utilizatorul a blocat botul sau a șters conversația. */
export class TelegramGoneError extends Error {}

export interface TelegramOptions {
  fetch?: typeof fetch;
  log?: (msg: string) => void;
}

interface Update {
  update_id: number;
  message?: { chat: { id: number; type: string }; text?: string };
}

export class TelegramBot {
  /** Numele botului (fără @), aflat la pornire; null până atunci. */
  username: string | null = null;
  private readonly fetch: typeof fetch;
  private readonly log: (msg: string) => void;
  private offset = 0;
  private stopped = true;
  private abort: AbortController | null = null;

  constructor(
    private readonly token: string,
    opts: TelegramOptions = {},
  ) {
    this.fetch = opts.fetch ?? fetch;
    this.log = opts.log ?? (() => {});
  }

  private async call<T>(method: string, body: object, signal?: AbortSignal): Promise<T> {
    const res = await this.fetch(`https://api.telegram.org/bot${this.token}/${method}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: signal ?? AbortSignal.timeout(15_000),
    });
    const data = (await res.json().catch(() => null)) as { ok: boolean; result?: T; description?: string; error_code?: number } | null;
    if (!data?.ok) {
      const why = data?.description ?? `HTTP ${res.status}`;
      if (data?.error_code === 403 || /chat not found/i.test(why)) throw new TelegramGoneError(why);
      throw new Error(`Telegram ${method}: ${why}`);
    }
    return data.result as T;
  }

  async send(chatId: string, text: string): Promise<void> {
    await this.call("sendMessage", { chat_id: chatId, text, link_preview_options: { is_disabled: true } });
  }

  /** Află numele botului și pornește citirea mesajelor. */
  async start(handlers: TelegramHandlers): Promise<void> {
    const me = await this.call<{ username: string }>("getMe", {});
    this.username = me.username;
    this.stopped = false;
    void this.poll(handlers);
  }

  stop() {
    this.stopped = true;
    this.abort?.abort();
  }

  private async poll(handlers: TelegramHandlers) {
    let failures = 0;
    while (!this.stopped) {
      try {
        this.abort = new AbortController();
        const timer = setTimeout(() => this.abort?.abort(), 40_000);
        const updates = await this.call<Update[]>(
          "getUpdates",
          { offset: this.offset, timeout: 30, allowed_updates: ["message"] },
          this.abort.signal,
        ).finally(() => clearTimeout(timer));
        failures = 0;
        for (const u of updates) {
          this.offset = u.update_id + 1;
          await this.handle(u, handlers).catch((e) => this.log(`mesaj netratat: ${e instanceof Error ? e.message : e}`));
        }
      } catch (e) {
        if (this.stopped) return;
        failures++;
        this.log(`citirea mesajelor a eșuat: ${e instanceof Error ? e.message : e}`);
        // Pauza crește până la un minut, ca o pană la Telegram să nu ne țină în buclă.
        await new Promise((r) => setTimeout(r, Math.min(60_000, 2_000 * 2 ** failures)));
      }
    }
  }

  private async handle(u: Update, handlers: TelegramHandlers) {
    const msg = u.message;
    if (!msg?.text || msg.chat.type !== "private") return;
    const chatId = String(msg.chat.id);
    const [command, arg] = msg.text.trim().split(/\s+/, 2);
    let reply: string;
    if (command === "/start" && arg) reply = await handlers.onStart(chatId, arg);
    else if (command === "/stop") reply = await handlers.onStop(chatId);
    else reply = "Bună! Sunt botul Tagwatch. Ca să primești aici alertele de preț, deschide pagina Alerte pe Tagwatch și apasă „Leagă Telegram”.";
    await this.send(chatId, reply);
  }
}
