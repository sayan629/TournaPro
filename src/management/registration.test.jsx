import { afterEach, expect, test } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import App from '../App'
import { approvedCount, duplicateEntry, registrationIssue } from './registrationData'
import { managedSeed } from './tournamentData'

afterEach(cleanup)

function signIn(email, role) {
  fireEvent.change(screen.getByLabelText('Email address'), { target: { value: email } })
  fireEvent.change(screen.getByLabelText('Password', { exact: true }), { target: { value: 'demo-password' } })
  fireEvent.change(screen.getByLabelText('Demo role'), { target: { value: role } })
  fireEvent.click(screen.getByRole('button', { name: 'Sign in', exact: true }))
}

test('team registration reaches organizer review and approval appears for the manager', () => {
  window.history.replaceState({}, '', '/tournaments/metro-premier-t20-cup')
  render(<App />)
  fireEvent.click(screen.getByRole('link', { name: 'Sign in to register' }))
  signIn('manager@example.com', 'manager')
  expect(screen.getByRole('heading', { name: 'Register for Metro Premier T20 Cup' })).toBeInTheDocument()
  fireEvent.change(screen.getByLabelText('Team', { exact: true }), { target: { value: 'northern-knights' } })
  fireEvent.click(screen.getByRole('checkbox'))
  fireEvent.click(screen.getByRole('button', { name: 'Submit registration' }))
  expect(screen.getByRole('heading', { name: 'My registrations' })).toBeInTheDocument()
  expect(screen.getByText('Pending', { exact: true })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Sign out' }))
  signIn('organizer@example.com', 'organizer')
  fireEvent.click(screen.getByRole('link', { name: 'Organizer', exact: true }))
  fireEvent.click(screen.getByRole('link', { name: 'Manage Metro Premier T20 Cup' }))
  fireEvent.click(screen.getByRole('link', { name: 'Review registrations' }))
  const teamCard = screen.getByRole('heading', { name: 'Northern Knights' }).closest('section')
  fireEvent.click(within(teamCard).getByRole('button', { name: 'Inspect roster' }))
  expect(within(teamCard).getByRole('cell', { name: 'Opening batter' })).toBeInTheDocument()
  fireEvent.click(within(teamCard).getByRole('button', { name: 'Approve', exact: true }))
  expect(screen.getByRole('button', { name: 'Approved (1)' })).toBeInTheDocument()
  const seededCard = screen.getByRole('heading', { name: 'Harbour Chargers' }).closest('section')
  fireEvent.click(within(seededCard).getByRole('button', { name: 'Reject', exact: true }))
  fireEvent.change(within(seededCard).getByLabelText('Rejection reason'), { target: { value: 'Roster requires review' } })
  fireEvent.click(within(seededCard).getByRole('button', { name: 'Confirm rejection' }))
  expect(screen.getByRole('button', { name: 'Rejected (1)' })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Sign out' }))
  signIn('manager@example.com', 'manager')
  fireEvent.click(screen.getByRole('link', { name: 'My registrations' }))
  expect(screen.getByText('Approved', { exact: true })).toBeInTheDocument()
})

test('registration rules account for dates, approved capacity and pair duplicates', () => {
  const [event] = managedSeed
  expect(registrationIssue(event)).toBe('')
  expect(registrationIssue({ ...event, status: 'Completed' })).toMatch(/not accepting/)
  expect(registrationIssue({ ...event, opens: '2027-01-01' })).toMatch(/window/)
  const entry = { slug: event.slug, type: 'Pair', owner: 'a@example.com', partnerEmail: 'b@example.com' }
  const registrations = [{ ...entry, status: 'Approved' }]
  expect(approvedCount(event, registrations)).toBe(event.participants.length + 1)
  expect(duplicateEntry(registrations, { ...entry, owner: 'b@example.com', partnerEmail: 'c@example.com' })).toBe(true)
})
