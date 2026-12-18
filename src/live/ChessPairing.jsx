import { useState } from 'react'
import { Button } from '../components'
import { useResource } from './useResource'
import { Resource } from './resource'

export function ChessPairing({ match, event, token, busy, save }) {
  const [selection, setSelection] = useState('')
  const [side, setSide] = useState('0')
  const result = useResource('/tournaments/' + event._id + '/fixtures?round=' + match.round + '&limit=100', token)
  return <Resource result={result}>{data => {
    const options = data.items.filter(item => item._id !== match._id && item.status === 'scheduled' &&
      !item.scheduledAt && item.sides.length === 2 && item.sides.every(Boolean)).flatMap(item =>
      item.sides.map((id, index) => ({ value: item._id + ':' + index,
        label: (data.entries.find(entry => entry.id === id)?.label || 'Player') + ' · match ' + item.ordinal })))
    return options.length ? <form className="account-form" onSubmit={e => {
      e.preventDefault()
      const [otherMatchId, otherSide] = selection.split(':')
      save({ otherMatchId, side: Number(side), otherSide: Number(otherSide) })
    }}>
      <h3>Change pairing</h3>
      <label className="field">Player to swap<select value={side} onChange={e => setSide(e.target.value)}>
        <option value="0">White</option><option value="1">Black</option></select></label>
      <label className="field">Swap with<select required value={selection} onChange={e => setSelection(e.target.value)}>
        <option value="">Choose a player</option>{options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select></label>
      <Button disabled={busy || !selection}>Save pairing</Button>
    </form> : <p>No other unscheduled match is available for a swap.</p>
  }}</Resource>
}
