import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

// iPhone Duo fold / unfold behaviour. Runs once, from the outer-display
// project, and resizes the viewport to simulate unfolding to the inner
// display (and back). Functional assertions only (no pixel baselines), so
// it's stable across browser versions.

const OUTER = { width: 466, height: 678 };
const INNER = { width: 669, height: 951 };

test.beforeEach(async ({ page }, testInfo) => {
  test.skip(
    testInfo.project.name !== 'chromium-duo-outer',
    'Duo fold tests run from the chromium-duo-outer project only',
  );
  // Same-origin only: keep RAWG enrichment and the news worker offline.
  await page.route('**/*', async (route) => {
    const host = new URL(route.request().url()).hostname;
    if (host === '127.0.0.1' || host === 'localhost') await route.continue();
    else await route.abort();
  });
  await page.goto('/');
  await page.waitForSelector('[data-flowkey="top50-Masterpiece"]');
});

const appWidth = (page: Page): Promise<number> =>
  page.evaluate(() => document.querySelector('#root > div')?.getBoundingClientRect().width ?? 0);

// Cards whose left edge is on screen in a shelf row.
const visibleShelfCards = (page: Page, flowKey: string): Promise<number> =>
  page.evaluate((key) => {
    const row = document.querySelector(`[data-flowkey="${key}"]`);
    if (!row) return 0;
    const inner = row.firstElementChild;
    if (!inner) return 0;
    return [...inner.children].filter((c) => c.getBoundingClientRect().left < window.innerWidth)
      .length;
  }, flowKey);

test('outer display keeps the phone column; unfolding fills the inner display', async ({
  page,
}) => {
  expect(await appWidth(page)).toBeLessThanOrEqual(448);

  await page.setViewportSize(INNER);
  await expect.poll(() => appWidth(page)).toBe(INNER.width);
  // The shelf fans out across the extra width instead of stopping at 448pt.
  await expect.poll(() => visibleShelfCards(page, 'top50-Masterpiece')).toBeGreaterThanOrEqual(6);

  await page.setViewportSize(OUTER);
  await expect.poll(() => appWidth(page)).toBeLessThanOrEqual(448);
});

test('folding and unfolding keeps the reader in place', async ({ page }) => {
  // Chromium has native CSS scroll anchoring, which would mask a broken
  // useFoldScrollAnchor; iOS Safari doesn't anchor, so turn it off here to
  // test the app's own behaviour.
  await page.addStyleTag({ content: '* { overflow-anchor: none !important; }' });
  await page.getByRole('button', { name: /^Played/ }).click();
  await page.evaluate(() => {
    window.scrollTo(0, 2500);
  });

  // The Played row that sits under the top of the screen before resizing.
  const anchorTitle = await page.evaluate(() => {
    const el = document.elementFromPoint(window.innerWidth * 0.25, 96);
    return el?.closest('button')?.textContent ?? null;
  });
  expect(anchorTitle).toBeTruthy();
  const anchor = page.getByRole('button', { name: anchorTitle ?? '', exact: true });
  const topBefore = (await anchor.boundingBox())?.y ?? 0;

  for (const size of [INNER, OUTER]) {
    await page.setViewportSize(size);
    // Played reflows (one column ↔ two), yet the same row stays put.
    await expect
      .poll(async () => Math.abs(((await anchor.boundingBox())?.y ?? -999) - topBefore))
      .toBeLessThan(48);
  }
});
