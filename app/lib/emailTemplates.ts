import type { EmailMessage } from '@/lib/email';

// The emails' text and HTML. Mail clients ignore <style> and modern CSS, hence tables and inline styles.
// The recipient's name is left out on purpose: anyone can sign up with someone else's address and put a link
// in the name, and it would then reach them in a mail from us.

type EmailContent = Omit<EmailMessage, 'to'>;

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);

interface Layout {
  title: string;
  /** Paragraphs above the button */
  intro: string[];
  button: { label: string; url: string };
  /** Small print under the button */
  outro: string[];
}

function layout({ title, intro, button, outro }: Layout): Pick<EmailContent, 'html' | 'text'> {
  const url = escapeHtml(button.url);
  const font = "font-family:Inter,'Segoe UI',Helvetica,Arial,sans-serif";
  const paragraph = (text: string) =>
    `<p style="margin:0 0 16px;${font};font-size:15px;line-height:1.6;color:#3a4356">${escapeHtml(text)}</p>`;
  const small = (text: string) =>
    `<p style="margin:0 0 10px;${font};font-size:13px;line-height:1.6;color:#667085">${escapeHtml(text)}</p>`;

  const html = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title></head>
<body style="margin:0;padding:0;background:#f3f4f8">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f8">
<tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px">
<tr><td align="center" style="padding:0 0 20px;${font};font-size:18px;font-weight:800;color:#1b2233">Task Manager</td></tr>
<tr><td style="padding:32px 28px;background:#ffffff;border:1px solid #e4e7ee;border-radius:16px">
<h1 style="margin:0 0 14px;${font};font-size:22px;line-height:1.3;color:#1b2233">${escapeHtml(title)}</h1>
${intro.map(paragraph).join('\n')}
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 24px"><tr>
<td style="border-radius:12px;background:#7a35ea"><a href="${url}" style="display:inline-block;padding:13px 24px;${font};font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:12px">${escapeHtml(button.label)}</a></td>
</tr></table>
${outro.map(small).join('\n')}
<p style="margin:16px 0 0;padding:16px 0 0;border-top:1px solid #e4e7ee;${font};font-size:12px;line-height:1.6;color:#667085">If the button doesn’t work, copy this address into your browser:<br><a href="${url}" style="color:#435aeb;word-break:break-all">${url}</a></p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;

  const text = [title, ...intro, `${button.label}: ${button.url}`, ...outro].join('\n\n');
  return { html, text };
}

/** "Forgot password" for an account that signs in with a password */
export function passwordResetEmail({ url, minutes }: { url: string; minutes: number }): EmailContent {
  return {
    subject: 'Reset your Task Manager password',
    ...layout({
      title: 'Choose a new password',
      intro: ['Someone asked to reset the password of your Task Manager account. If that was you, choose a new one here:'],
      button: { label: 'Choose a new password', url },
      outro: [
        `The link works once, for ${minutes} minutes.`,
        'If it wasn’t you, ignore this email — your password stays as it is.',
      ],
    }),
  };
}

/** "Forgot password" for an account made by "Continue with Google": it has no password to reset */
export function googleAccountEmail({ url }: { url: string }): EmailContent {
  return {
    subject: 'You sign in to Task Manager with Google',
    ...layout({
      title: 'You sign in with Google',
      intro: [
        'Someone asked to reset the password of your Task Manager account. Your account doesn’t have one: it was created with Google.',
        'On the sign-in page, choose “Continue with Google”.',
      ],
      button: { label: 'Go to sign in', url },
      outro: ['If it wasn’t you, ignore this email — nothing has changed.'],
    }),
  };
}
