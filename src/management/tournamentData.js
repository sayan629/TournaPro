import { tournaments } from '../discovery/tournaments'

export const demoToday = '2026-12-17'

export const sportSettings = {
  Cricket: {
    types: ['Team'],
    fields: [['overs', 'Overs per innings', 20, 1, 50], ['playingXI', 'Playing XI limit', 11, 2, 11]],
  },
  Football: {
    types: ['Team'],
    fields: [['duration', 'Match duration (minutes)', 90, 10, 150], ['extraTime', 'Extra time', 'Enabled', ['Enabled', 'Disabled']], ['penalties', 'Penalty shootout', 'Enabled', ['Enabled', 'Disabled']]],
  },
  Badminton: {
    types: ['Individual', 'Pair'],
    fields: [['games', 'Games per match', 'Best of 3', ['Best of 3']], ['points', 'Points per game', 21, 11, 30]],
  },
  Basketball: {
    types: ['Team'],
    fields: [['periods', 'Periods', '4', ['2', '4']], ['periodLength', 'Minutes per period', 10, 1, 20], ['overtime', 'Overtime minutes', 5, 1, 15]],
  },
  Volleyball: {
    types: ['Team'],
    fields: [['sets', 'Sets per match', 'Best of 5', ['Best of 3', 'Best of 5']], ['setPoints', 'Points per regular set', 25, 15, 35], ['decidingPoints', 'Points in deciding set', 15, 10, 25]],
  },
  Esports: {
    types: ['Team', 'Individual'],
    fields: [['title', 'Game title', 'Valorant'], ['platform', 'Platform', 'PC'], ['region', 'Server region', 'Asia'], ['series', 'Series length', 'Best of 3', ['Best of 1', 'Best of 3', 'Best of 5']]],
  },
  Chess: {
    types: ['Individual'],
    fields: [['minutes', 'Minutes per player', 30, 1, 180], ['rounds', 'Swiss rounds', 5, 1, 63]],
  },
}

export function configDefaults(sport) {
  return Object.fromEntries(sportSettings[sport].fields.map(([id, , value]) => [id, value]))
}

export const formats = ['Single elimination', 'Round robin', 'Group stage and knockout', 'Swiss']
export const formatsFor = sport => sport === 'Chess' ? [formats[0], formats[1], formats[3]] : formats.slice(0, 3)

export const draftDefaults = {
  name: '', sport: 'Cricket', description: '', visibility: 'Public', format: formats[0],
  entryType: 'Team', capacity: 16, minRoster: 11, maxRoster: 15,
  opens: demoToday, closes: '2027-01-08', start: '2027-01-14', end: '2027-02-02',
  location: '', venue: '', timezone: 'Asia/Kolkata', rules: '',
  config: configDefaults('Cricket'),
}

export const managedSeed = [tournaments[0], tournaments[3]].map((event, index) => ({
  ...draftDefaults, ...event, owner: 'organizer@example.com', end: event.end || event.start,
  entryType: index === 0 ? 'Team' : 'Individual',
  config: configDefaults(event.sport),
}))

const transitions = {
  Draft: [['Publish tournament', 'publish'], ['Cancel tournament', 'Cancelled']],
  Upcoming: [['Close registration', 'Registration closed'], ['Start tournament', 'Ongoing'], ['Suspend tournament', 'Suspended'], ['Cancel tournament', 'Cancelled']],
  'Registration open': [['Close registration', 'Registration closed'], ['Suspend tournament', 'Suspended'], ['Cancel tournament', 'Cancelled']],
  'Registration closed': [['Start tournament', 'Ongoing'], ['Suspend tournament', 'Suspended'], ['Cancel tournament', 'Cancelled']],
  Ongoing: [['Complete tournament', 'Completed'], ['Suspend tournament', 'Suspended'], ['Cancel tournament', 'Cancelled']],
  Suspended: [['Resume tournament', 'resume'], ['Cancel tournament', 'Cancelled']],
}

export function tournamentActions(status) {
  return transitions[status] || []
}

export function publishStatus(event) {
  if (event.closes < demoToday) return 'Registration closed'
  if (event.opens > demoToday) return 'Upcoming'
  return 'Registration open'
}

export function configurationIssue(event, step) {
  if (step === 0 && (!event.name.trim() || !event.description.trim())) return 'Enter a tournament name and description.'
  if (step === 1) {
    if (!formatsFor(event.sport).includes(event.format)) return 'Choose a format supported by this sport.'
    if (event.format === 'Swiss' && +event.config.rounds >= +event.capacity) return 'Swiss rounds must be fewer than the entry capacity.'
    if (sportSettings[event.sport].fields.some(([id]) => !String(event.config[id]).trim())) return 'Complete all sport settings.'
    if (event.sport === 'Volleyball' && +event.config.decidingPoints >= +event.config.setPoints) return 'Deciding sets must use fewer points than regular sets.'
  }
  if (step === 2) {
    if (event.format === 'Swiss' && +event.config.rounds >= +event.capacity) return 'Swiss rounds must be fewer than the entry capacity.'
    if (event.opens > event.closes) return 'Registration must open before or on its closing date.'
    if (event.entryType === 'Team' && +event.minRoster > +event.maxRoster) return 'Minimum roster size cannot exceed the maximum.'
    if (event.sport === 'Cricket' && +event.config.playingXI > +event.maxRoster) return 'The Playing XI limit cannot exceed the maximum roster size.'
  }
  if (step === 3) {
    if (!event.location.trim() || !event.venue.trim()) return 'Enter the location and venue or online platform.'
    if (event.closes > event.start || event.start > event.end) return 'Registration must close by the start date, and the end date must follow the start date.'
  }
  return ''
}
