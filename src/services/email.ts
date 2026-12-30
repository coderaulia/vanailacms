import { env } from '@/services/env';

type EmailMessage = { to: string; subject: string; text: string };

export function isEmailConfigured() {
  return Boolean(env.resendApiKey && env.emailFrom);
}

/** Sends one plain text email through Resend. Never throws. */
export async function sendEmail({ to, subject, text }: EmailMessage): Promise<boolean> {
  if (!isEmailConfigured()) return false;

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.resendApiKey}`,
        'Content-Type': 'application/json',
        'Accept-Encoding': 'gzip, deflate'
      },
      body: JSON.stringify({ from: env.emailFrom, to: [to], subject, text }),
      signal: AbortSignal.timeout(8_000)
    });

    if (!response.ok) {
      console.error(`[email] sending failed with status ${response.status}`);
    }
    return response.ok;
  } catch (error) {
    console.error('[email] sending failed:', error instanceof Error ? error.message : 'unknown error');
    return false;
  }
}
