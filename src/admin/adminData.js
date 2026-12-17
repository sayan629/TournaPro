export const demoAccounts = [
  { email: 'admin@example.com', name: 'Platform Admin', role: 'admin', status: 'Active' },
  { email: 'organizer@example.com', name: 'Rohan Sharma', role: 'organizer', status: 'Active' },
  { email: 'manager@example.com', name: 'Asha Mehta', role: 'manager', status: 'Active' },
  { email: 'player@example.com', name: 'Demo Player', role: 'player', status: 'Active' },
  { email: 'spectra@example.com', name: 'Kiran Das', role: 'player', status: 'Suspended' },
]

export const demoModeration = {
  'winter-volleyball-open': 'Pending review',
  'hoops-invitational-2026': 'Reported',
}

export const demoReports = [
  { id: 'report-01', title: 'Published venue information is incomplete', target: 'Winter Volleyball Open', category: 'Tournament listing', body: 'The public listing does not explain where teams should check in.', status: 'Open', slug: 'winter-volleyball-open' },
  { id: 'report-02', title: 'Disputed match score', target: 'Hoops Invitational 2026', category: 'Score dispute', body: 'The submitted box score differs from a team’s score sheet. Review the original result before making a correction.', status: 'Open', slug: 'hoops-invitational-2026' },
]

export const demoAudit = [
  { id: 'audit-demo-1', actor: 'Platform Admin', action: 'Account suspended', target: 'spectra@example.com', reason: 'Seeded moderation example.', date: '2026-12-16' },
  { id: 'audit-demo-2', actor: 'Metro Cricket Association', action: 'Tournament published', target: 'Metro Premier T20 Cup', reason: '', date: '2026-12-16' },
]
