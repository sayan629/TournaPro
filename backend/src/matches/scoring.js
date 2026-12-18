import { choice, invalid, number, object, text } from '../competition/validation.js'

function boundedArray(value, min, max, label) {
  if (!Array.isArray(value) || value.length < min || value.length > max) invalid('Invalid ' + label + '.')
  return value
}
function pair(values, label, max = 999) {
  return boundedArray(values, 2, 2, label).map(value => number(value, 0, max, label))
}
const winner = ([a, b]) => a === b ? null : a > b ? 0 : 1

export function cricket(input, config, complete) {
  const { innings } = object(input, ['innings'])
  const formatted = boundedArray(innings, complete ? 2 : 1, 2, 'innings').map(item => {
    const { side, runs, wickets, overs } = object(item, ['side', 'runs', 'wickets', 'overs'])
    if (typeof overs !== 'string' || !/^\d{1,2}(?:\.[0-5])?$/.test(overs)) invalid('Overs use completed overs plus 0–5 balls.')
    const [whole, part = 0] = overs.split('.').map(Number)
    const balls = whole * 6 + part
    if (balls > config.overs * 6) invalid('Innings exceed the overs limit.')
    return { side: choice(side, [0, 1], 'batting side'), runs: number(runs, 0, 1500, 'runs'),
      wickets: number(wickets, 0, config.playingXI - 1, 'wickets'), overs: whole + '.' + part, balls }
  })
  const [first, second] = formatted
  const ended = inning => inning.wickets === config.playingXI - 1 || inning.balls === config.overs * 6
  if (second && (first.side === second.side || !ended(first))) invalid('The second innings requires the opposite side and a completed first innings.')
  if (complete && !ended(second) && second.runs <= first.runs) invalid('Finish the second innings or record a successful chase.')
  const metrics = [0, 1].map(side => formatted.find(inning => inning.side === side)?.runs || 0)
  return { score: { innings: formatted.map(({ balls: _balls, ...inning }) => inning) }, metrics, winner: complete ? winner(metrics) : undefined }
}

export function football(input, config, complete, knockout) {
  const data = object(input, ['goals', 'minute', 'penalties'])
  const goals = pair(data.goals, 'goals', 99)
  const clockLimit = config.duration + (knockout && config.extraTime ? 30 : 0)
  const minute = data.minute === undefined ? undefined : number(data.minute, 0, clockLimit, 'minutes played')
  let result = winner(goals)
  const penalties = data.penalties === undefined ? undefined : pair(data.penalties, 'penalties', 99)
  if (penalties) {
    if (!knockout || result !== null || !config.penalties || winner(penalties) === null) invalid('A penalty shootout requires a tied knockout match and a winner.')
    result = winner(penalties)
  }
  if (complete && knockout && result === null) invalid('A knockout match requires a winner.')
  return { score: { goals, ...(minute !== undefined && { minute }), ...(penalties && { penalties }) },
    metrics: goals, winner: complete ? result : undefined }
}

function series(rows, count, complete, cast, ended, fields) {
  const required = Math.floor(count / 2) + 1
  const wins = [0, 0]
  const result = boundedArray(rows, 1, count, fields).map((row, index, all) => {
    if (wins.includes(required)) invalid('Stop entering scores once the series is won.')
    const entry = cast(row)
    const scores = Array.isArray(entry) ? entry : entry.rounds
    const finished = ended(scores, index, entry)
    if (!finished && (complete || index !== all.length - 1)) invalid('Only the last game, set, or map may be in progress.')
    if (finished) wins[winner(scores)]++
    return entry
  })
  if (complete && !wins.includes(required)) invalid('Enter enough finished rounds to determine the winner.')
  return { score: { [fields]: result }, metrics: wins, winner: complete ? wins.indexOf(required) : undefined }
}

export function badminton(input, config, complete) {
  const { games } = object(input, ['games'])
  const limit = config.points + 9
  return series(games, config.bestOf, complete, row => pair(row, 'game points', limit), ([a, b]) => {
    const high = Math.max(a, b), low = Math.min(a, b)
    return high === limit ? high > low : high === Math.max(config.points, low + 2)
  }, 'games')
}

export function basketball(input, config, complete) {
  const data = object(input, ['quarters', 'overtime'])
  const quarters = boundedArray(data.quarters, complete ? config.periods : 1, config.periods, 'quarters')
    .map(row => pair(row, 'quarter points', 300))
  const overtime = data.overtime === undefined ? [] : boundedArray(data.overtime, 0, 10, 'overtime periods')
    .map(row => pair(row, 'overtime points', 300))
  const totals = quarters.reduce(([a, b], [x, y]) => [a + x, b + y], [0, 0])
  for (const [x, y] of overtime) {
    if (quarters.length !== config.periods || totals[0] !== totals[1]) invalid('Overtime can follow only a tied regulation or overtime score.')
    totals[0] += x
    totals[1] += y
  }
  if (complete && winner(totals) === null) invalid('Overtime is required to break the tie.')
  return { score: { quarters, overtime }, metrics: totals, winner: complete ? winner(totals) : undefined }
}

export function volleyball(input, config, complete) {
  const { sets } = object(input, ['sets'])
  return series(sets, config.bestOf, complete, row => pair(row, 'set points', 120), ([a, b], index) =>
    Math.max(a, b) === Math.max(index === config.bestOf - 1 ? config.decidingPoints : config.setPoints, Math.min(a, b) + 2), 'sets')
}

export function esports(input, config, complete) {
  const { maps } = object(input, ['maps'])
  return series(maps, config.bestOf, complete, value => {
    const map = object(value, ['name', 'rounds', 'finished'])
    const rounds = pair(map.rounds, 'map rounds', 99)
    const finished = choice(map.finished, [true, false], 'map completion')
    if (finished && winner(rounds) === null) invalid('A completed map requires a winner.')
    return { name: text(map.name, 'map name', 80), rounds, finished }
  }, (_points, _index, map) => map.finished, 'maps')
}

export function chess(input, _config, complete, knockout) {
  const data = object(input, ['result', 'forfeitSide', 'tiebreakWinner'])
  const result = choice(data.result, ['white', 'black', 'draw', 'forfeit'], 'chess result')
  if (result === 'forfeit') choice(data.forfeitSide, ['white', 'black'], 'forfeiting side')
  else if (data.forfeitSide !== undefined) invalid('Forfeit side is only valid for a forfeit.')
  if (data.tiebreakWinner !== undefined && !(knockout && result === 'draw')) invalid('A tiebreak winner is only valid for a knockout draw.')
  if (knockout && result === 'draw' && (complete || data.tiebreakWinner !== undefined)) choice(data.tiebreakWinner, ['white', 'black'], 'tiebreak winner')
  const victor = result === 'forfeit' ? (data.forfeitSide === 'white' ? 'black' : 'white') :
    result === 'draw' ? data.tiebreakWinner : result
  const points = result === 'draw' ? [0.5, 0.5] : victor === 'white' ? [1, 0] : [0, 1]
  return { score: { ...data }, metrics: points, winner: complete ? victor === undefined ? null : victor === 'white' ? 0 : 1 : undefined }
}

const scorers = { Cricket: cricket, Football: football, Badminton: badminton, Basketball: basketball, Volleyball: volleyball, Esports: esports, Chess: chess }
export function evaluateScore(event, fixture, score, complete) {
  const result = scorers[event.sport](score, event.config, complete, fixture.stage === 'knockout')
  if (complete && fixture.stage === 'knockout' && result.winner === null) invalid('A knockout match requires a winner.')
  return result
}
