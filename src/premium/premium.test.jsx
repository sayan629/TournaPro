import { ConfirmProvider } from './ConfirmProvider'
import { useConfirm } from './confirmContext'
import { afterEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Table } from '../components'
import { WorkspaceTools } from '../account/WorkspaceTools'
import { workspaceLinks } from '../account/workspaceLinks'
import { DataBars } from './Insights'
import { TournamentBracket } from './TournamentBracket'

afterEach(() => { cleanup(); vi.restoreAllMocks() })

test('table sorting applies to the current page', () => {
  render(<Table columns={['Player','Points']} rows={[['A', 12], ['B', 3]]} />)
  fireEvent.click(screen.getByRole('button', { name: 'Points' }))
  expect(screen.getAllByRole('row')[1]).toHaveTextContent('B')
  fireEvent.click(screen.getByRole('button', { name: 'Points' }))
  expect(screen.getByRole('columnheader', { name: 'Points' })).toHaveAttribute('aria-sort', 'descending')
})

test('chart selection exposes the selected count', () => {
  render(<DataBars title="Status" items={[{ label: 'Approved', value: 4 }, { label: 'Pending', value: 2 }]} />)
  fireEvent.click(screen.getByRole('button', { name: /Pending/ }))
  expect(screen.getByRole('status')).toHaveTextContent('Pending · 2')
})

test('command palette respects role navigation and filters pages', () => {
  vi.spyOn(HTMLDialogElement.prototype, 'showModal').mockImplementation(function () { this.setAttribute('open', '') })
  vi.spyOn(HTMLDialogElement.prototype, 'close').mockImplementation(function () { this.removeAttribute('open') })
  const links = workspaceLinks('player', false)
  render(<MemoryRouter><WorkspaceTools user={{ name: 'Player' }} links={links} /></MemoryRouter>)
  fireEvent.keyDown(document, { key: 'k', ctrlKey: true })
  const dialog = screen.getByRole('dialog', { name: 'Search and navigate' })
  fireEvent.change(within(dialog).getByRole('searchbox'), { target: { value: 'settings' } })
  expect(within(dialog).getByRole('link', { name: 'Settings' })).toBeInTheDocument()
  expect(within(dialog).queryByRole('link', { name: 'Administration' })).toBeNull()
  fireEvent.click(within(dialog).getByRole('button', { name: 'Close search' }))
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('bracket displays real advancement and champion data', () => {
  const data = { champion: 'a', entries: [{ id: 'a', label: 'Alice' }, { id: 'b', label: 'Bob' }],
    items: [{ _id: '1', key: 'K1', round: 1, ordinal: 1, sides: ['a','b'], status: 'completed', winner: 'a' }] }
  render(<MemoryRouter><TournamentBracket data={data} /></MemoryRouter>)
  expect(screen.getByText('Champion')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'View final match' })).toHaveAttribute('href', '/matches/1')
})

test('confirmation collects a reason and resolves cancellation', async () => {
  vi.spyOn(HTMLDialogElement.prototype, 'showModal').mockImplementation(function () { this.setAttribute('open', '') })
  vi.spyOn(HTMLDialogElement.prototype, 'close').mockImplementation(function () { this.removeAttribute('open') })
  const result = vi.fn()
  render(<ConfirmProvider><ConfirmExample onResult={result} /></ConfirmProvider>)
  fireEvent.click(screen.getByRole('button', { name: 'Request' }))
  fireEvent.change(screen.getByRole('textbox', { name: 'Reason' }), { target: { value: 'Schedule conflict' } })
  fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))
  await vi.waitFor(() => expect(result).toHaveBeenCalledWith('Schedule conflict'))
  fireEvent.click(screen.getByRole('button', { name: 'Request' }))
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
  await vi.waitFor(() => expect(result).toHaveBeenCalledWith(false))
})

function ConfirmExample({ onResult }) {
  const confirm = useConfirm()
  return <button onClick={async () => onResult(await confirm('Cancel match?', 'Reason'))}>Request</button>
}
