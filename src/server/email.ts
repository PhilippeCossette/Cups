/**
 * Sending emails (owner email verification, password reset) through Resend.
 *
 *   Production → RESEND_API_KEY and EMAIL_FROM are REQUIRED. Missing = fail loudly,
 *                never pretend an email was sent.
 *   Development without a key → nothing is sent: the email is printed in the terminal
 *                running `npm run dev` (like the SMS codes), so you can click the link.
 *   Tests → never sent, even if a key is set: kept in a dev outbox the tests can read.
 */
import { Resend } from 'resend'

const isProduction = process.env.NODE_ENV === 'production'
const isTest = Boolean(process.env.VITEST)

export type Email = {
  to: string
  subject: string
  /** Plain text version: shown by email apps that don't render HTML, and in dev logs. */
  text: string
  html: string
}

/** DEV/TEST ONLY: the last email sent to each address. Empty in production. */
const devOutbox = new Map<string, Email>()
export function lastDevEmail(to: string): Email | undefined {
  return isProduction ? undefined : devOutbox.get(to.toLowerCase())
}

let resend: Resend | null = null

export async function sendEmail(email: Email): Promise<void> {
  const key = process.env.RESEND_API_KEY
  const from = process.env.EMAIL_FROM

  if (isTest || (!isProduction && !key)) {
    devOutbox.set(email.to.toLowerCase(), email)
    if (!isTest) {
      // Printed on purpose in development so you can sign up without Resend.
      console.info(`\n📧 [DEV EMAIL] to ${email.to}: ${email.subject}\n${email.text}\n`)
    }
    return
  }

  if (!key || !from) {
    throw new Error('Email sending is not configured (RESEND_API_KEY / EMAIL_FROM).')
  }

  resend ??= new Resend(key)
  const { error } = await resend.emails.send({
    from,
    to: email.to,
    subject: email.subject,
    text: email.text,
    html: email.html,
  })
  if (error) throw new Error(`Resend refused the email: ${error.name}: ${error.message}`)
}

/* ───────────── Templates (French) ───────────── */

/** Anything a user typed (their name) must be escaped before going into HTML. */
function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function layout(title: string, paragraphs: string[], button: { label: string; url: string }) {
  const url = escapeHtml(button.url)
  return `<!doctype html>
<html lang="fr"><body style="margin:0;padding:24px;background:#f4f4f5;font-family:system-ui,-apple-system,sans-serif;color:#18181b">
  <table role="presentation" width="100%" style="max-width:480px;margin:0 auto;background:#ffffff;border-radius:12px;padding:32px">
    <tr><td>
      <h1 style="margin:0 0 16px;font-size:20px">${escapeHtml(title)}</h1>
      ${paragraphs.map((p) => `<p style="margin:0 0 16px;line-height:1.5">${p}</p>`).join('\n      ')}
      <p style="margin:24px 0"><a href="${url}" style="display:inline-block;background:#18181b;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600">${escapeHtml(button.label)}</a></p>
      <p style="margin:0;font-size:13px;color:#71717a;line-height:1.5">Le bouton ne fonctionne pas? Copie ce lien :<br><span style="word-break:break-all">${url}</span></p>
    </td></tr>
  </table>
</body></html>`
}

function greeting(name: string) {
  const first = name.trim().split(/\s+/)[0]
  return first ? `Bonjour ${first},` : 'Bonjour,'
}

export function verifyEmailMessage(to: string, name: string, url: string): Email {
  return {
    to,
    subject: 'Confirme ton courriel · Cups',
    text: `${greeting(name)}\n\nConfirme ton adresse pour créer ton café :\n${url}\n\nCe lien expire dans 1 heure. Si ce n’est pas toi, ignore ce courriel.`,
    html: layout(
      'Confirme ton courriel',
      [
        escapeHtml(greeting(name)),
        'Bienvenue sur Cups! Confirme ton adresse pour créer ton café.',
        'Ce lien expire dans 1 heure. Si ce n’est pas toi, ignore ce courriel.',
      ],
      { label: 'Confirmer mon courriel', url },
    ),
  }
}

export function resetPasswordMessage(to: string, name: string, url: string): Email {
  return {
    to,
    subject: 'Réinitialise ton mot de passe · Cups',
    text: `${greeting(name)}\n\nPour choisir un nouveau mot de passe :\n${url}\n\nCe lien expire dans 1 heure. Si tu n’as rien demandé, ignore ce courriel : ton mot de passe ne change pas.`,
    html: layout(
      'Nouveau mot de passe',
      [
        escapeHtml(greeting(name)),
        'Tu as demandé à changer ton mot de passe.',
        'Ce lien expire dans 1 heure. Si tu n’as rien demandé, ignore ce courriel : ton mot de passe ne change pas.',
      ],
      { label: 'Choisir un nouveau mot de passe', url },
    ),
  }
}
