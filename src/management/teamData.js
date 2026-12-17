export const demoTeams = [
  {
    id: 'northern-knights', name: 'Northern Knights', sport: 'Cricket', location: 'Mumbai',
    owner: 'manager@example.com', manager: 'Rohan Sharma', description: 'A Mumbai club competing in local T20 tournaments.',
    roster: [
      { name: 'Rohan Sharma', email: 'manager@example.com', position: 'Opening batter' },
      { name: 'Asha Mehta', email: 'asha@example.com', position: 'All-rounder' },
      { name: 'Karan Rao', email: 'karan@example.com', position: 'Wicketkeeper' },
    ],
    membership: [
      { email: 'player@example.com', name: 'Demo Player', type: 'Invitation', status: 'Pending' },
      { email: 'ishan@example.com', name: 'Ishan Shah', type: 'Request', status: 'Pending' },
    ],
  },
  {
    id: 'harbour-xi', name: 'Harbour XI', sport: 'Cricket', location: 'Mumbai',
    owner: 'manager@example.com', manager: 'Rohan Sharma', description: 'A harbour district club preparing for its first Metro Cup.',
    roster: [
      'Amar Joshi', 'Kunal Sethi', 'Nikhil Das', 'Mehul Jain', 'Vikram Rao', 'Sameer Menon',
      'Ravi Desai', 'Arun Pillai', 'Imran Khan', 'Aditya Bose', 'Gautam Shah',
    ].map((name, index) => ({ name, email: 'harbour-player-' + (index + 1) + '@example.com',
      position: index === 0 ? 'Captain' : (index < 6 ? 'Batter' : 'Bowler') })),
    membership: [],
  },
  {
    id: 'apex-strikers', name: 'Apex Strikers FC', sport: 'Football', location: 'Pune',
    owner: 'manager@example.com', manager: 'Rohan Sharma', description: 'A community football club from Pune.',
    roster: [{ name: 'Neha Rao', email: 'neha@example.com', position: 'Captain' }],
    membership: [],
  },
  {
    id: 'vanguard-five', name: 'Vanguard Five', sport: 'Esports', location: 'Online',
    owner: 'captain@example.com', manager: 'Aarav Sen', description: 'An Asia-region competitive Valorant squad.',
    roster: [{ name: 'Demo Player', email: 'player@example.com', position: 'Controller' }],
    membership: [],
  },
]

export function emailKey(email) {
  return email.trim().toLowerCase()
}

export function managesTeam(user, team) {
  return user.role === 'manager' && team.owner === emailKey(user.email)
}

export function rosterHas(team, email) {
  return team.roster.some(member => member.email === email)
}
