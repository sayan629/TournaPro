import { chromium, expect } from '@playwright/test'
import { mkdir } from 'node:fs/promises'

const base = process.env.TOURNAPRO_REVIEW_URL || 'http://127.0.0.1:5173'
const output = 'review/phase-2'
await mkdir(output, { recursive: true })
const browser = await chromium.launch({ channel: 'msedge' })

try {
  for (const width of [1440, 768, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } })
    async function review(name) {
      await expect(page.locator('h1')).toBeVisible()
      await page.locator('h1').evaluate(() => document.fonts.ready)
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
      await page.screenshot({ path: output + '/' + name + '-' + width + '.png', fullPage: true, animations: 'disabled' })
    }

    for (const path of ['login', 'register', 'forgot-password']) {
      await page.goto(base + '/' + path)
      await review(path)
    }
    await page.getByLabel('Email address').fill('demo@example.com')
    await page.getByRole('button', { name: 'Send reset link' }).click()
    await expect(page.getByRole('status')).toContainText('No email was sent')
    await page.getByRole('link', { name: 'Open demo reset form' }).click()
    await review('reset-password')
    await page.getByLabel('Password', { exact: true }).fill('demo-password')
    await page.getByLabel('Confirm password').fill('demo-password')
    await page.getByRole('button', { name: 'Reset password', exact: true }).click()
    await expect(page.getByRole('status')).toContainText('reset complete')

    await page.goto(base + '/login')
    await page.getByLabel('Email address').fill('demo@example.com')
    await page.getByLabel('Password', { exact: true }).fill('demo-password')
    await page.getByRole('button', { name: 'Show', exact: true }).click()
    await expect(page.locator('#password')).toHaveAttribute('type', 'text')
    await page.getByLabel('Demo role').selectOption('admin')
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Platform Administrator dashboard' })).toBeVisible()
    if (width === 390) await page.getByRole('button', { name: 'Menu' }).click()
    await expect(page.getByRole('link', { name: 'Administration', exact: true })).toBeVisible()
    await page.getByRole('link', { name: 'My profile' }).click()
    await review('profile')
    await page.getByRole('link', { name: 'Edit profile' }).click()
    await review('edit-profile')
    await page.locator('#avatar').setInputFiles('src/assets/hero.png')
    await expect(page.getByRole('img', { name: 'Avatar preview' })).toBeVisible()
    await page.getByLabel('Full name').fill('Taylor Lee')
    await page.getByRole('button', { name: 'Save profile' }).click()
    await expect(page.getByRole('heading', { name: 'Taylor Lee' })).toBeVisible()
    await expect(page.getByRole('status')).toContainText('Profile saved')
    await page.getByRole('button', { name: 'Dismiss' }).click()
    if (width === 390) await page.getByRole('button', { name: 'Menu' }).click()
    await page.getByRole('link', { name: 'Settings', exact: true }).click()
    await review('settings')
    await page.getByRole('checkbox', { name: 'Show tournament updates' }).check()
    await page.getByRole('button', { name: 'Save preferences' }).click()
    await expect(page.getByRole('status')).toContainText('Preferences saved')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await expect(page.locator('.account-page')).toHaveCSS('animation-name', 'none')
    if (width === 390) await page.getByRole('button', { name: 'Menu' }).click()
    await page.getByRole('button', { name: 'Sign out' }).click()
    await expect(page.getByRole('heading', { name: 'Sign in to TournaPro' })).toBeVisible()
    console.log('Phase 2 review and account flow passed at ' + width + 'px.')
    await page.close()
  }
} finally {
  await browser.close()
}
