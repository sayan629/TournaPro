import { basketballTotals, scorePairs, scoreSettings, seriesTotals } from './scoring'

const metrics = {
  Cricket: { unit: 'Runs', points: [2, 1, 0], difference: false, tie: 'Points. Net run rate is unavailable without a complete innings record.' },
  Football: { unit: 'Goals', points: [3, 1, 0], difference: true, tie: 'Points, goal difference, then goals scored.' },
  Badminton: { unit: 'Games', points: [2, 0, 0], difference: true, tie: 'Points, game difference, then games won.' },
  Basketball: { unit: 'Points scored', points: [2, 0, 1], difference: true, tie: 'Points, scoring difference, then points scored.' },
  Volleyball: { unit: 'Sets', points: [0, 0, 0], difference: true, tie: 'Match points (3–0/3–1 or 2–0 wins earn 3; deciding-set winners earn 2 and losers earn 1), set difference, then sets won.' },
  Esports: { unit: 'Maps', points: [3, 0, 0], difference: true, tie: 'Points, map difference, then maps won.' },
}

export function tableRules(sport) {
  return metrics[sport]
}

export const historicResults = [
  { slug: 'metro-premier-t20-cup', group: 'A', sides: ['Northern Knights', 'Seaside Warriors'], totals: [154, 133], winner: 0 },
  { slug: 'metro-premier-t20-cup', group: 'A', sides: ['Coastal Titans', 'Seaside Warriors'], totals: [115, 116], winner: 1 },
  { slug: 'metro-premier-t20-cup', group: 'B', sides: ['Deccan Royals', 'River Hawks'], totals: [172, 150], winner: 0 },
  { slug: 'metro-premier-t20-cup', group: 'B', sides: ['Western Strikers', 'River Hawks'], totals: [150, 150], winner: null },
  { slug: 'city-super-league-2026', group: '', sides: ['Eastside FC', 'River City FC'], totals: [2, 2], winner: null },
  { slug: 'city-super-league-2026', group: '', sides: ['Eastside FC', 'Park United'], totals: [3, 0], winner: 0 },
  { slug: 'city-super-league-2026', group: '', sides: ['River City FC', 'Park United'], totals: [1, 0], winner: 0 },
  { slug: 'city-super-league-2026', group: '', sides: ['Eastside FC', 'Park United'], totals: [2, 1], winner: 0 },
  { slug: 'hoops-invitational-2026', group: '', sides: ['Capital Hoops', 'Rising Suns'], totals: [90, 84], winner: 0 },
  { slug: 'winter-volleyball-open', group: 'A', sides: ['Crestline VBC', 'Harbour Blockers'], totals: [3, 2], winner: 0, deciding: true },
  { slug: 'winter-volleyball-open', group: 'B', sides: ['Summit Six', 'Seaside Aces'], totals: [0, 3], winner: 1 },
]

export function confirmedResult(event, fixture) {
  if (fixture.slug !== event.slug || fixture.status !== 'Completed' || !fixture.score || fixture.winner === undefined) return null
  const { score } = fixture
  const settings = scoreSettings(event)
  const values = {
    Cricket: () => [Number(score.runs0), Number(score.runs1)],
    Football: () => [Number(score.goals0), Number(score.goals1)],
    Badminton: () => seriesTotals(scorePairs(score, 'g', 3)),
    Basketball: () => basketballTotals(score, settings.periods),
    Volleyball: () => seriesTotals(scorePairs(score, 's', settings.bestOf)),
    Esports: () => seriesTotals(scorePairs(score, 'm', settings.bestOf)),
  }
  const totals = values[event.sport]()
  return { group: fixture.group, sides: fixture.sides, winner: fixture.winner, totals,
    deciding: event.sport === 'Volleyball' && totals[0] + totals[1] === settings.bestOf }
}

export function eventResults(event, fixtures) {
  return [...historicResults.filter(item => item.slug === event.slug), ...fixtures.map(item => confirmedResult(event, item)).filter(Boolean)]
}

export function rankResults(results, sport) {
  const rules = tableRules(sport)
  const rows = new Map()
  for (const result of results) {
    result.sides.forEach((team, index) => {
      const row = rows.get(team) || { team, played: 0, won: 0, drawn: 0, lost: 0, for: 0, against: 0, points: 0 }
      const outcome = result.winner === null ? 'drawn' : result.winner === index ? 'won' : 'lost'
      row.played++
      row[outcome]++
      row.for += result.totals[index]
      row.against += result.totals[1 - index]
      row.points += sport === 'Volleyball' ? (outcome === 'won' ? (result.deciding ? 2 : 3) : result.deciding ? 1 : 0)
        : rules.points[['won', 'drawn', 'lost'].indexOf(outcome)]
      rows.set(team, row)
    })
  }
  const compare = (a, b) => b.points - a.points || (rules.difference ? (b.for - b.against) - (a.for - a.against) || b.for - a.for : 0)
  const sorted = [...rows.values()].sort((a, b) => compare(a, b) || a.team.localeCompare(b.team))
  return sorted.map((row, index) => {
    const firstTie = sorted.findIndex(item => compare(item, row) === 0)
    return { ...row, rank: firstTie + 1, tied: sorted.some((item, other) => other !== index && compare(item, row) === 0) }
  })
}
