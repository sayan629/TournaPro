import { afterEach, expect, test } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import App from '../App'
import { configDefaults, configurationIssue, draftDefaults, sportSettings } from './tournamentData'

afterEach(cleanup)

function fill(label, value) {
  fireEvent.change(screen.getByLabelText(label, { exact: true }), { target: { value } })
}

test('all seven sports have configuration defaults and legal entry types', () => {
  expect(Object.keys(sportSettings)).toHaveLength(7)
  for (const [sport, settings] of Object.entries(sportSettings)) {
    const event = { ...draftDefaults, sport, entryType: settings.types[0], config: configDefaults(sport) }
    expect(configurationIssue(event, 1)).toBe('')
    expect(configurationIssue(event, 2)).toBe('')
  }
  expect(configurationIssue({ ...draftDefaults, closes: '2026-12-01' }, 2)).toMatch(/open/)
  expect(configurationIssue({ ...draftDefaults, venue: 'Court', location: 'Pune', end: '2027-01-01' }, 3)).toMatch(/end date/)
})

test('organizer can save a sport-aware draft, publish it, and open its public page', () => {
  window.history.replaceState({}, '', '/login')
  render(<App />)
  fill('Email address', 'organizer@example.com')
  fill('Password', 'demo-password')
  fill('Demo role', 'organizer')
  fireEvent.click(screen.getByRole('button', { name: 'Sign in', exact: true }))
  fireEvent.click(screen.getByRole('link', { name: 'Organizer', exact: true }))
  fireEvent.click(screen.getByRole('link', { name: 'Create tournament' }))
  fill('Tournament name', 'City Doubles Open')
  fill('Sport', 'Badminton')
  fill('Tournament description', 'A demo tournament for doubles pairs.')
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
  fill('Participation type', 'Pair')
  expect(screen.getByLabelText('Games per match')).toHaveValue('Best of 3')
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
  fill('City or online region', 'Pune')
  fill('Venue or online platform', 'Central Badminton Centre')
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
  fireEvent.click(screen.getByRole('button', { name: 'Save draft' }))
  expect(screen.getByRole('link', { name: 'Edit draft' })).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: 'View public page' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Publish tournament' }))
  fireEvent.click(screen.getByRole('button', { name: 'Confirm', exact: true }))
  fireEvent.click(screen.getByRole('link', { name: 'View public page' }))
  expect(screen.getByRole('heading', { name: 'City Doubles Open', level: 1 })).toBeInTheDocument()
})
