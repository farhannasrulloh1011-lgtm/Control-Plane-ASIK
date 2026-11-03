import { Injectable, Logger } from "@nestjs/common";
import nodemailer, { type Transporter } from "nodemailer";
import { env } from "../config/env";

export interface MailInput {
  to?: string | null;
  subject: string;
  text: string;
}

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transport: Transporter | null;

  constructor() {
    this.transport = env.SMTP_HOST
      ? nodemailer.createTransport({
          host: env.SMTP_HOST,
          port: env.SMTP_PORT,
          secure: env.SMTP_SECURE,
          ...(env.SMTP_USER ? { auth: { user: env.SMTP_USER, pass: env.SMTP_PASS } } : {}),
        })
      : null;
  }

  /** Kirim email bila SMTP dikonfigurasi; jika tidak, cukup catat ke log. */
  async send(input: MailInput): Promise<boolean> {
    if (!input.to) {
      this.logger.log(`Email dilewati (tanpa alamat): ${input.subject}`);
      return false;
    }
    if (!this.transport) {
      this.logger.log(`SMTP belum dikonfigurasi; email ke ${input.to} tidak dikirim: ${input.subject}`);
      return false;
    }
    try {
      await this.transport.sendMail({ from: env.SMTP_FROM, to: input.to, subject: input.subject, text: input.text });
      return true;
    } catch (error) {
      this.logger.warn(`Gagal kirim email ke ${input.to}: ${(error as Error).message}`);
      return false;
    }
  }
}
