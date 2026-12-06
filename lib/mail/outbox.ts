import "server-only";
import { getDb } from "@/lib/db/client";
import { mailOutbox, smsOutbox } from "@/lib/db/schema";

/*
 * The shop sends nothing for real: e-mails and text messages land in the outbox
 * tables, which /lab → Шуудан shows (password resets, order confirmations).
 */

export type MailKind = "password_reset" | "welcome" | "order_placed" | "order_paid" | "payment_failed";

export async function queueMail(mail: {
  to: string;
  subject: string;
  body: string;
  kind: MailKind;
  link?: string;
  orderNumber?: string;
}): Promise<void> {
  await getDb()
    .insert(mailOutbox)
    .values({
      at: new Date(),
      to: mail.to,
      subject: mail.subject,
      bodyText: mail.body,
      kind: mail.kind,
      link: mail.link ?? null,
      orderNumber: mail.orderNumber ?? null,
    });
}

export async function queueSms(sms: { to: string; text: string; orderRef?: string; source: string }): Promise<void> {
  await getDb()
    .insert(smsOutbox)
    .values({ at: new Date(), to: sms.to, text: sms.text, orderRef: sms.orderRef ?? null, source: sms.source });
}
