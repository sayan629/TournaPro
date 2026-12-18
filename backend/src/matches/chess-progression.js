import { rank } from './standings.js'
import { swissRound } from './chess-pairing.js'

// Called inside the same tournament-locked transaction as the result.
export async function progressChess(models, event, session) {
  if (event.sport !== 'Chess' || event.format === 'single_elimination') return false
  const matches = await models.Match.find({ tournament: event._id }).session(session).lean()
  if (!matches.length || matches.some(match => !['completed', 'bye'].includes(match.status))) return false
  const players = [...new Set(matches.flatMap(match => match.sides.filter(Boolean).map(String)))]
  const rows = rank(event, players, matches)
  const round = Math.max(...matches.map(match => match.round))
  if (event.format === 'swiss' && round < event.config.rounds) {
    const next = swissRound(rows, matches, round + 1)
    await models.Match.insertMany(next.map(match => ({ ...match, tournament: event._id })), { session })
    return true
  }
  if (!event.champion) {
    event.champion = rows[0].participant
    await event.save({ session })
  }
  return false
}
