import { invalid } from '../competition/validation.js'

function knockout(entries, prefix = 'K') {
  const size = 2 ** Math.ceil(Math.log2(entries.length))
  let seeds = [1, 2]
  while (seeds.length < size) seeds = seeds.flatMap(seed => [seed, seeds.length * 2 + 1 - seed])
  const rounds = []
  for (let round = 1, count = size / 2; count >= 1; round++, count /= 2) {
    rounds.push(Array.from({ length: count }, (_, index) => ({
      key: prefix + round + '-' + (index + 1), stage: 'knockout', round, ordinal: index + 1,
      sides: round === 1 ? [entries[seeds[index * 2] - 1] || null, entries[seeds[index * 2 + 1] - 1] || null] : [null, null],
      status: 'scheduled', next: count > 1 ? prefix + (round + 1) + '-' + (Math.floor(index / 2) + 1) : null,
      nextSlot: index % 2,
    })))
  }
  for (const match of rounds[0]) {
    if (match.sides.filter(Boolean).length !== 1) continue
    match.status = 'bye'
    match.winner = match.sides.find(Boolean)
    if (match.next) rounds[1][Math.floor((match.ordinal - 1) / 2)].sides[match.nextSlot] = match.winner
  }
  return rounds.flat()
}

function roundRobin(entries, group = null) {
  const circle = [...entries]
  if (circle.length % 2) circle.push(null)
  const matches = []
  for (let round = 1; round < circle.length; round++) {
    for (let slot = 0; slot < circle.length / 2; slot++) {
      const sides = [circle[slot], circle[circle.length - 1 - slot]]
      if (!sides.every(Boolean)) continue
      if ((round + slot) % 2 === 0) sides.reverse()
      matches.push({
        key: (group || 'L') + round + '-' + (slot + 1), stage: group ? 'group' : 'league',
        group, round, ordinal: slot + 1, sides, status: 'scheduled',
      })
    }
    circle.splice(1, 0, circle.pop())
  }
  return matches
}

export function generatePlan(format, participants) {
  if (participants.length < (format === 'groups_then_knockout' ? 4 : 2) || participants.length > 64 ||
      new Set(participants.map(String)).size !== participants.length) invalid('Fixture generation requires distinct approved entries, with at most 64.')
  if (format === 'single_elimination') return { groups: [], matches: knockout(participants) }
  if (format === 'round_robin') return { groups: [], matches: roundRobin(participants) }
  if (format !== 'groups_then_knockout') invalid('Unsupported fixture format.')
  const groupCount = participants.length >= 8 ? 4 : 2
  const groups = Array.from({ length: groupCount }, (_, index) => ({ key: String.fromCharCode(65 + index), participants: [] }))
  participants.forEach((entry, i) => groups[i % groupCount].participants.push(entry))
  // Place group winners and runners-up in different halves of the bracket.
  const runnerUpOrder = groupCount === 4 ? [1, 0, 3, 2] : [0, 1]
  const qualifiers = [...groups.map(group => group.key + ':1'), ...runnerUpOrder.map(index => groups[index].key + ':2')]
  const bracket = knockout(qualifiers).map(match => ({
    ...match, qualification: match.round === 1 ? match.sides : undefined, sides: [null, null],
  }))
  return { groups, matches: [...groups.flatMap(group => roundRobin(group.participants, group.key)), ...bracket] }
}
