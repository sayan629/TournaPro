import { choice, invalid, number, object, sports, text } from './validation.js'

export const formats = ['single_elimination', 'round_robin', 'groups_then_knockout', 'swiss']
export const statuses = ['draft', 'upcoming', 'registration_open', 'registration_closed', 'ongoing', 'completed', 'suspended', 'cancelled', 'archived']
const types = {
  Cricket: ['team'], Football: ['team'], Badminton: ['individual', 'pair'],
  Basketball: ['team'], Volleyball: ['team'], Esports: ['team', 'individual'], Chess: ['individual'],
}
const rules = {
  Cricket: { overs: [1, 50], playingXI: [2, 11] },
  Football: { duration: [10, 150], extraTime: 'boolean', penalties: 'boolean' },
  Badminton: { bestOf: [3], points: [11, 30] },
  Basketball: { periods: [2, 4], periodLength: [1, 20], overtime: [1, 15] },
  Volleyball: { bestOf: [3, 5], setPoints: [15, 35], decidingPoints: [10, 25] },
  Esports: { title: 'text', platform: 'text', region: 'text', bestOf: [1, 3, 5] },
  Chess: { minutes: [1, 180], rounds: [1, 63] },
}
const enums = new Set(['bestOf', 'periods'])
const fields = ['name', 'slug', 'sport', 'description', 'visibility', 'format', 'entryType', 'capacity',
  'minRoster', 'maxRoster', 'opens', 'closes', 'start', 'end', 'location', 'venue', 'timezone', 'rules', 'config']

export function isoTime(value, label) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value)) invalid('Use a UTC timestamp for ' + label + '.')
  const parsed = new Date(value)
  if (!Number.isFinite(parsed.valueOf()) || parsed.toISOString().slice(0, 19) !== value.slice(0, 19)) invalid('Invalid ' + label + '.')
  return parsed
}

export function tournamentFields(input) {
  const data = object(input, fields)
  const sport = choice(data.sport, sports, 'sport')
  const entryType = choice(data.entryType, types[sport], 'entry type for this sport')
  const format = choice(data.format, formats, 'competition format')
  if ((sport === 'Chess' && format === 'groups_then_knockout') || (sport !== 'Chess' && format === 'swiss')) invalid('Unsupported format for this sport.')
  const capacity = number(data.capacity, format === 'groups_then_knockout' ? 4 : 2, sport === 'Chess' ? 64 : 256, 'capacity')
  const config = object(data.config, Object.keys(rules[sport]))
  for (const [key, rule] of Object.entries(rules[sport])) {
    const value = config[key]
    if (rule === 'boolean') choice(value, [true, false], key)
    else if (rule === 'text') text(value, key, 80)
    else if (enums.has(key)) choice(value, rule, key)
    else number(value, rule[0], rule[1], key)
  }
  if (sport === 'Volleyball' && config.decidingPoints >= config.setPoints) invalid('Deciding sets must use fewer points than regular sets.')
  if (format === 'swiss' && config.rounds >= capacity) invalid('Swiss rounds must be fewer than the maximum participants.')
  const minRoster = entryType === 'team' ? number(data.minRoster, 1, 100, 'minimum roster') : undefined
  const maxRoster = entryType === 'team' ? number(data.maxRoster, minRoster, 100, 'maximum roster') : undefined
  if (entryType !== 'team' && (data.minRoster !== undefined || data.maxRoster !== undefined)) invalid('Roster limits apply only to team entries.')
  if (sport === 'Cricket' && minRoster < config.playingXI) invalid('Minimum roster must fit the playing XI.')
  const opens = isoTime(data.opens, 'registration opening'), closes = isoTime(data.closes, 'registration closing')
  const start = isoTime(data.start, 'start'), end = isoTime(data.end, 'end')
  if (!(opens < closes && closes <= start && start <= end)) invalid('Registration and tournament dates must be in chronological order.')
  const timezone = text(data.timezone, 'timezone', 80)
  try { new Intl.DateTimeFormat('en', { timeZone: timezone }) }
  catch { invalid('Invalid timezone.') }
  const slug = text(data.slug, 'slug', 80)
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) invalid('Slug must use lowercase letters, numbers and hyphens.')
  return {
    name: text(data.name, 'name', 100), slug, sport, entryType, format, capacity, minRoster, maxRoster,
    description: text(data.description, 'description', 2000), visibility: choice(data.visibility, ['public', 'private'], 'visibility'),
    opens, closes, start, end, location: text(data.location, 'location', 120), venue: text(data.venue, 'venue', 150),
    timezone, rules: data.rules === undefined ? '' : text(data.rules, 'rules', 2000, 0),
    config: Object.fromEntries(Object.entries(config).map(([key, value]) => [key, typeof value === 'string' ? value.trim() : value])),
  }
}

export function publishState(event, now) {
  if (now >= event.start) invalid('A tournament must be published before its start time.')
  return now < event.opens ? 'upcoming' : now >= event.closes ? 'registration_closed' : 'registration_open'
}

export function nextStatus(event, target, now) {
  const transitions = {
    upcoming: ['registration_open', 'registration_closed', 'ongoing', 'cancelled', 'suspended'],
    registration_open: ['registration_closed', 'ongoing', 'cancelled', 'suspended'],
    registration_closed: ['ongoing', 'cancelled', 'suspended'],
    ongoing: ['completed', 'cancelled', 'suspended'],
    suspended: [event.resumeStatus, 'cancelled'].filter(Boolean),
    completed: ['archived'], cancelled: ['archived'], draft: ['cancelled', 'archived'],
  }
  if (!transitions[event.status]?.includes(target)) invalid('Invalid tournament status transition.')
  if (target === 'registration_open' && !(now >= event.opens && now < event.closes)) invalid('Registration is outside the configured window.')
  if (target === 'ongoing' && now < event.start) invalid('The tournament start time has not arrived.')
  return target
}
