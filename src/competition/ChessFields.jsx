import { useState } from 'react'

export function ChessFields({ sides, score = {}, knockout = false }) {
  const [result, setResult] = useState(score.result || 'white')
  return <fieldset><legend>Chess result</legend>
    <label className="field">Result<select name="result" value={result} onChange={event => setResult(event.target.value)}>
      <option value="white">White wins · {sides[0]}</option>
      <option value="black">Black wins · {sides[1]}</option>
      <option value="draw">Draw</option><option value="forfeit">Walkover / forfeit</option>
    </select></label>
    {result === 'forfeit' && <label className="field">Forfeiting player<select name="forfeitSide" defaultValue={score.forfeitSide || 'white'}>
      <option value="white">White · {sides[0]}</option><option value="black">Black · {sides[1]}</option>
    </select></label>}
    {result === 'draw' && knockout && <label className="field">Advances after tiebreak<select name="tiebreakWinner" defaultValue={score.tiebreakWinner || ''} required>
      <option value="">Select winner</option><option value="white">White · {sides[0]}</option><option value="black">Black · {sides[1]}</option>
    </select></label>}
  </fieldset>
}

