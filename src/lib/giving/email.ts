// Emails to the giver once the bank has answered, through Brevo's transactional email API
// (https://developers.brevo.com/reference/sendtransacemail): a receipt when the payment is accepted,
// and a note when it is rejected (DECLINE) or unsuccessful (ERROR), worded as the bank recommends.
import { BREVO_API_KEY, GIVING_EMAIL_FROM, GIVING_EMAIL_FROM_NAME, GIVING_EMAIL_OFFICE, GIVING_SITE_URL } from "astro:env/server";
import type { Giving } from "./db";
import { FAITHLINE_PHONE, MAIN_SITE_URL, SUPPORT_EMAIL, givingDate, money } from "./settings";

export type EmailResult = { sent: true; messageId?: string } | { sent: false; reason: string };

const escape = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** The statuses that get an email. */
export const EMAILED_STATUSES = ["ACCEPT", "DECLINE", "ERROR"];

/** The wording for each status. */
function wording(giving: Giving) {
  const ref = `(Reference Number: ${giving.order_number})`;
  switch (giving.payment_status) {
    case "ACCEPT":
      return {
        subject: `Thank you for your giving (${giving.order_number})`,
        heading: `Thank you, ${giving.first_name}`,
        lines: [`Transaction successful. ${ref}`, "Your giving has been received. Please keep this email as your receipt."],
        tag: "giving-receipt",
        tryAgain: false,
      };
    case "ERROR":
      return {
        subject: `Your giving did not go through (${giving.order_number})`,
        heading: "Your payment did not go through",
        lines: [`Transaction unsuccessful, please try again. ${ref}`, "No money has been taken."],
        tag: "giving-unsuccessful",
        tryAgain: true,
      };
    default:
      return {
        subject: `Your giving did not go through (${giving.order_number})`,
        heading: "Your payment did not go through",
        lines: [`Transaction rejected, please contact your bank. ${ref}`, "No money has been taken."],
        tag: "giving-rejected",
        tryAgain: true,
      };
  }
}

/**
 * Email the giver the bank's answer (ACCEPT, DECLINE or ERROR). Never throws: a failed email must
 * not spoil the page the giver sees.
 */
export async function sendGivingEmail(giving: Giving): Promise<EmailResult> {
  if (!BREVO_API_KEY) return { sent: false, reason: "BREVO_API_KEY is not set" };
  if (!EMAILED_STATUSES.includes(giving.payment_status)) return { sent: false, reason: `no email for ${giving.payment_status}` };

  const accepted = giving.payment_status === "ACCEPT";
  const words = wording(giving);
  const giveUrl = GIVING_SITE_URL ? `${new URL(GIVING_SITE_URL).origin}/give` : null;

  const name = [giving.title, giving.first_name, giving.last_name].filter(Boolean).join(" ");
  const amount = money(giving.currency, giving.paid_amount ?? giving.amount);
  const date = givingDate(giving.answered_at ?? Date.now());
  const rows: [string, string][] = [
    ["Reference", giving.order_number],
    ["Name", name],
    ["Towards", giving.purpose],
    ...(accepted && giving.card_type ? [["Card", `${giving.card_type} ${giving.card_no ?? ""}`.trim()] as [string, string]] : []),
    ...(accepted && giving.bank_transaction_id ? [["Bank transaction", giving.bank_transaction_id] as [string, string]] : []),
    ...(!accepted && giving.payment_message ? [["Bank's reply", giving.payment_message] as [string, string]] : []),
    ["Date", date],
    [accepted ? "Amount" : "Amount (not charged)", amount],
  ];

  const htmlContent = `<!DOCTYPE html>
<html><body style="margin:0;padding:24px;background:#f6f2ea;font-family:Arial,Helvetica,sans-serif;color:#1d2433">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:8px;padding:32px">
    <p style="margin:0 0 4px;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#8a6d3b">Miracle Dome City</p>
    <h1 style="margin:0 0 16px;font-size:22px">${escape(words.heading)}</h1>
    ${words.lines.map((line) => `<p style="margin:0 0 12px;line-height:1.5">${escape(line)}</p>`).join("\n    ")}
    <div style="height:12px"></div>
    <table style="width:100%;border-collapse:collapse;font-size:14px">
      ${rows
        .map(
          ([label, value], i) =>
            `<tr><td style="padding:8px 0;border-top:1px solid #eee;color:#666">${escape(label)}</td>` +
            `<td style="padding:8px 0;border-top:1px solid #eee;text-align:right;${i === rows.length - 1 ? "font-weight:bold;font-size:16px" : ""}">${escape(value)}</td></tr>`,
        )
        .join("\n      ")}
    </table>
    ${
      words.tryAgain && giveUrl
        ? `<p style="margin:24px 0 0"><a href="${giveUrl}" style="display:inline-block;background:#1d2433;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:6px">Try again</a></p>`
        : ""
    }
    <div style="margin:28px 0 0;padding:16px 20px;background:#f6f2ea;border-radius:6px;font-size:14px;line-height:1.7">
      <strong>Need help?</strong> If something went wrong or you need more details, please contact us with your
      reference ${escape(giving.order_number)}.<br />
      Email: <a href="mailto:${SUPPORT_EMAIL}" style="color:#1d2433">${SUPPORT_EMAIL}</a><br />
      Faithline Hotline (SL): <a href="tel:${FAITHLINE_PHONE.replace(/[^\d+]/g, "")}" style="color:#1d2433">${FAITHLINE_PHONE}</a><br />
      More: <a href="${MAIN_SITE_URL}" style="color:#1d2433">${MAIN_SITE_URL}</a>
    </div>
    <p style="margin:16px 0 0;font-size:12px;line-height:1.5;color:#888">Payment processed by Commercial Bank of Ceylon PLC.</p>
  </div>
</body></html>`;

  const textContent = [
    words.heading,
    "",
    ...words.lines,
    "",
    ...rows.map(([label, value]) => `${label}: ${value}`),
    ...(words.tryAgain && giveUrl ? ["", `Try again: ${giveUrl}`] : []),
    "",
    `Need help? If something went wrong or you need more details, please contact us with your reference ${giving.order_number}.`,
    `Email: ${SUPPORT_EMAIL}`,
    `Faithline Hotline (SL): ${FAITHLINE_PHONE}`,
    `More: ${MAIN_SITE_URL}`,
    "",
    "Payment processed by Commercial Bank of Ceylon PLC.",
  ].join("\n");

  try {
    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": BREVO_API_KEY, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        sender: { email: GIVING_EMAIL_FROM, name: GIVING_EMAIL_FROM_NAME },
        to: [{ email: giving.email, name }],
        // The office copy is for receipts only.
        ...(accepted && GIVING_EMAIL_OFFICE ? { bcc: [{ email: GIVING_EMAIL_OFFICE }] } : {}),
        replyTo: { email: SUPPORT_EMAIL },
        subject: words.subject,
        htmlContent,
        textContent,
        tags: [words.tag],
      }),
      signal: AbortSignal.timeout(10_000),
    });
    const body = await response.text();
    if (!response.ok) return { sent: false, reason: `Brevo ${response.status}: ${body.slice(0, 300)}` };
    return { sent: true, messageId: (JSON.parse(body || "{}") as { messageId?: string }).messageId };
  } catch (error) {
    return { sent: false, reason: String(error) };
  }
}
