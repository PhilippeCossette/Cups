/**
 * How the customer app shows a member. Pure: safe on client and server.
 */

/** The letter in the member's round avatar: their first name's, else the phone's last digit. */
export function memberInitial(name: string | null, phone: string): string {
  const first = name?.trim()[0]
  return first ? first.toLocaleUpperCase('fr-CA') : phone.slice(-1)
}

/**
 * A fixed time zone so the server and the phone print the same month (cafés are in
 * Québec for now). Same choice as the dashboard's trial date.
 */
const monthYear = new Intl.DateTimeFormat('fr-CA', {
  month: 'long',
  year: 'numeric',
  timeZone: 'America/Toronto',
})

/** "Membre depuis décembre 2026", or null when the date is unknown. */
export function memberSinceLabel(isoDate: string | null): string | null {
  if (!isoDate) return null
  const date = new Date(isoDate)
  if (Number.isNaN(date.getTime())) return null
  return `Membre depuis ${monthYear.format(date)}`
}
