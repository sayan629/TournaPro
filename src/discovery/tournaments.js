import cricket from './images/image_2.webp'
import football from './images/image_3.webp'
import esports from './images/image_4.webp'

export const sports = [
  ['Cricket', '#38bdf8'], ['Football', '#34d399'], ['Badminton', '#f472b6'],
  ['Basketball', '#fb923c'], ['Volleyball', '#facc15'], ['Esports', '#a78bfa'], ['Chess', '#cbd5e1'],
]

export const tournaments = [
  {
    slug: 'metro-premier-t20-cup', name: 'Metro Premier T20 Cup', sport: 'Cricket',
    status: 'Registration open', location: 'Mumbai', venue: 'Metro Cricket Ground', start: '2027-01-14', end: '2027-02-02',
    updated: '2026-12-16', format: 'Group stage and knockout', organizer: 'Metro Cricket Association', image: cricket,
    description: 'A T20 competition with group fixtures followed by knockout rounds.',
    rules: 'Squads can list up to 15 players. Rosters lock 48 hours before the opening fixture.',
    announcement: 'Opening fixtures will be played at Metro Cricket Ground.',
    participants: ['Northern Knights', 'Coastal Titans', 'Deccan Royals', 'Western Strikers'],
    fixtures: [['Northern Knights vs Coastal Titans', '2027-01-14'], ['Deccan Royals vs Western Strikers', '2027-01-15']],
    capacity: 16, closes: '2027-01-08',
  },
  {
    slug: 'city-super-league-2026', name: 'City Super League 2026', sport: 'Football',
    status: 'Ongoing', location: 'Pune', venue: 'City Sports Park', start: '2026-12-01', end: '2026-12-28',
    updated: '2026-12-17', format: 'Round robin', organizer: 'City Football League', image: football,
    description: 'Local football clubs meet in a single round-robin league.',
    participants: ['Eastside FC', 'River City FC', 'Park United'],
    standings: [['Eastside FC', 2, 1, 7], ['River City FC', 1, 1, 4], ['Park United', 0, 0, 0]],
    results: [['Eastside FC vs River City FC', '2–2'], ['Eastside FC vs Park United', '3–0'], ['River City FC vs Park United', '1–0'], ['Eastside FC vs Park United', '2–1']],
  },
  {
    slug: 'valorant-spike-series', name: 'Valorant Spike Series', sport: 'Esports',
    status: 'Upcoming', location: 'Online', venue: 'Online · Asia region', start: '2027-01-23',
    updated: '2026-12-12', format: 'Single elimination', organizer: 'Spike Series Community', image: esports,
    description: 'An online Valorant tournament with best-of-three series.',
  },
  {
    slug: 'national-badminton-open', name: 'National Badminton Open', sport: 'Badminton',
    status: 'Registration open', location: 'Bengaluru', venue: 'National Shuttle Centre', start: '2027-02-07',
    updated: '2026-12-15', format: 'Single elimination', organizer: 'National Shuttle Club',
    description: 'An open singles event with best-of-three matches.',
  },
  {
    slug: 'hoops-invitational-2026', name: 'Hoops Invitational 2026', sport: 'Basketball',
    status: 'Completed', location: 'Delhi', venue: 'Central Indoor Arena', start: '2026-11-19', end: '2026-11-22',
    updated: '2026-12-01', format: 'Single elimination', organizer: 'Hoops Collective',
    description: 'An invitational basketball bracket for city clubs.',
  },
  {
    slug: 'winter-volleyball-open', name: 'Winter Volleyball Open', sport: 'Volleyball',
    status: 'Upcoming', location: 'Mumbai', venue: 'Seaside Indoor Courts', start: '2027-02-18',
    updated: '2026-12-11', format: 'Group stage and knockout', organizer: 'Seaside Volleyball Club',
    description: 'A winter indoor volleyball event with best-of-five knockout matches.',
  },
  {
    slug: 'shuttle-doubles-cup', name: 'Shuttle Doubles Cup', sport: 'Badminton',
    status: 'Registration open', location: 'Delhi', venue: 'Northside Courts', start: '2027-03-06',
    updated: '2026-12-10', format: 'Single elimination', organizer: 'Northside Shuttle Club',
    description: 'A doubles knockout tournament for community pairs.',
  },
]

const dateFormat = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'UTC' })

export function displayDate(isoDate) {
  return dateFormat.format(new Date(isoDate))
}
