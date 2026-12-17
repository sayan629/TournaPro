import { afterEach, expect, test } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import App from '../App'
import { demoFixtures, fixtureIssue } from './fixtureData'

afterEach(cleanup)

test('fixture conflicts and dates are validated while cancelled fixtures release their slot', () => {
  const match = { ...demoFixtures[0], id: 'other' }
  const event = { start: '2027-01-14', end: '2027-02-02' }
  expect(fixtureIssue(match, demoFixtures, event)).toMatch(/already has a fixture/)
  expect(fixtureIssue(match, [{ ...demoFixtures[0], status: 'Cancelled' }], event)).toBe('')
  expect(fixtureIssue({ ...match, start: '2028-01-14T19:30' }, [], event)).toMatch(/tournament dates/)
})

test('fixture filters combine and a spectator cannot modify a match', () => {
  window.history.replaceState({}, '', '/fixtures')
  render(<App />)
  fireEvent.change(screen.getByLabelText('Sport'), { target: { value: 'Cricket' } })
  fireEvent.change(screen.getByLabelText('Group filter'), { target: { value: 'B' } })
  expect(screen.queryByText('Northern Knights vs Coastal Titans')).toBeNull()
  fireEvent.click(screen.getByRole('link', { name: 'View match: Deccan Royals vs Western Strikers' }))
  expect(screen.getByRole('heading', { name: 'Deccan Royals vs Western Strikers' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Reschedule' })).toBeNull()
})
