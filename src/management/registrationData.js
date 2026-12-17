import { demoToday } from './tournamentData'
import { emailKey } from './teamData'

export const demoRegistrations = [
  {
    id: 'harbour-chargers-demo', slug: 'metro-premier-t20-cup', title: 'Harbour Chargers',
    type: 'Team', teamId: 'harbour-chargers', owner: 'dev@example.com', status: 'Pending',
    roster: [{ name: 'Dev Patel', position: 'Captain' }, { name: 'Manish Rao', position: 'Bowler' }],
    note: 'Our squad can attend the opening weekend.',
  },
  {
    id: 'badminton-rhea-demo', slug: 'national-badminton-open', title: 'Rhea Shah',
    type: 'Individual', owner: 'rhea@example.com', status: 'Pending', roster: [{ name: 'Rhea Shah', position: 'Player' }],
    note: 'Available for both competition days.',
  },
]

export function approvedCount(event, registrations) {
  return (event.participants?.length || 0) + registrations.filter(item => item.slug === event.slug && item.status === 'Approved').length
}

export function registrationIssue(event) {
  if (!event || event.visibility !== 'Public') return 'This tournament is unavailable for public registration.'
  if (event.status !== 'Registration open') return 'This tournament is not accepting registrations.'
  if (demoToday < event.opens || demoToday > event.closes) return 'The registration window is closed.'
  return ''
}

export function duplicateEntry(registrations, entry) {
  return registrations.some(item => {
    if (item.slug !== entry.slug || ['Withdrawn', 'Rejected'].includes(item.status)) return false
    if (entry.type === 'Team') return item.teamId === entry.teamId
    const emails = [item.owner, item.partnerEmail].filter(Boolean)
    return emails.includes(entry.owner) || (entry.partnerEmail && emails.includes(entry.partnerEmail))
  })
}

export function entryDraft(event, user, team, fields) {
  const owner = emailKey(user.email)
  const name = String(fields.get('name') || '').trim()
  const partner = String(fields.get('partner') || '').trim()
  const partnerEmail = emailKey(String(fields.get('partnerEmail') || ''))
  const type = event.entryType
  return {
    slug: event.slug, owner, type, partnerEmail: type === 'Pair' ? partnerEmail : undefined,
    teamId: team?.id, title: team?.name || (type === 'Pair' ? name + ' & ' + partner : name),
    roster: team?.roster.map(({ name, position }) => ({ name, position })) ||
      (type === 'Pair' ? [{ name, position: 'Player' }, { name: partner, position: 'Partner' }] : [{ name, position: 'Player' }]),
    note: String(fields.get('note') || '').trim(),
  }
}
