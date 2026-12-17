export const fixtureStatuses = ['Scheduled', 'Live', 'Paused', 'Completed', 'Postponed', 'Cancelled', 'Abandoned']

const seed = [
  ['cricket-01', 'metro-premier-t20-cup', 'Cricket', 'Group stage', 'A', ['Northern Knights', 'Coastal Titans'], '2027-01-14T19:30', 'Metro Cricket Ground', 'Live'],
  ['cricket-02', 'metro-premier-t20-cup', 'Cricket', 'Group stage', 'B', ['Deccan Royals', 'Western Strikers'], '2027-01-15T18:00', 'Metro Cricket Ground', 'Scheduled'],
  ['football-01', 'city-super-league-2026', 'Football', 'Matchday 9', '', ['Eastside FC', 'River City FC'], '2026-12-18T20:00', 'City Sports Park', 'Live'],
  ['badminton-01', 'national-badminton-open', 'Badminton', 'Quarter-finals', '', ['Rhea Shah', 'Anika Sen'], '2027-02-07T10:30', 'National Shuttle Centre', 'Scheduled'],
  ['basketball-01', 'hoops-invitational-2026', 'Basketball', 'Final', '', ['Capital Hoops', 'Rising Suns'], '2026-11-22T16:00', 'Central Indoor Arena', 'Completed'],
  ['volleyball-01', 'winter-volleyball-open', 'Volleyball', 'Group stage', 'A', ['Velocity Spikers', 'Crestline VBC'], '2027-02-18T14:00', 'Seaside Indoor Courts', 'Scheduled'],
  ['esports-01', 'valorant-spike-series', 'Esports', 'Quarter-finals', '', ['Vanguard Five', 'Eclipse GG'], '2027-01-23T19:00', 'Asia server', 'Scheduled'],
]
export const demoFixtures = seed.map(([id, slug, sport, round, group, sides, start, venue, status]) =>
  ({ id, slug, sport, round, group, sides, start, venue, status })
)

export function canManageFixture(user, event) {
  return user?.role === 'organizer' && Boolean(event) &&
    user.email.trim().toLowerCase() === (event.owner || 'organizer@example.com')
}

export function fixtureIssue(fixture, existing, event) {
  if (!fixture.venue.trim() || !fixture.round.trim() || !fixture.sides.every(side => side.trim())) return 'Enter a venue, round, and both participants.'
  const normalize = value => value.trim().toLowerCase()
  if (normalize(fixture.sides[0]) === normalize(fixture.sides[1])) return 'Choose two different participants.'
  const date = fixture.start.slice(0, 10)
  if (date < event.start || date > (event.end || event.start)) return 'Schedule the match within the tournament dates.'
  const conflict = existing.some(item => item.id !== fixture.id && item.start === fixture.start &&
    !['Cancelled', 'Abandoned', 'Postponed'].includes(item.status) &&
    (normalize(item.venue) === normalize(fixture.venue) ||
      (item.slug === fixture.slug && item.sides.some(side => fixture.sides.map(normalize).includes(normalize(side))))))
  return conflict ? 'The venue or a participant already has a fixture at this time.' : ''
}

export function fixtureTime(start) {
  return start.replace('T', ' · ')
}
