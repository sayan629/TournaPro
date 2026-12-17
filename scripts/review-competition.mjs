import { chromium, expect } from '@playwright/test'
import { mkdir } from 'node:fs/promises'

const base = process.env.TOURNAPRO_REVIEW_URL || 'http://127.0.0.1:5173'
const output = 'review/phase-5'
const sports = [
  ['Cricket', 'Innings scorecard', 'Northern Knights vs Coastal Titans'],
  ['Football', 'Match scoreboard', 'Eastside FC vs River City FC'],
  ['Badminton', 'Game-by-game score', 'Rhea Shah vs Anika Sen'],
  ['Basketball', 'Period box score', 'Capital Hoops vs Rising Suns'],
  ['Volleyball', 'Set-by-set scoreboard', 'Velocity Spikers vs Crestline VBC'],
  ['Esports', 'Series and map results', 'Vanguard Five vs Eclipse GG'],
]

await mkdir(output, { recursive: true })
const browser = await chromium.launch({ channel: 'msedge' })

async function review(page, width) {
  const link = name => page.getByRole('link', { name, exact: true })
  const button = name => page.getByRole('button', { name, exact: true })
  const label = name => page.getByLabel(name, { exact: true })
  const heading = name => page.getByRole('heading', { name, level: 1 })
  async function capture(name, title) {
    await expect(heading(title)).toBeVisible()
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    await page.screenshot({ path: output + '/' + name + '-' + width + '.png', fullPage: true, animations: 'disabled' })
  }
  async function signIn(email, role) {
    await label('Email address').fill(email)
    await label('Password').fill('demo-password')
    await page.getByRole('combobox', { name: /^Demo role/ }).selectOption(role)
    await button('Sign in').click()
  }
  async function accountNav(name) {
    if (width <= 700) await button('Menu').click()
    await page.getByRole('navigation', { name: 'Account navigation' }).getByRole('link', { name, exact: true }).click()
  }
  async function adminNav(name) {
    await page.getByRole('navigation', { name: 'Administration sections' }).getByRole('link', { name, exact: true }).click()
  }
  async function confirm(reason) {
    await label('Moderation reason').fill(reason)
    await button('Confirm action').click()
  }
  async function signOut() {
    if (width <= 700) await button('Menu').click()
    await button('Sign out').click()
  }

  await page.goto(base + '/matches')
  for (const [sport, board] of sports) {
    await button(sport).click()
    await expect(page.getByRole('heading', { name: board, exact: true }).first()).toBeVisible()
    await capture('scoreboard-' + sport.toLowerCase(), 'Match centre')
  }
  await link('Fixtures').click()
  await capture('fixtures', 'Fixture management')
  await label('Sport').selectOption('Cricket')
  await label('Group filter').selectOption('B')
  await expect(page.getByText('Deccan Royals vs Western Strikers', { exact: true })).toBeVisible()
  await expect(page.getByText('Northern Knights vs Coastal Titans', { exact: true })).toHaveCount(0)
  await expect(button('Schedule match')).toHaveCount(0)

  await page.getByRole('navigation', { name: 'Public navigation' }).getByRole('link', { name: 'Match centre', exact: true }).click()
  await link('Knockout bracket').click()
  await capture('bracket', 'Knockout bracket')
  if (width <= 700) {
    await button('Semi-finals').click()
    await expect(page.getByRole('heading', { name: 'Semi-finals' })).toBeVisible()
  }
  await page.getByRole('navigation', { name: 'Public navigation' }).getByRole('link', { name: 'Match centre', exact: true }).click()
  await link('League standings').click()
  await label('Standings tournament').selectOption('metro-premier-t20-cup')
  await label('Standings group').selectOption('A')
  await expect(page.getByRole('heading', { name: 'Group A' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Group B' })).toHaveCount(0)
  await capture('standings', 'League standings')
  await page.getByRole('navigation', { name: 'Public navigation' }).getByRole('link', { name: 'Match centre', exact: true }).click()
  await link('Statistics').click()
  await label('Statistics sport').selectOption('Basketball')
  await expect(page.getByText('Rebounds', { exact: true }).first()).toBeVisible()
  await capture('statistics', 'Statistics')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(page.locator('.competition-page')).toHaveCSS('animation-name', 'none')
  await page.emulateMedia({ reducedMotion: 'no-preference' })

  await link('Sign in').click()
  await signIn('organizer@example.com', 'organizer')
  await accountNav('Fixtures')
  await button('Schedule match').click()
  await label('Tournament').selectOption('metro-premier-t20-cup')
  await label('Participant 1').fill('Harbour XI')
  await label('Participant 2').fill('Seaside Warriors')
  await label('Date and time (venue time)').fill('2027-01-14T16:00')
  await capture('schedule-fixture', 'Fixture management')
  await button('Save fixture').click()
  await link('View match: Harbour XI vs Seaside Warriors').click()
  await button('Reschedule').click()
  await label('Date and time (venue time)').fill('2027-01-14T16:30')
  await label('Reschedule reason').fill('Allow extra warm-up time.')
  await button('Save reschedule').click()
  await expect(page.getByText(/Schedule note: Allow extra warm-up time/)).toBeVisible()
  await button('Cancel match').click()
  await label('Cancellation reason').fill('Demo venue unavailable.')
  await button('Confirm cancellation').click()
  await expect(page.getByRole('status').filter({ hasText: 'Match cancelled' })).toBeVisible()

  await page.getByRole('navigation', { name: 'Public navigation' }).getByRole('link', { name: 'Match centre', exact: true }).click()
  for (const [sport, , match] of sports) {
    await button(sport).click()
    const container = page.getByRole('heading', { name: match, exact: true }).locator('xpath=ancestor::div[contains(@class,"management-heading")]')
    await container.getByRole('link', { name: 'Match details' }).click()
    await button(sport === 'Basketball' ? 'Correct result' : 'Enter score').click()
    await capture('score-entry-' + sport.toLowerCase(), match)
    if (sport === 'Esports') {
      const secondMap = page.getByRole('group', { name: 'Map 2', exact: true })
      await secondMap.getByLabel('Vanguard Five rounds', { exact: true }).fill('13')
      await button('Publish result').click()
      await expect(page.getByText('Winner: Vanguard Five', { exact: true })).toBeVisible()
    } else {
      await button('Discard changes').click()
    }
    await page.getByRole('navigation', { name: 'Public navigation' }).getByRole('link', { name: 'Match centre', exact: true }).click()
  }
  await link('Knockout bracket').click()
  if (width <= 700) await button('Semi-finals').click()
  await button('Advance Vanguard Five').click()
  await button('Advance Orbit Squad').click()
  if (width <= 700) await button('Championship final').click()
  await button('Advance Vanguard Five').click()
  await expect(page.getByText('Champion: Vanguard Five', { exact: true })).toBeVisible()

  await link('Dashboard').click()
  await accountNav('Announcements')
  await label('Announcement tournament').selectOption('metro-premier-t20-cup')
  await label('Announcement title').fill('Demo captain briefing')
  await label('Message').fill('Captains should arrive 30 minutes before their scheduled fixture.')
  await button('Publish announcement').click()
  await capture('announcements', 'Tournament announcements')
  await link('Demo captain briefing').click()
  await capture('announcement-detail', 'Demo captain briefing')
  await link('Dashboard').click()
  await accountNav('Notifications')
  await capture('notifications', 'Notifications')
  await button('Mark all as read').click()
  await button('Unread only').click()
  await expect(page.getByRole('heading', { name: 'You’re all caught up' })).toBeVisible()
  await signOut()

  await signIn('admin@example.com', 'admin')
  await accountNav('Administration')
  await capture('admin-overview', 'Platform administration')
  await adminNav('Users')
  await capture('admin-users', 'User management')
  await button('Suspend player@example.com').click()
  await confirm('Demo suspension for review.')
  await button('Reactivate player@example.com').click()
  await confirm('Demo account cleared.')
  await adminNav('Tournaments')
  await capture('admin-tournaments', 'Tournament moderation')
  await button('Hide Winter Volleyball Open').click()
  await confirm('Demo venue review.')
  await expect(button('Restore Winter Volleyball Open')).toBeVisible()
  await adminNav('Reports')
  await capture('admin-reports', 'Moderation reports')
  await button('Resolve').first().click()
  await confirm('Verified the event details.')
  await label('Report status').selectOption('Resolved')
  await expect(page.getByText('Verified the event details.', { exact: false })).toBeVisible()
  await adminNav('Audit log')
  await label('Search audit log').fill('Demo venue review')
  await expect(page.getByRole('cell', { name: 'Demo venue review.' })).toBeVisible()
  await capture('admin-audit', 'Audit log')
  console.log('Phase 5 browser journeys passed at ' + width + 'px.')
}

try {
  for (const width of [1440, 768, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } })
    page.setDefaultTimeout(15000)
    await review(page, width)
    await page.close()
  }
} finally {
  await browser.close()
}
