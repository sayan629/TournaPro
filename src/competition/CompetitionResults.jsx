import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Badge, Button, Card, EmptyState, Table } from '../components'
import { sports } from '../discovery/tournaments'
import { CompetitionSelect } from './Fixtures'
import { canManageFixture } from './fixtureData'
import { eventResults, rankResults, tableRules } from './results'

const bracketSeed = ['Vanguard Five', 'Eclipse GG', 'Pixel United', 'Neon Circuit', 'Phoenix Core', 'Skyline Five', 'Orbit Squad', 'Metro Aces']
const bracketRounds = ['Quarter-finals', 'Semi-finals', 'Championship final']
const initialWinners = { '0-1': 0, '0-2': 1, '0-3': 0 }

function buildBracket(entries, recorded) {
  let list = entries
  return bracketRounds.map((title, round) => {
    const matches = Array.from({ length: list.length / 2 }, (_, index) => {
      const id = round + '-' + index
      const sides = list.slice(index * 2, index * 2 + 2)
      const entry = recorded[id]
      const winner = sides.every(Boolean) ? (typeof entry === 'number' ? entry :
        entry?.sides.every((side, slot) => side === sides[slot]) ? entry.winner : undefined) : undefined
      return { id, sides, winner, index }
    })
    list = matches.map(match => match.sides[match.winner] || null)
    return { title, matches }
  })
}

export function Bracket({ events, fixtures, user, decisions, setDecisions }) {
  const event = events.find(item => item.slug === 'valorant-spike-series')
  const [mobileRound, setMobileRound] = useState(0)
  const first = fixtures.find(item => item.id === 'esports-01')
  const recorded = { ...initialWinners, ...decisions, '0-0': first?.status === 'Completed' ? first.winner ?? undefined : undefined }
  const rounds = buildBracket(bracketSeed, recorded)
  const champion = rounds[2].matches[0].sides[rounds[2].matches[0].winner]
  const writable = canManageFixture(user, event) && !['Cancelled', 'Completed', 'Suspended'].includes(event?.status)

  function advance(match, side) {
    const matchId = match.id
    setDecisions(previous => {
      const next = { ...previous, [matchId]: { winner: side, sides: match.sides } }
      const [round, index] = matchId.split('-').map(Number)
      for (let nextRound = round + 1; nextRound < rounds.length; nextRound++) {
        delete next[nextRound + '-' + Math.floor(index / (2 ** (nextRound - round)))]
      }
      return next
    })
  }

  return <div className="public-wrap public-section competition-page">
    <h1>Knockout bracket</h1>
    {!event ? <Card><EmptyState title="Bracket unavailable">The demo tournament is unavailable.</EmptyState></Card> : <>
      <div className="management-heading"><p>{event.name} · Single elimination · Demo bracket</p>{champion && <Badge>Champion: {champion}</Badge>}</div>
      <div className="sport-filters bracket-mobile-tabs" role="group" aria-label="Bracket round">
        {rounds.map((round, index) => <Button key={round.title} secondary={mobileRound !== index} aria-pressed={mobileRound === index} onClick={() => setMobileRound(index)}>{round.title}</Button>)}
      </div>
      <div className="bracket-grid">
        {rounds.map((round, index) => <section className={mobileRound === index ? 'bracket-round is-current' : 'bracket-round'} key={round.title}>
          <h2>{round.title}</h2>
          {round.matches.map(match => <Card key={match.id} className="bracket-match">
            <p>Match {match.index + 1}</p>
            <ul>{match.sides.map((side, slot) => <li key={slot} className={slot === match.winner ? 'winner' : ''}>
              <strong>{side || 'Awaiting previous result'}</strong>{slot === match.winner && <Badge>Advanced</Badge>}
            </li>)}</ul>
            {match.id === '0-0' ? <Link to="/matches/esports-01">Open match score</Link> : writable && match.sides.every(Boolean) && match.winner === undefined &&
              <div className="bracket-actions">{match.sides.map((side, slot) =>
                <Button secondary key={side} onClick={() => advance(match, slot)}>Advance {side}</Button>)}</div>}
          </Card>)}
        </section>)}
      </div>
    </>}
  </div>
}

export function Standings({ events, fixtures }) {
  const [params, setParams] = useSearchParams()
  const [group, setGroup] = useState('')
  const leagues = events.filter(event => ['Round robin', 'Group stage and knockout'].includes(event.format))
  const event = leagues.find(item => item.slug === params.get('tournament')) || leagues[0]
  if (!event) return <div className="public-wrap public-section competition-page"><h1>League standings</h1><Card><EmptyState title="No leagues to display">Published league tournaments will appear here.</EmptyState></Card></div>
  const results = eventResults(event, fixtures)
  const groups = [...new Set(results.map(item => item.group).filter(Boolean))].sort()
  const visibleGroups = groups.length ? (group && groups.includes(group) ? [group] : groups) : ['']
  const rules = tableRules(event.sport)
  const draws = ['Cricket', 'Football'].includes(event.sport)
  return <div className="public-wrap public-section competition-page">
    <div><h1>League standings</h1><p>Seeded and confirmed demo results. Tie-break order: {rules.tie}</p></div>
    <Card className="competition-filters">
      <CompetitionSelect label="Standings tournament" value={event.slug} options={leagues.map(item => [item.slug, item.name])}
        change={value => { setGroup(''); setParams({ tournament: value }) }} />
      {groups.length > 0 && <CompetitionSelect label="Standings group" value={group} options={ [['', 'All groups'], ...groups.map(name => [name, 'Group ' + name])] } change={setGroup} />}
    </Card>
    {visibleGroups.map(name => {
      const rows = rankResults(results.filter(result => !name || result.group === name), event.sport)
      return <Card key={name} className="competition-table">
        <h2>{name ? 'Group ' + name : event.name}</h2>
        {rows.length ? <Table columns={['Rank', 'Participant', 'Played', 'Won', ...(draws ? [event.sport === 'Cricket' ? 'Tied' : 'Drawn'] : []), 'Lost', rules.unit + ' for', rules.unit + ' against',
          ...(rules.difference ? ['Difference'] : []), 'Points', ...(name ? ['Qualification'] : [])]}
          rows={rows.map(item => [item.rank, item.team, item.played, item.won, ...(draws ? [item.drawn] : []), item.lost, item.for, item.against,
            ...(rules.difference ? [item.for - item.against] : []), item.points,
            ...(name ? [item.rank <= 2 ? item.tied ? 'Tie unresolved' : 'Qualifying position' : '—'] : []),
          ])} /> : <EmptyState title="No confirmed results">Standings will appear after results are published.</EmptyState>}
      </Card>
    })}
  </div>
}

const performance = {
  Cricket: { player: 'Rohan Sharma', team: 'Northern Knights', metrics: ['Runs', 'Strike rate', 'Wickets'], players: [152, '144.8', 2], teams: [308, '138.1', 11] },
  Football: { player: 'Maya Fernandes', team: 'Eastside FC', metrics: ['Goals', 'Assists', 'Clean sheets'], players: [4, 2, '—'], teams: [7, 5, 1] },
  Badminton: { player: 'Rhea Shah', team: 'National Shuttle Club', metrics: ['Games won', 'Points won', 'Rally win rate'], players: [6, 132, '55%'], teams: [14, 310, '54%'] },
  Basketball: { player: 'Anika Mehta', team: 'Capital Hoops', metrics: ['Points', 'Rebounds', 'Assists'], players: [24, 8, 6], teams: [90, 37, 21] },
  Volleyball: { player: 'Priya Rao', team: 'Crestline VBC', metrics: ['Kills', 'Blocks', 'Aces'], players: [16, 4, 2], teams: [53, 11, 6] },
  Esports: { player: 'Nova', team: 'Vanguard Five', metrics: ['Eliminations', 'Deaths', 'Assists'], players: [22, 14, 7], teams: [81, 69, 33] },
}

export function Statistics({ events, fixtures }) {
  const [sport, setSport] = useState('Cricket')
  const sample = performance[sport]
  const entries = events.filter(event => event.sport === sport)
  const matches = fixtures.filter(match => match.sport === sport && entries.some(event => event.slug === match.slug))
  const finished = matches.filter(match => match.status === 'Completed')
  return <div className="public-wrap public-section competition-page">
    <h1>Statistics</h1>
    <Card className="competition-filters"><CompetitionSelect label="Statistics sport" value={sport} options={sports.map(([name]) => [name, name])} change={setSport} /></Card>
    <div className="competition-stat-grid">
      {[[sample.player, 'Player performance', sample.players], [sample.team, 'Team performance', sample.teams]].map(([name, title, values]) =>
        <Card key={title}><Badge>Seeded sample</Badge><h2>{title}</h2><p>{name}</p><dl className="score-metrics">
          {sample.metrics.map((metric, index) => <div key={metric}><dt>{metric}</dt><dd>{values[index]}</dd></div>)}
        </dl></Card>)}
    </div>
    <Card><h2>Tournament statistics</h2><dl className="score-metrics">
      <div><dt>Visible tournaments</dt><dd>{entries.length}</dd></div>
      <div><dt>Fixtures</dt><dd>{matches.length}</dd></div>
      <div><dt>Completed fixtures</dt><dd>{finished.length}</dd></div>
    </dl><div className="competition-table"><Table columns={['Tournament', 'Fixtures', 'Completed fixtures', 'Confirmed results', tableRules(sport).unit]} rows={entries.map(event => {
      const results = eventResults(event, fixtures)
      return [
      <Link key={event.slug} to={'/fixtures?tournament=' + event.slug}>{event.name}</Link>,
      matches.filter(match => match.slug === event.slug).length, finished.filter(match => match.slug === event.slug).length,
      results.length, results.length ? results.reduce((total, result) => total + result.totals[0] + result.totals[1], 0) : '—',
      ]
    })} /></div></Card>
  </div>
}
