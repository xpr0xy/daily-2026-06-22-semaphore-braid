import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const url = 'http://127.0.0.1:5173';
const browser = await chromium.launch();
const results = [];

async function check(name, viewport, capture = false) {
  const page = await browser.newPage({ viewport });
  const messages = [];
  const errors = [];
  page.on('console', msg => {
    if (msg.type() === 'error') messages.push(msg.text());
  });
  page.on('pageerror', err => errors.push(err.message));
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForTimeout(3600);
  const metrics = await page.evaluate(() => {
    const controls = [...document.querySelectorAll('button, input')].map((el) => {
      const r = el.getBoundingClientRect();
      return { tag: el.tagName, w: r.width, h: r.height, text: el instanceof HTMLButtonElement ? el.textContent : el.getAttribute('aria-label') || el.id };
    });
    const body = document.body;
    return {
      scrollWidth: body.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      controls,
      activeBefore: document.activeElement?.tagName,
      canvasPixels: (() => {
        const canvas = document.querySelector('canvas');
        return canvas ? { w: canvas.width, h: canvas.height } : null;
      })()
    };
  });
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  const focusVisible = await page.evaluate(() => document.activeElement?.matches(':focus-visible') ?? false);
  if (capture) {
    mkdirSync('captures', { recursive: true });
    await page.screenshot({ path: 'captures/hero.png', fullPage: false });
  }
  await page.close();
  results.push({ name, viewport, consoleErrors: messages, pageErrors: errors, metrics, focusVisible });
}

await check('desktop', { width: 1600, height: 900 }, true);
await check('mobile', { width: 375, height: 812 }, false);
await browser.close();
console.log(JSON.stringify(results, null, 2));
