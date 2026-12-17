import { chromium } from '@playwright/test'
const browser = await chromium.launch({channel:'msedge',headless:true})
const page = await browser.newPage()
for (const width of [1440,768,390]) {
 await page.setViewportSize({width,height:1000})
 await page.goto('http://127.0.0.1:5173/workspace')
 await page.screenshot({path:`review/workspace-${width}.png`,fullPage:true})
 if(await page.evaluate(()=>document.documentElement.scrollWidth > innerWidth)) throw Error(`Overflow at ${width}`)
 if(width===390){await page.getByRole('button',{name:'Menu'}).click();await page.getByRole('link',{name:'Tournaments'}).click();await page.getByRole('heading',{name:/Tournaments/i,level:1}).waitFor()}
}
await browser.close()
console.log('Desktop, tablet, mobile: no overflow; mobile navigation passed.')
