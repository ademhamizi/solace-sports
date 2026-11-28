import nodemailer from "nodemailer";
import { env } from "@/server/env";

export type Mail = { to: string; subject: string; text: string };

const transport = env.SMTP_URL ? nodemailer.createTransport(env.SMTP_URL) : null;

export async function sendMail(mail: Mail) {
  if (!transport) {
    console.info(`\n── mail to ${mail.to} ──\n${mail.subject}\n\n${mail.text}\n`);
    return;
  }
  await transport.sendMail({ from: env.MAIL_FROM, ...mail });
}
