import type { EmailMessage } from '@/lib/email';
import { dirOf, type Locale } from '@/i18n/locale';
import { getT } from '@/i18n/server';

// The emails' text and HTML. Mail clients ignore <style> and modern CSS, hence tables and inline styles.
// The recipient's name is left out on purpose: anyone can sign up with someone else's address and put a link
// in the name, and it would then reach them in a mail from us.
// Language: the account's (User.locale), else the request's — the caller picks; Hebrew is laid out right to
// left (dir on <html> and on the card, text aligned right, the address kept left to right).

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

function layout({ title, intro, button, outro }: Layout, locale: Locale): Pick<EmailContent, 'html' | 'text'> {
  const e = getT(locale).email;
  const rtl = dirOf(locale) === 'rtl';
  const url = escapeHtml(button.url);
  // Inter has no Hebrew letters: Hebrew mail starts from Arial (it has them on every system)
  const font = rtl ? "font-family:Arial,'Segoe UI',Helvetica,sans-serif" : "font-family:Inter,'Segoe UI',Helvetica,Arial,sans-serif";
  // Everything below is the English mail unchanged when `rtl` is false (these add nothing then)
  const align = rtl ? 'direction:rtl;text-align:right;' : '';
  const dirAttr = rtl ? ' dir="rtl"' : '';
  const ltr = rtl ? ' dir="ltr"' : '';
  const paragraph = (text: string) =>
    `<p style="${align}margin:0 0 16px;${font};font-size:15px;line-height:1.6;color:#3a4356">${escapeHtml(text)}</p>`;
  const small = (text: string) =>
    `<p style="${align}margin:0 0 10px;${font};font-size:13px;line-height:1.6;color:#667085">${escapeHtml(text)}</p>`;

  const html = `<!doctype html>
<html lang="${locale}"${dirAttr}>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title></head>
<body style="margin:0;padding:0;background:#f3f4f8">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f8">
<tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px">
<tr><td align="center" style="padding:0 0 20px;${font};font-size:18px;font-weight:800;color:#1b2233">${escapeHtml(e.brand)}</td></tr>
<tr><td${dirAttr} style="${align}padding:32px 28px;background:#ffffff;border:1px solid #e4e7ee;border-radius:16px">
<h1 style="${align}margin:0 0 14px;${font};font-size:22px;line-height:1.3;color:#1b2233">${escapeHtml(title)}</h1>
${intro.map(paragraph).join('\n')}
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 24px"><tr>
<td style="border-radius:12px;background:#7a35ea"><a href="${url}" style="display:inline-block;padding:13px 24px;${font};font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:12px">${escapeHtml(button.label)}</a></td>
</tr></table>
${outro.map(small).join('\n')}
<p style="${align}margin:16px 0 0;padding:16px 0 0;border-top:1px solid #e4e7ee;${font};font-size:12px;line-height:1.6;color:#667085">${escapeHtml(e.copyAddress)}<br><a href="${url}"${ltr} style="color:#435aeb;word-break:break-all">${url}</a></p>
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
export function passwordResetEmail(
  { url, minutes }: { url: string; minutes: number },
  locale: Locale = 'en'
): EmailContent {
  const e = getT(locale).email.reset;
  return {
    subject: e.subject,
    ...layout(
      {
        title: e.title,
        intro: [e.intro],
        button: { label: e.button, url },
        outro: [e.linkWorksOnce(minutes), e.notYou],
      },
      locale
    ),
  };
}

/** "Forgot password" for an account made by "Continue with Google": it has no password to reset */
export function googleAccountEmail({ url }: { url: string }, locale: Locale = 'en'): EmailContent {
  const e = getT(locale).email.google;
  return {
    subject: e.subject,
    ...layout(
      {
        title: e.title,
        intro: [e.noPassword, e.useGoogle],
        button: { label: e.button, url },
        outro: [e.notYou],
      },
      locale
    ),
  };
}
