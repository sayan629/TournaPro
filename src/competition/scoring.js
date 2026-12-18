export const scoringLabels = {
  Cricket: 'Innings scorecard', Football: 'Match scoreboard', Badminton: 'Game-by-game score',
  Basketball: 'Period box score', Volleyball: 'Set-by-set scoreboard', Esports: 'Series and map results', Chess: 'Chess result',
}

export const demoScores = {
  'cricket-01': { runs0: '184', wickets0: '4', overs0: '20.0', runs1: '127', wickets1: '5', overs1: '16.2' },
  'football-01': { goals0: '2', goals1: '1', minute: '68', yellow0: '1', yellow1: '2', red0: '0', red1: '0' },
  'badminton-01': { g10: '21', g11: '18', g20: '12', g21: '10' },
  'basketball-01': { p10: '22', p11: '20', p20: '19', p21: '25', p30: '28', p31: '20', p40: '21', p41: '19' },
  'volleyball-01': { s10: '25', s11: '21', s20: '22', s21: '25', s30: '15', s31: '11' },
  'esports-01': { map1: 'Ascent', m10: '13', m11: '9', map2: 'Haven', m20: '7', m21: '6' },
}

export function scoreSettings(event) {
  const config = event.config || {}
  const cricketOvers = Number(config.overs || 20)
  const periods = Number(config.periods || 4)
  const bestOf = Number((config.sets || config.series || 'Best of 3').slice(-1))
  const wickets = Number(config.playingXI || 11) - 1
  return { cricketOvers, periods, bestOf, wickets }
}

function pairs(prefix, label, count, unit, min = 0, max = 300) {
  return Array.from({ length: count }, (_, index) => ({
    title: label + ' ' + (index + 1),
    fields: [0, 1].map(side => ({ id: prefix + (index + 1) + side, label: unit, side, min, max })),
  }))
}

export function entryGroups(event) {
  const { cricketOvers, periods, bestOf, wickets } = scoreSettings(event)
  switch (event.sport) {
    case 'Cricket':
      return [0, 1].map(side => ({ title: 'Innings ' + (side + 1), side, fields: [
        { id: 'runs' + side, label: 'Runs', min: 0, max: 1200 },
        { id: 'wickets' + side, label: 'Wickets', min: 0, max: wickets },
        { id: 'overs' + side, label: 'Overs (e.g. 18.2)', pattern: '[0-9]{1,2}(\\.[0-5])?', maxOvers: cricketOvers },
      ] }))
    case 'Football':
      return [
        ...[0, 1].map(side => ({ title: 'Team ' + (side + 1), side, fields: [
          { id: 'goals' + side, label: 'Goals', min: 0, max: 99 },
          { id: 'yellow' + side, label: 'Yellow cards', min: 0, max: 30 },
          { id: 'red' + side, label: 'Red cards', min: 0, max: 11 },
          ...(event.config?.penalties === 'Disabled' ? [] : [{ id: 'pk' + side, label: 'Penalty shootout', min: 0, max: 99 }]),
        ] })),
        { title: 'Match clock', fields: [{ id: 'minute', label: 'Minutes played', min: 0, max: 150 }] },
      ]
    case 'Badminton': return pairs('g', 'Game', 3, 'Points', 0, Number(event.config?.points || 21) + 9)
    case 'Basketball': return [...pairs('p', 'Period', periods, 'Points'), ...pairs('o', 'Overtime', 1, 'Points')]
    case 'Volleyball': return pairs('s', 'Set', bestOf, 'Points', 0, 120)
    case 'Esports': return pairs('m', 'Map', bestOf, 'Rounds', 0, 99).map((group, index) => ({
      ...group, fields: [{ id: 'map' + (index + 1), label: 'Map name', text: true }, ...group.fields],
    }))
    default: return []
  }
}

export function scoreNumber(score, key) {
  return score[key] === '' || score[key] === undefined ? null : Number(score[key])
}

export function scorePairs(score, prefix, count) {
  return Array.from({ length: count }, (_, index) =>
    [scoreNumber(score, prefix + (index + 1) + '0'), scoreNumber(score, prefix + (index + 1) + '1')])
}

const sideWon = (a, b) => a === b ? null : a > b ? 0 : 1

function fail(error) {
  return { error }
}

function inningsBalls(value) {
  if (!/^\d{1,2}(\.[0-5])?$/.test(value || '')) return null
  const [overs, balls = '0'] = value.split('.')
  return Number(overs) * 6 + Number(balls)
}

export function seriesTotals(rows) {
  return rows.reduce((wins, [home, away]) => {
    if (home !== null && away !== null && home !== away) wins[sideWon(home, away)]++
    return wins
  }, [0, 0])
}

export function basketballTotals(score, periods) {
  const rows = [...scorePairs(score, 'p', periods), ...scorePairs(score, 'o', 1)]
  return [0, 1].map(side => rows.reduce((total, row) => total + (row[side] || 0), 0))
}

function validateSeries(score, event, complete) {
  const { bestOf } = scoreSettings(event)
  const [prefix, count] = event.sport === 'Badminton' ? ['g', 3] : event.sport === 'Volleyball' ? ['s', bestOf] : ['m', bestOf]
  const rows = scorePairs(score, prefix, count)
  const target = Math.floor(count / 2) + 1
  const wins = [0, 0]
  let incomplete = false

  for (const [index, [a, b]] of rows.entries()) {
    const map = event.sport === 'Esports' && score['map' + (index + 1)]
    if (a === null && b === null && !map) { incomplete = true; continue }
    if (incomplete || wins.includes(target)) return fail('Enter rounds in order and stop when the series is won.')
    if (a === null || b === null || (event.sport === 'Esports' && !map)) return fail('Enter both scores and the map name when applicable.')
    const high = Math.max(a, b)
    const low = Math.min(a, b)
    const badmintonPoints = Number(event.config?.points || 21)
    const volleyballPoints = Number(index === count - 1 ? event.config?.decidingPoints || 15 : event.config?.setPoints || 25)
    const valid = event.sport === 'Badminton'
      ? (high >= badmintonPoints && (high === badmintonPoints + 9 ? high > low : high === Math.max(badmintonPoints, low + 2)))
      : event.sport === 'Volleyball' ? high === Math.max(volleyballPoints, low + 2) : high > low
    if (!valid) {
      if (complete) return fail('A game, set, or map has not reached a valid winning score.')
      incomplete = true
      continue
    }
    wins[sideWon(a, b)]++
  }

  if (complete && !wins.includes(target)) return fail('Enter enough completed games, sets, or maps to determine a winner.')
  return { winner: complete ? wins.indexOf(target) : undefined }
}

export function evaluateScore(score, event, fixture, complete) {
  if (event.sport === 'Chess') {
    if (!['white','black','draw','forfeit'].includes(score.result)) return fail('Select a chess result.')
    if (score.result === 'forfeit' && !['white','black'].includes(score.forfeitSide)) return fail('Select the forfeiting player.')
    const knockout = event.format === 'Single elimination' || /final|knockout/i.test(fixture.round || '')
    if (complete && knockout && score.result === 'draw' && !['white','black'].includes(score.tiebreakWinner)) return fail('Select the tiebreak winner.')
    const victor = score.result === 'forfeit' ? (score.forfeitSide === 'white' ? 'black' : 'white') : score.result === 'draw' ? score.tiebreakWinner : score.result
    return { winner: complete && victor ? (victor === 'white' ? 0 : 1) : null }
  }
  for (const group of entryGroups(event)) {
    for (const field of group.fields) {
      if (!score[field.id] || field.text) continue
      const value = Number(score[field.id])
      if (field.pattern) {
        const balls = inningsBalls(score[field.id])
        if (balls === null || balls > field.maxOvers * 6) return fail('Use valid cricket overs: balls must be 0–5 and within the configured limit.')
      } else if (!Number.isInteger(value) || value < field.min || value > field.max) return fail('Enter whole scores within the allowed range.')
    }
  }
  if (!Object.values(score).some(value => value !== '')) return fail('Enter at least one score.')
  const value = key => scoreNumber(score, key)
  if (event.sport === 'Cricket') {
    const { cricketOvers, wickets } = scoreSettings(event)
    const ballCount = [inningsBalls(score.overs0), inningsBalls(score.overs1)]
    if (complete && (['runs0','runs1','wickets0','wickets1'].some(key => value(key) === null) || ballCount.includes(null))) return fail('Complete both innings before publishing a result.')
    const inningsClosed = side => ballCount[side] === cricketOvers * 6 || value('wickets' + side) === wickets
    if (complete && (!inningsClosed(0) || (!inningsClosed(1) && value('runs1') <= value('runs0')))) return fail('Close each innings or record a successful chase before publishing.')
    return { winner: complete ? sideWon(value('runs0'), value('runs1')) : undefined }
  }
  if (event.sport === 'Football') {
    const a = value('goals0'), b = value('goals1'), p = value('pk0'), q = value('pk1')
    const knockout = event.format === 'Single elimination' || /final|knockout/i.test(fixture.round)
    if (complete && (a === null || b === null)) return fail('Enter goals for both teams.')
    if ((p !== null || q !== null) && (!knockout || a === null || a !== b || p === null || q === null || p === q)) return fail('A penalty shootout needs a tied knockout score and a winner.')
    if (complete && knockout && a === b && p === null) return fail('A tied knockout match needs a penalty shootout result.')
    return { winner: complete ? (p !== null ? sideWon(p, q) : sideWon(a, b)) : undefined }
  }
  if (event.sport === 'Basketball') {
    const periods = scorePairs(score, 'p', scoreSettings(event).periods)
    const overtime = scorePairs(score, 'o', 1)[0]
    const regulation = [0, 1].map(side => periods.reduce((total, row) => total + (row[side] || 0), 0))
    if (complete && periods.some(row => row.includes(null))) return fail('Enter both teams’ points for every regulation period.')
    if (overtime.some(value => value !== null) && (overtime.includes(null) || regulation[0] !== regulation[1])) return fail('Enter both overtime scores only after a tied regulation score.')
    const [a, b] = basketballTotals(score, periods.length)
    if (complete && a === b) return fail('Record overtime points that break the tie.')
    return { winner: complete ? sideWon(a, b) : undefined }
  }
  return validateSeries(score, event, complete)
}
