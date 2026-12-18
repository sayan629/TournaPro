import { choice, conflict, invalid } from '../competition/validation.js'

// Sides are always [White, Black]. A null second side denotes a Swiss bye.
export function balanceColors(matches) {
  const balance = new Map()
  for (const match of matches) {
    const [a, b] = match.sides.map(String)
    const difference = (balance.get(a) || 0) - (balance.get(b) || 0)
    if (difference > 0 || (difference === 0 && (match.round + match.ordinal) % 2 === 0)) match.sides.reverse()
    const [white, black] = match.sides.map(String)
    balance.set(white, (balance.get(white) || 0) + 1)
    balance.set(black, (balance.get(black) || 0) - 1)
  }
  return matches
}

export function swissRound(ranked, previous, round) {
  const players = ranked.map(row => String(row.participant))
  if (players.length < 2 || new Set(players).size !== players.length) invalid('Swiss pairing requires distinct players.')
  const played = new Set(), byes = new Set(), balance = new Map()
  const pairKey = (a, b) => [a, b].sort().join(':')
  for (const match of previous) {
    const [a, b] = match.sides.map(side => side && String(side))
    if (!b) { if (match.status === 'bye') byes.add(a); continue }
    played.add(pairKey(a, b))
    balance.set(a, (balance.get(a) || 0) + 1)
    balance.set(b, (balance.get(b) || 0) - 1)
  }
  const orient = (a, b) => {
    const direct = Math.abs((balance.get(a) || 0) + 1) + Math.abs((balance.get(b) || 0) - 1)
    const reverse = Math.abs((balance.get(a) || 0) - 1) + Math.abs((balance.get(b) || 0) + 1)
    return reverse < direct || (reverse === direct && round % 2 === 0) ? [b, a] : [a, b]
  }
  let attempts = 0
  function pair(rest) {
    if (!rest.length) return []
    if (++attempts > 100000) return null
    const [first, ...others] = rest
    for (const opponent of others) {
      if (played.has(pairKey(first, opponent))) continue
      const tail = pair(others.filter(item => item !== opponent))
      if (tail) return [orient(first, opponent), ...tail]
    }
    return null
  }
  const byeCandidates = players.length % 2 ? [...players].reverse().filter(player => !byes.has(player)) : [null]
  for (const bye of byeCandidates) {
    const pairs = pair(players.filter(player => player !== bye))
    if (!pairs) continue
    if (bye) pairs.push([bye, null])
    return pairs.map((sides, index) => ({
      key: 'S' + round + '-' + (index + 1), stage: 'league', round, ordinal: index + 1, sides,
      status: sides[1] ? 'scheduled' : 'bye', ...(!sides[1] && { winner: sides[0] }),
    }))
  }
  invalid('No valid Swiss pairing remains without a rematch or repeated bye. Reduce the number of rounds.')
}

export function swapChessPairings(first, second, side, otherSide, previous) {
  choice(side, [0, 1], 'side')
  choice(otherSide, [0, 1], 'other side')
  if (first.key === second.key || first.round !== second.round ||
      [first, second].some(match => match.status !== 'scheduled' || match.scheduledAt ||
        match.sides.length !== 2 || !match.sides.every(Boolean))) conflict('Choose two unscheduled matches in the same round.')
  const a = first.sides.map(String), b = second.sides.map(String)
  if (new Set([...a, ...b]).size !== 4) conflict('Players must be distinct.')
  ;[a[side], b[otherSide]] = [b[otherSide], a[side]]
  const pairs = new Set(previous.filter(match => match.sides.length === 2 && match.sides.every(Boolean))
    .map(match => match.sides.map(String).sort().join(':')))
  if ([a, b].some(pair => pairs.has([...pair].sort().join(':')))) conflict('This pairing would repeat an earlier opponent.')
  return [a, b]
}
