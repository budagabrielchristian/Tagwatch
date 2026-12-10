/** Trimiterea emailurilor. Până alegem un serviciu (Resend, Brevo), mesajele apar în consola serverului. */
export interface Mailer {
  send(to: string, subject: string, text: string): Promise<void>;
}

export const consoleMailer: Mailer = {
  async send(to, subject, text) {
    console.log(`\n[email] către ${to}: ${subject}\n${text}\n`);
  },
};
