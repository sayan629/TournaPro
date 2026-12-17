import { afterEach, test, expect } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import App from '../App'

afterEach(cleanup)

function open(path) {
  window.history.replaceState({}, '', path)
  render(<App />)
}

test('combines URL sport, search, status, location and date filters', () => {
  open('/tournaments?sport=Badminton')
  expect(screen.getByRole('status')).toHaveTextContent('2 tournaments')
  fireEvent.change(screen.getByLabelText('Location'), { target: { value: 'Delhi' } })
  fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'Registration open' } })
  expect(screen.getByRole('link', { name: 'Shuttle Doubles Cup' })).toBeInTheDocument()
  fireEvent.change(screen.getByLabelText('On or after'), { target: { value: '2027-03-07' } })
  expect(screen.getByRole('heading', { name: 'No tournaments match' })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'valorant' } })
  expect(screen.getByRole('status')).toHaveTextContent('1 tournament')
  expect(screen.getByRole('link', { name: 'Valorant Spike Series' })).toBeInTheDocument()
})

test('paginates the catalog and opens a shareable public detail route', () => {
  open('/tournaments')
  fireEvent.click(screen.getByRole('button', { name: 'Next' }))
  expect(screen.getByText('Page 2 of 2')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('link', { name: 'Shuttle Doubles Cup' }))
  expect(screen.getByRole('heading', { name: 'Shuttle Doubles Cup', level: 1 })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Participants' }))
  expect(screen.getByRole('heading', { name: 'No participants listed' })).toBeInTheDocument()
})
