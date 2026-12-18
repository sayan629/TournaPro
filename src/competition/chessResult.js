export function chessPayload(fields) {
  const result = fields.get('result')
  return { result, ...(result === 'forfeit' && { forfeitSide: fields.get('forfeitSide') }),
    ...(result === 'draw' && fields.get('tiebreakWinner') && { tiebreakWinner: fields.get('tiebreakWinner') }) }
}
