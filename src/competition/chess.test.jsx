import { afterEach, expect, test } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { ChessFields } from './ChessFields'
import { chessPayload } from './chessResult'
import { evaluateScore } from './scoring'
import { configDefaults, configurationIssue, draftDefaults, formatsFor } from '../management/tournamentData'

afterEach(cleanup)

test('chess offers individual formats and validates Swiss rounds', () => {
  const event = { ...draftDefaults, sport: 'Chess', entryType: 'Individual', format: 'Swiss', config: configDefaults('Chess') }
  expect(formatsFor('Chess')).toEqual(['Single elimination', 'Round robin', 'Swiss'])
  expect(formatsFor('Football')).not.toContain('Swiss')
  expect(configurationIssue(event, 1)).toBe('')
  expect(configurationIssue({ ...event, capacity: 4 }, 1)).toMatch(/rounds/)
})

test('result entry captures forfeits and requires a knockout tiebreak for draws', () => {
  const { container } = render(<form><ChessFields sides={['Alice','Bob']} knockout /></form>)
  fireEvent.change(screen.getByLabelText('Result'), { target: { value: 'forfeit' } })
  fireEvent.change(screen.getByLabelText('Forfeiting player'), { target: { value: 'black' } })
  expect(chessPayload(new FormData(container.querySelector('form')))).toEqual({ result: 'forfeit', forfeitSide: 'black' })
  fireEvent.change(screen.getByLabelText('Result'), { target: { value: 'draw' } })
  fireEvent.change(screen.getByLabelText('Advances after tiebreak'), { target: { value: 'white' } })
  const payload = chessPayload(new FormData(container.querySelector('form')))
  expect(payload).toEqual({ result: 'draw', tiebreakWinner: 'white' })
  expect(evaluateScore(payload, { sport: 'Chess', format: 'Single elimination' }, {}, true).winner).toBe(0)
})
