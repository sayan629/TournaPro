import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Badge, Card } from '../components'

export function TournamentBracket({ data }) {
  const rounds = [...new Set(data.items.map(item => item.round))].sort((a, b) => a - b)
  const [selected, setSelected] = useState(rounds[0])
  const columns = useRef({})
  const name = id => data.entries.find(entry => entry.id === id)?.label || 'Awaiting participant'
  const final = data.items.find(item => item.round === rounds.at(-1) && item.status === 'completed')
  function select(round) {
    setSelected(round)
    columns.current[round]?.scrollIntoView?.({ behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'nearest', inline: 'nearest' })
  }
  return <div className="premium-bracket">
    <nav className="bracket-round-nav" aria-label="Bracket rounds">{rounds.map(round =>
      <button key={round} type="button" aria-pressed={selected === round} onClick={() => select(round)}>Round {round}</button>)}</nav>
    <div className="bracket-scroll"><div className="premium-bracket-columns">{rounds.map(round =>
      <section key={round} ref={element => { columns.current[round] = element }}
        className={'premium-bracket-round' + (selected === round ? ' is-selected' : '')}>
        <h3>{round === rounds.at(-1) ? 'Final' : 'Round ' + round}</h3>
        <div className="premium-bracket-matches">{data.items.filter(item => item.round === round).map(item =>
          <Card key={item._id} className={'premium-match' + (item.next ? ' has-next' : '')}>
            <div className="premium-match-head"><Link to={'/matches/' + item._id}>Match {item.ordinal}</Link><Badge>{item.status}</Badge></div>
            <ul>{item.sides.map((side, index) => <li key={index} className={side && side === item.winner ? 'is-winner' : ''}>
              {name(side)}{side && side === item.winner && <span>Winner</span>}</li>)}</ul>
            {item.next && <button type="button" className="bracket-next" onClick={() => select(round + 1)}>
              Advances to match {data.items.find(next => next.key === item.next)?.ordinal || 'in next round'} →</button>}
          </Card>)}</div>
      </section>)}</div></div>
    {data.champion && final && <Card className="champion-panel"><span className="champion-symbol" aria-hidden="true">★</span>
      <div><Badge>Champion</Badge><h3>{name(data.champion)}</h3><p>Final · {final.sides.map(name).join(' vs ')}</p>
        <Link to={'/matches/' + final._id}>View final match</Link></div></Card>}
  </div>
}
