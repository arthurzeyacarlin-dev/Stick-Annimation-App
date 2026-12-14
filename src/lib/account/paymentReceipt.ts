import "server-only";

import { creditsText, dollarsText } from "./credits";
import { ACCOUNT_PLANS, type AccountPlanId } from "./plans";
import { sendAccountMail, type AccountMail } from "./accountMail";

// (Dec 12, Arthur: "nobody gets a receipt... if it's just an email, fix that") ONE RECEIPT PER PAYMENT, sent by the app itself with the
// email sender it already has. It reads the payment the app just saved (aiCredits.recordPayment says "new" only once, so a payment can
// never send two). It changes no money, no credits and no plan; a receipt that can't be sent never stops a payment from counting.

export type ReceiptPayment = { stripeId: string; ownerId: string; kind: "plan" | "pack"; amountCents: number; credits: number; plan: AccountPlanId | null; periodFrom: number | null; periodUntil: number | null; paidAt: number };
/** Only a payment made just now gets one: an old payment that is read again (a restored database, a first look) never sends mail. */
export const RECEIPT_DAYS = 3;
const day = (ms: number) => new Date(ms).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
/** a short number of its own for the person to quote; the payment's id stays findable from it */
export const receiptNumber = (payment: ReceiptPayment) => `DA-${payment.stripeId.replace(/[^a-z0-9]/gi, "").slice(-10).toUpperCase()}`;
export const wantsReceipt = (payment: ReceiptPayment, now = Date.now()) => payment.amountCents > 0 && now - payment.paidAt < RECEIPT_DAYS * 24 * 60 * 60 * 1000;

export function receiptMail(payment: ReceiptPayment, to: string, name?: string | null): AccountMail {
  const plan = payment.kind === "plan" && payment.plan ? ACCOUNT_PLANS[payment.plan].label : null;
  const what = plan ? `Diamond Animator ${plan} plan` : `${creditsText(payment.credits)}, extra credit pack`;
  const period = plan && payment.periodFrom && payment.periodUntil ? `\nFor: ${day(payment.periodFrom)} to ${day(payment.periodUntil)}` : "";
  return { to, subject: `Your Diamond Animator receipt: ${dollarsText(payment.amountCents)}`,
    text: `Hi ${name?.trim() || "there"},\n\nThank you! Your payment went through.\n\nReceipt: ${receiptNumber(payment)}\nDate: ${day(payment.paidAt)}\nWhat you bought: ${what}${period}\nPaid: ${dollarsText(payment.amountCents)} (US dollars)\n\n${plan ? "Your plan renews by itself until you cancel. You can change or cancel it any time on the Credits page in the app.\n\n" : ""}Questions about this payment? Write to support@diamondanimator.com and mention the receipt number.\n\nDiamond Animator` };
}

/** Sends the receipt of a payment that was just saved for the first time. Never throws. */
export async function sendReceipt(payment: ReceiptPayment, person?: { email: string; name?: string | null }): Promise<boolean> {
  try {
    if (!wantsReceipt(payment)) return false;
    const find = async () => (await import("./auth")).accountDatabase.prepare("SELECT email, name FROM user WHERE id = ?").get(payment.ownerId) as { email: string; name: string | null } | undefined;   // (as emailConfirm.ts finds a person)
    const who = person ?? (await find());
    if (!who?.email) return false;
    await sendAccountMail(receiptMail(payment, who.email, who.name));
    return true;
  } catch { console.error("[receipt] not sent"); return false; }
}
