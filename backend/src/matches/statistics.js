import { evaluateScore } from './scoring.js'

const units = { Cricket: 'runs', Football: 'goals', Badminton: 'games', Basketball: 'points', Volleyball: 'sets', Esports: 'maps', Chess: 'chess points' }

// Only completed matches contribute. A pair or team is one entry.
export async function summarizePerformance(event, matches) {
  const entries = new Map()
  let completed = 0
  for await (const match of matches) {
    if (match.status !== 'completed') continue
    const result = evaluateScore(event, match, match.score, true)
    completed++
    for (const [side, participant] of match.sides.entries()) {
      if (!participant) continue
      const key = String(participant)
      const row = entries.get(key) || { participant: key, played: 0, won: 0, lost: 0, drawn: 0,
        metrics: { unit: units[event.sport], for: 0, against: 0 } }
      row.played++
      row[event.sport === 'Chess' && result.score.result === 'draw' ? 'drawn' : result.winner === null ? 'drawn' : result.winner === side ? 'won' : 'lost']++
      row.metrics.for += result.metrics[side]
      row.metrics.against += result.metrics[1 - side]
      if (event.sport === 'Chess') row.metrics.winPercentage = 100 * row.won / row.played
      if (event.sport === 'Cricket') {
        row.metrics.wicketsLost = (row.metrics.wicketsLost || 0) + result.score.innings.find(i => i.side === side).wickets
        row.metrics.wicketsTaken = (row.metrics.wicketsTaken || 0) + result.score.innings.find(i => i.side !== side).wickets
      }
      if (['Badminton', 'Volleyball', 'Esports'].includes(event.sport)) {
        const rounds = event.sport === 'Badminton' ? result.score.games : event.sport === 'Volleyball' ? result.score.sets : result.score.maps.map(map => map.rounds)
        row.metrics.pointsFor = (row.metrics.pointsFor || 0) + rounds.reduce((sum, pair) => sum + pair[side], 0)
        row.metrics.pointsAgainst = (row.metrics.pointsAgainst || 0) + rounds.reduce((sum, pair) => sum + pair[1 - side], 0)
      }
      entries.set(key, row)
    }
  }
  return { completed, items: [...entries.values()].sort((a, b) => b.won - a.won || a.participant.localeCompare(b.participant)) }
}
