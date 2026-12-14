/** Trimiterea emailurilor: prin Resend când e configurat (`RESEND_API_KEY`, `MAIL_FROM`), altfel în consola serverului. */
export interface Mailer {
  send(to: string, subject: string, text: string): Promise<void>;
}

export const consoleMailer: Mailer = {
  async send(to, subject, text) {
    console.log(`\n[email] către ${to}: ${subject}\n${text}\n`);
  },
};

/** Resend (resend.com): un POST cu cheia în antet. O eroare aruncă, ca alerta să fie reîncercată. */
export function resendMailer(apiKey: string, from: string, fetchImpl: typeof fetch = fetch): Mailer {
  return {
    async send(to, subject, text) {
      const res = await fetchImpl("https://api.resend.com/emails", {
        method: "POST",
        headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
        body: JSON.stringify({ from, to, subject, text }),
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) throw new Error(`Resend a răspuns ${res.status}: ${(await res.text()).slice(0, 200)}`);
    },
  };
}

export function pickMailer(config: { resendApiKey?: string; mailFrom?: string }): Mailer {
  return config.resendApiKey && config.mailFrom ? resendMailer(config.resendApiKey, config.mailFrom) : consoleMailer;
}
