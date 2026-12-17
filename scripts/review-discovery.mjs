import { chromium, expect } from '@playwright/test'
import { mkdir } from 'node:fs/promises'

const base = process.env.TOURNAPRO_REVIEW_URL || 'http://127.0.0.1:5173'
const output = 'review/phase-3'
await mkdir(output, { recursive: true })
const browser = await chromium.launch({ channel: 'msedge' })

try {
  for (const width of [1440, 768, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } })
    const failedAssets = []
    page.on('response', response => {
      if (response.url().startsWith(base) && response.status() >= 400) failedAssets.push(response.url())
    })

    async function review(name, heading) {
      await expect(page.getByRole('heading', { name: heading, level: 1 })).toBeVisible()
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
      await page.screenshot({ path: output + '/' + name + '-' + width + '.png', fullPage: true, animations: 'disabled' })
      expect(failedAssets).toEqual([])
    }

    await page.goto(base)
    await review('landing', /Run every sport/)
    await expect(page.getByRole('img', { name: 'Floodlit multi-sport stadium at night' })).toBeVisible()
    await page.getByRole('link', { name: 'Cricket', exact: true }).click()
    await expect(page.getByRole('status')).toHaveText('1 tournament')
    await page.getByRole('button', { name: 'Clear filters' }).click()
    await review('discovery', 'Explore tournaments')
    await page.getByRole('button', { name: 'Next' }).click()
    await expect(page.getByText('Page 2 of 2')).toBeVisible()
    await page.getByRole('searchbox').fill('Metro')
    await page.getByRole('link', { name: 'Metro Premier T20 Cup', exact: true }).click()
    await review('tournament', 'Metro Premier T20 Cup')
    await page.getByRole('button', { name: 'Fixtures & results' }).click()
    await expect(page.getByRole('cell', { name: 'Northern Knights vs Coastal Titans' })).toBeVisible()

    await page.getByRole('link', { name: 'Sign in', exact: true }).click()
    await page.getByLabel('Email address').fill('player@example.com')
    await page.getByLabel('Password', { exact: true }).fill('demo-password')
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    await review('dashboard', 'Player / Participant dashboard')
    await expect(page.getByRole('heading', { name: 'Tournament overview' })).toBeVisible()
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await expect(page.locator('.player-dashboard')).toHaveCSS('animation-name', 'none')
    await page.getByRole('heading', { name: 'City Super League 2026' }).getByRole('link').click()
    await expect(page.getByRole('heading', { name: 'City Super League 2026', level: 1 })).toBeVisible()
    await expect(page.getByRole('table')).toBeVisible()
    await page.close()
    console.log('Phase 3 browser review passed at ' + width + 'px.')
  }
} finally {
  await browser.close()
}
