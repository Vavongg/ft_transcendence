import * as nodemailer from 'nodemailer';

import { Injectable } from '@nestjs/common';

@Injectable()
export class AuthMailService {
  private readonly transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true', // true for 465, false for other ports
    auth: process.env.SMTP_USER
      ? {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS,
        }
      : undefined,
  });

  async sendMail(to: string, code: string): Promise<void> {
    await this.transporter.sendMail({
      from: process.env.MAIL_FROM || 'noreply@localhost',
      to,
      subject: 'Code 2FA - Connexion Google',
      text: `Your validation code is : ${code} (valable for 5 minutes).`,
    });
  }
}
