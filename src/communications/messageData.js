export const demoAnnouncements = [
  { id: 'metro-roster-lock', slug: 'metro-premier-t20-cup', title: 'Rosters lock before opening day', body: 'Squad rosters lock 48 hours before the opening fixture. Team managers should check their final player list before the deadline.', date: '2026-12-16', author: 'Metro Cricket Association' },
  { id: 'city-gate', slug: 'city-super-league-2026', title: 'Matchday 9 venue access', body: 'Spectator gates open one hour before kickoff. Please use the east entrance at City Sports Park.', date: '2026-12-17', author: 'City Football League' },
]

export const demoNotices = [
  { id: 'seed-invite', to: 'player@example.com', title: 'Northern Knights invited you', category: 'Teams', body: 'Open My Teams to review your invitation.', href: '/teams', date: '2026-12-17', readBy: [] },
  { id: 'seed-review', to: 'organizer@example.com', title: 'Registration awaiting review', category: 'Registration', body: 'Harbour Chargers submitted a Metro Premier T20 Cup entry.', href: '/organizer/tournaments/metro-premier-t20-cup/registrations', date: '2026-12-17', readBy: [] },
  { id: 'seed-news', title: 'Metro Cup roster deadline', category: 'Announcement', body: 'Read the organizer’s roster update.', href: '/announcements/metro-roster-lock', date: '2026-12-16', readBy: [] },
]

export function makeNotice(fields) {
  return { id: crypto.randomUUID(), date: new Date().toISOString().slice(0, 10), readBy: [], ...fields }
}

export function noticesFor(notices, email) {
  return notices.filter(item => !item.to || item.to === email)
}
