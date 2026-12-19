// Sending email through Resend's REST API (one POST — no client library).
//
// Env (.env.local, server only):
//   RESEND_API_KEY   the key from resend.com/api-keys
//   EMAIL_FROM       optional, e.g. "Task Manager <hello@your-domain.com>" — the domain must be verified in
//                    Resend. Without it the mail comes from Resend's shared test address, and Resend then
//                    delivers ONLY to the address the Resend account was opened with (403 for anyone else).

const RESEND_URL = 'https://api.resend.com/emails';
const TEST_FROM = 'Task Manager <onboarding@resend.dev>';
const TIMEOUT_MS = 10_000;

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  /** The same message without HTML (some clients show it, and spam filters expect it) */
  text: string;
}

const apiKey = () => process.env.RESEND_API_KEY?.trim() || null;

export const isEmailConfigured = (): boolean => apiKey() !== null;

/**
 * Sends one email. Throws when it wasn't accepted, with Resend's reason (never the key) — for the server log,
 * not for the user.
 */
export async function sendEmail({ to, subject, html, text }: EmailMessage): Promise<void> {
  const key = apiKey();
  if (!key) throw new Error('RESEND_API_KEY is not set');

  const response = await fetch(RESEND_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: process.env.EMAIL_FROM?.trim() || TEST_FROM, to: [to], subject, html, text }),
    cache: 'no-store',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (response.ok) return;

  const body: { name?: unknown; message?: unknown } | null = await response.json().catch(() => null);
  const reason = [body?.name, body?.message].filter((part) => typeof part === 'string' && part).join(': ');
  throw new Error(`Resend answered ${response.status}${reason ? ` ${reason}` : ''}`);
}
