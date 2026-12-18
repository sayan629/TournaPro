import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Badge, Button, Card, EmptyState, Feedback, Input, Table } from '../components'
import { sports } from '../discovery/tournaments'
import { ChessFields } from './ChessFields'
import { chessPayload } from './chessResult'
import { basketballTotals, demoScores, entryGroups, evaluateScore, scorePairs, scoreSettings, scoringLabels, seriesTotals } from './scoring'

function TeamTiles({ sides, values, captions, className = '' }) {
  return <div className={'score-tiles ' + className}>{sides.map((side, index) =>
    <div key={side}><h3>{side}</h3><strong>{values[index]}</strong>{captions?.[index] && <p>{captions[index]}</p>}</div>
  )}</div>
}

function CricketScore({ fixture, score }) {
  return <div className="cricket-innings">{(fixture.inningsOrder?.length ? [...fixture.inningsOrder, ...[0,1].filter(side=>!fixture.inningsOrder.includes(side))] : [0,1]).map((index, innings) => <section className="animate-in" key={index}>
    <span>Innings {innings + 1}</span><h3>{fixture.sides[index]}</h3>
    <strong>{score['runs' + index] ?? '—'}/{score['wickets' + index] ?? '—'}</strong>
    <p>{score['overs' + index] ?? '—'} overs</p>
  </section>)}</div>
}

function FootballScore({ fixture, score }) {
  return <div className="football-score">
    <p className="score-clock">{score.minute ? score.minute + '′' : 'Match clock unavailable'}</p>
    <TeamTiles sides={fixture.sides} values={[score.goals0 ?? '—', score.goals1 ?? '—']} captions={[0,1].map(i =>
      'Yellow cards: ' + (score['yellow' + i] ?? '—') + ' · Red cards: ' + (score['red' + i] ?? '—')
    )} />
    {score.pk0 !== undefined && <p className="score-clock">Penalties {score.pk0}–{score.pk1}</p>}
  </div>
}

function BadmintonScore({ fixture, score }) {
  const rows = scorePairs(score, 'g', 3)
  return <div className="competition-table badminton-score"><Table
    columns={['Player / pair', 'Game 1', 'Game 2', 'Game 3']}
    rows={fixture.sides.map((side, index) => [side, ...rows.map(row => row[index] ?? '—')])} />
  </div>
}

function BasketballScore({ fixture, event, score }) {
  const { periods } = scoreSettings(event)
  const overtimeCount = Math.max(1, event.config?.recordedOvertime || 1)
  const rows = [...scorePairs(score, 'p', periods), ...scorePairs(score, 'o', overtimeCount)]
  const totals = overtimeCount === 1 ? basketballTotals(score, periods) : [0, 1].map(side => rows.reduce((total, row) => total + (row[side] || 0), 0))
  return <div className="basketball-score">
    <TeamTiles sides={fixture.sides} values={totals} captions={['Total points', 'Total points']} />
    <div className="competition-table"><Table columns={['Team', ...Array.from({ length: periods }, (_, index) => 'P' + (index + 1)), ...Array.from({length:overtimeCount}, (_, index) => overtimeCount === 1 ? 'OT' : 'OT' + (index + 1))]}
      rows={fixture.sides.map((side, index) => [side, ...rows.map(row => row[index] ?? '—')])} /></div>
  </div>
}

function VolleyballScore({ fixture, event, score }) {
  const { bestOf } = scoreSettings(event)
  const rows = scorePairs(score, 's', bestOf)
  const target = Number(event.config?.setPoints || 25), deciding = Number(event.config?.decidingPoints || 15)
  const completed = rows.map(([home, away], index) => {
    const higher = Math.max(home, away), lower = Math.min(home, away)
    return home !== null && away !== null && higher === Math.max(index === bestOf - 1 ? deciding : target, lower + 2) ? [home, away] : [null, null]
  })
  return <div className="volleyball-score">
    <TeamTiles sides={fixture.sides} values={seriesTotals(completed)} captions={['Sets won', 'Sets won']} />
    <ol className="score-set-strip">{rows.map(([home, away], index) =>
      <li key={index}><span>Set {index + 1}</span><strong>{home ?? '—'} : {away ?? '—'}</strong></li>
    )}</ol>
  </div>
}

function EsportsScore({ fixture, event, score }) {
  const { bestOf } = scoreSettings(event)
  const rows = scorePairs(score, 'm', bestOf)
  return <div className="esports-score"><p>{event.config?.title || 'Valorant'} · Best of {bestOf}</p>
    <div className="competition-table"><Table columns={['Map', ...fixture.sides, ...(fixture.mapFinished ? ['Status'] : [])]} rows={rows.map(([a, b], index) =>
      [score['map' + (index + 1)] || 'Map ' + (index + 1), a ?? '—', b ?? '—', ...(fixture.mapFinished ? [fixture.mapFinished[index] === undefined ? 'Pending' : fixture.mapFinished[index] ? 'Finished' : 'In progress'] : [])]
    )} /></div>
  </div>
}

function ChessScore({ fixture, score }) {
  const label = score.result === 'forfeit' ? 'Forfeit · ' + score.forfeitSide + ' forfeited' :
    score.result === 'draw' ? 'Draw' : score.result === 'white' ? 'White wins' : 'Black wins'
  return <><TeamTiles sides={fixture.sides} values={score.result === 'draw' ? ['½','½'] :
    (score.result === 'white' || score.forfeitSide === 'black') ? ['1','0'] : ['0','1']} captions={['White','Black']} />
    <p className="score-outcome">{label}{score.tiebreakWinner && ' · Tiebreak: ' + score.tiebreakWinner}</p></>
}

const boards = { Cricket: CricketScore, Football: FootballScore, Badminton: BadmintonScore,
  Basketball: BasketballScore, Volleyball: VolleyballScore, Esports: EsportsScore, Chess: ChessScore }

function ScoreEntry({ fixture, event, source, save, close }) {
  const [error, setError] = useState('')
  const groups = entryGroups(event)
  const correction = fixture.status === 'Completed'
  function submit(submission) {
    submission.preventDefault()
    const fields = new FormData(submission.currentTarget)
    const status = submission.nativeEvent.submitter?.value || 'Live'
    const score = event.sport === 'Chess' ? chessPayload(fields) : Object.fromEntries(groups.flatMap(group => group.fields.map(field => [field.id, String(fields.get(field.id) || '').trim()])))
    const reason = String(fields.get('reason') || '').trim()
    if ((correction || status === 'Abandoned') && !reason) { setError('Enter a reason for this change.'); return }
    const result = status === 'Abandoned' ? { winner: undefined } : evaluateScore(score, event, fixture, status === 'Completed')
    if (result.error) { setError(result.error); return }
    if (status === 'Completed' && result.winner === null && (event.format === 'Single elimination' || /final|knockout/i.test(fixture.round))) {
      setError('This knockout fixture requires a winner.'); return
    }
    save({ ...fixture, score, status, winner: result.winner,
      scoreHistory: [...(fixture.scoreHistory || []), { status, reason, priorScore: fixture.score || source, changedAt: new Date().toISOString() }],
    })
    close()
  }
  return <Card className="score-editor">
    <h2>{correction ? 'Correct completed result' : 'Enter ' + event.sport.toLowerCase() + ' score'}</h2>
    <form className="account-form" onSubmit={submit}>
      {event.sport === 'Chess' && <ChessFields sides={fixture.sides} score={source} knockout={event.format === 'Single elimination'} />}
      {groups.map(group => <fieldset key={group.title}>
        <legend>{group.side === undefined ? group.title : group.title + ' · ' + fixture.sides[group.side]}</legend>
        <div className="management-fields">{group.fields.map(field =>
          <Input key={field.id} id={'score-' + field.id} name={field.id} defaultValue={source[field.id]}
            label={field.side === undefined ? field.label : fixture.sides[field.side] + ' ' + field.label.toLowerCase()}
            type={field.text || field.pattern ? 'text' : 'number'} pattern={field.pattern} min={field.min} max={field.max} maxLength={field.text ? 50 : undefined} />
        )}</div>
      </fieldset>)}
      <Input id="score-change-reason" name="reason" label={correction ? 'Correction reason' : 'Reason (required for no result)'} required={correction} maxLength={300} />
      {error && <Feedback error>{error}</Feedback>}
      <div className="account-actions">
        {!correction && <><Button type="submit" secondary value="Live">Save in progress</Button><Button type="submit" secondary value="Abandoned">Mark no result</Button></>}
        <Button type="submit" value="Completed">{correction ? 'Save correction' : 'Publish result'}</Button>
        <Button type="button" secondary onClick={close}>Discard changes</Button>
      </div>
    </form>
  </Card>
}

export function ScorePanel({ fixture, event, writable, save, live = false }) {
  const [editing, setEditing] = useState(false)
  const [notice, setNotice] = useState('')
  const score = fixture.score || (!live ? demoScores[fixture.id] : undefined)
  const Board = boards[event.sport]
  const allowed = writable && !['Cancelled', 'Abandoned'].includes(fixture.status)
  const winner = fixture.winner ?? (!live && fixture.id === 'basketball-01' && fixture.status === 'Completed' && !fixture.score ? 0 : undefined)
  return <>
    <Card className="sport-score" style={{ '--sport-color': sports.find(([name]) => name === event.sport)?.[1] }}>
      <div className="management-heading"><div><Badge>{event.sport}</Badge><h2>{scoringLabels[event.sport]}</h2></div>
        {allowed && <Button secondary onClick={() => setEditing(!editing)}>{fixture.status === 'Completed' ? 'Correct result' : 'Enter score'}</Button>}</div>
      {score && Board ? <Board fixture={fixture} event={event} score={score} /> : <EmptyState title="No score recorded">Scores will appear after the organizer enters them.</EmptyState>}
      {fixture.status === 'Completed' && <p className="score-outcome">{winner === undefined || winner === null ? 'Draw' : 'Winner: ' + fixture.sides[winner]}</p>}
      {fixture.status === 'Abandoned' && <p className="score-outcome">No result</p>}
    </Card>
    {notice && <Feedback>{notice}</Feedback>}
    {editing && allowed && <ScoreEntry fixture={fixture} event={event} source={score || {}} save={item => { save(item); setNotice('Demo score saved.') }} close={() => setEditing(false)} />}
    {writable && fixture.scoreHistory?.length > 0 && <Card><h2>Score changes</h2>
      <ul className="detail-participants">{fixture.scoreHistory.map((update, index) => <li key={index}>{update.status} · {update.reason || 'Score updated'}</li>)}</ul>
    </Card>}
  </>
}

export function MatchCentre({ events, fixtures }) {
  const [sport, setSport] = useState('Cricket')
  const matches = fixtures.filter(item => item.sport === sport && events.some(event => event.slug === item.slug))
  return <div className="public-wrap public-section competition-page">
    <h1>Match centre</h1><div className="account-actions"><Link to="/fixtures">Fixtures</Link><Link to="/bracket">Knockout bracket</Link><Link to="/standings">League standings</Link><Link to="/statistics">Statistics</Link></div>
    <div className="sport-filters" role="group" aria-label="Match centre sports">
      {sports.map(([name]) => <Button key={name} secondary={sport !== name} aria-pressed={sport === name} onClick={() => setSport(name)}>{name}</Button>)}
    </div>
    {matches.length ? matches.map(fixture => {
      const event = events.find(item => item.slug === fixture.slug)
      return <div className="competition-page" key={fixture.id}>
        <div className="management-heading"><h2>{fixture.sides.join(' vs ')}</h2><div className="account-actions"><Badge>{fixture.status}</Badge><Link to={'/matches/' + fixture.id}>Match details</Link></div></div>
        <ScorePanel fixture={fixture} event={event} />
      </div>
    }) : <Card><EmptyState title="No matches for this sport">Choose another sport or browse the fixtures.</EmptyState></Card>}
  </div>
}
