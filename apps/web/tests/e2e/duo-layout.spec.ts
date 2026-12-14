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

// Cards whose left edge is inside the shelf row's visible box (the row
// clips its overflow, so cards past its right edge aren't seen).
const visibleShelfCards = (page: Page, flowKey: string): Promise<number> =>
  page.evaluate((key) => {
    const row = document.querySelector(`[data-flowkey="${key}"]`);
    if (!row) return 0;
    const inner = row.firstElementChild;
    if (!inner) return 0;
    const right = Math.min(row.getBoundingClientRect().right, window.innerWidth);
    return [...inner.children].filter((c) => c.getBoundingClientRect().left < right).length;
  }, flowKey);

const spotlightTitle = (page: Page): Promise<string | null> =>
  page.locator('aside[aria-label="Spotlight"] h2').textContent({ timeout: 2000 });

// Spotlight title once it has stopped changing for 500ms.
async function settledSpotlightTitle(page: Page): Promise<string | null> {
  let prev = await spotlightTitle(page);
  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(500);
    const cur = await spotlightTitle(page);
    if (cur === prev) return cur;
    prev = cur;
  }
  throw new Error('spotlight never settled');
}

// Right edge of a shelf row, in viewport px.
const shelfRight = (page: Page, flowKey: string): Promise<number> =>
  page.evaluate(
    (key) => document.querySelector(`[data-flowkey="${key}"]`)?.getBoundingClientRect().right ?? 0,
    flowKey,
  );

test('outer display runs shelves to the screen edge; unfolding fills the inner display', async ({
  page,
}) => {
  // Edge to edge on the 466pt outer display, not the 448pt phone column.
  expect(await appWidth(page)).toBe(OUTER.width);
  expect(await shelfRight(page, 'top50-Masterpiece')).toBe(OUTER.width);

  await page.setViewportSize(INNER);
  await expect.poll(() => appWidth(page)).toBe(INNER.width);
  // Shelves share the screen with the spotlight...
  await expect(page.getByRole('complementary', { name: 'Spotlight' })).toBeVisible();
  await expect.poll(() => visibleShelfCards(page, 'top50-Masterpiece')).toBeGreaterThanOrEqual(4);
  // ...and fan out across the full width once it's hidden.
  await page.getByRole('button', { name: 'Hide spotlight' }).click();
  await expect.poll(() => visibleShelfCards(page, 'top50-Masterpiece')).toBeGreaterThanOrEqual(6);
  await page.getByRole('button', { name: 'Show spotlight' }).click();

  await page.setViewportSize(OUTER);
  await expect.poll(() => appWidth(page)).toBe(OUTER.width);
});

test('a side status column (folded Duo) pads the header, not the shelves', async ({ page }) => {
  // The folded Duo shows its clock / Wi-Fi in a column down the right edge
  // and reports it as a right safe-area inset, even in portrait.
  const cdp = await page.context().newCDPSession(page);
  try {
    await cdp.send('Emulation.setSafeAreaInsetsOverride', {
      insets: { top: 0, left: 0, bottom: 0, right: 82 },
    });
  } catch {
    test.skip(true, 'this Chromium cannot emulate safe-area insets');
  }
  const right = (selector: string): Promise<number> =>
    page
      .locator(selector)
      .first()
      .evaluate((el) => el.getBoundingClientRect().right);
  await expect
    .poll(() => right('button[aria-label="Add game"]'))
    .toBeLessThanOrEqual(OUTER.width - 82);
  expect(await shelfRight(page, 'top50-Masterpiece')).toBe(OUTER.width);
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

test.describe('spotlight on the unfolded inner display', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize(INNER);
    await expect(page.getByRole('complementary', { name: 'Spotlight' })).toBeVisible();
  });

  test('starts on #1 and follows the shelf the user swipes', async ({ page }) => {
    await expect.poll(() => spotlightTitle(page)).toBe('God of War: Ragnarok');

    const row = page.locator('[data-flowkey="top50-Amazing"]');
    const firstAmazing = await row.locator('h3, .serif').first().textContent();
    // A plain scroll, with no touch event first (iOS Safari can't be relied
    // on for those), moves the spotlight.
    await row.evaluate((el) => {
      el.style.scrollBehavior = 'auto';
      el.scrollLeft = 176 * 2;
    });
    await expect.poll(() => spotlightTitle(page)).not.toBe('God of War: Ragnarok');
    expect(await spotlightTitle(page)).not.toBe(firstAmazing);

    // A scroll the app makes itself (restoring a row's position, which marks
    // the row the way restoreShelfScroll does): spotlight stays where it is.
    // Read the baseline only once the swiped shelf has finished snapping,
    // or a late snap onto the next card looks like a spurious change.
    const before = await settledSpotlightTitle(page);
    await page.locator('[data-flowkey="top50-Masterpiece"]').evaluate((el) => {
      el.style.scrollBehavior = 'auto';
      el.dataset.ignoreScrollUntil = String(performance.now() + 1000);
      el.scrollLeft = 176 * 4;
    });
    await page.waitForTimeout(300);
    expect(await spotlightTitle(page)).toBe(before);
  });

  test('a real touch swipe on a shelf moves the spotlight to its front card', async ({ page }) => {
    await expect.poll(() => spotlightTitle(page)).toBe('God of War: Ragnarok');
    const row = page.locator('[data-flowkey="top50-Amazing"]');
    const box = await row.boundingBox();
    if (!box) throw new Error('no shelf');
    // Drive a finger drag through the browser's own touch pipeline (as on
    // the phone), not synthetic DOM events.
    const cdp = await page.context().newCDPSession(page);
    const y = box.y + box.height / 2;
    let x = box.x + 380;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let i = 0; i < 20; i++) {
      x -= 15;
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] });
      await page.waitForTimeout(16);
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });

    const front = await row.evaluate((el) => {
      const i = Math.round(el.scrollLeft / 176);
      return el.firstElementChild?.children[i]?.querySelector('.serif')?.textContent ?? null;
    });
    expect(front).not.toBeNull();
    await expect.poll(() => settledSpotlightTitle(page)).toBe(front);
  });

  test('a tapped shelf card or Played row shows in the spotlight, not a new screen', async ({
    page,
  }) => {
    const card = page.locator('[data-flowkey="top50-Masterpiece"] .serif', {
      hasText: /^God of War$/,
    });
    await card.click();
    await expect.poll(() => spotlightTitle(page)).toBe('God of War');
    // Still in the library (the detail screen has a Back button).
    await expect(page.getByRole('button', { name: 'Back', exact: true })).toHaveCount(0);

    await page.getByRole('button', { name: /^Played/ }).click();
    const row = page.locator('button:has-text("Deathloop")').first();
    await row.click();
    await expect.poll(() => spotlightTitle(page)).toBe('Deathloop');
    await expect(row).toHaveAttribute('aria-current', 'true');
    await expect(page.getByRole('button', { name: 'Back', exact: true })).toHaveCount(0);
  });

  test('editing in the panel updates the score live and saves', async ({ page }) => {
    const panel = page.getByRole('complementary', { name: 'Spotlight' });
    await expect.poll(() => spotlightTitle(page)).toBe('God of War: Ragnarok');
    await panel.getByRole('button', { name: 'Edit', exact: true }).click();

    const live = panel.getByLabel('Live score');
    await expect(live).toHaveText('100');
    await panel.locator('input[type=range]').first().fill('4');
    await expect(live).toHaveText('94');

    await panel.getByRole('button', { name: 'Save' }).click();
    await expect(panel.getByRole('button', { name: 'Edit', exact: true })).toBeVisible();
    await expect(panel.getByText('94', { exact: true }).first()).toBeVisible();
  });

  test('switching games with unsaved edits asks first', async ({ page }) => {
    const panel = page.getByRole('complementary', { name: 'Spotlight' });
    await panel.getByRole('button', { name: 'Edit', exact: true }).click();
    await panel.locator('input[type=range]').first().fill('2');

    // Shelf swipes don't move a panel that's mid-edit...
    const amazing = page.locator('[data-flowkey="top50-Amazing"]');
    await amazing.dispatchEvent('touchstart');
    await amazing.evaluate((el) => {
      el.style.scrollBehavior = 'auto';
      el.scrollLeft = 176 * 2;
    });
    await page.waitForTimeout(400);
    await expect(panel.getByText('Editing')).toBeVisible();

    // ...and a tap on another game asks before discarding.
    await page
      .locator('[data-flowkey="top50-Masterpiece"] .serif', { hasText: /^God of War$/ })
      .click();
    await expect(panel.getByText(/Discard changes to/)).toBeVisible();
    await panel.getByRole('button', { name: 'Keep editing' }).click();
    await expect(panel.getByLabel('Live score')).toHaveText('92');

    await page
      .locator('[data-flowkey="top50-Masterpiece"] .serif', { hasText: /^God of War$/ })
      .click();
    await panel.getByRole('button', { name: 'Discard' }).click();
    await expect.poll(() => spotlightTitle(page)).toBe('God of War');
    // The discarded edit never reached the library.
    await expect(
      page.locator('[data-flowkey="top50-Masterpiece"]').getByText('100').first(),
    ).toBeVisible();
  });

  test('folding mid-edit carries the draft into the edit sheet', async ({ page }) => {
    const panel = page.getByRole('complementary', { name: 'Spotlight' });
    await panel.getByRole('button', { name: 'Edit', exact: true }).click();
    await panel.locator('textarea').fill('Draft from the inner screen');

    await page.setViewportSize(OUTER);
    const sheet = page.getByRole('dialog');
    await expect(sheet).toBeVisible();
    await expect(sheet.locator('textarea')).toHaveValue('Draft from the inner screen');
  });

  test('hiding the spotlight is remembered', async ({ page }) => {
    await page.getByRole('button', { name: 'Hide spotlight' }).click();
    await page.reload();
    await page.waitForSelector('[data-flowkey="top50-Masterpiece"]');
    await expect(page.getByRole('complementary', { name: 'Spotlight' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Show spotlight' }).click();
    await expect(page.getByRole('complementary', { name: 'Spotlight' })).toBeVisible();
  });

  test('Rumored opens the panel only for a tapped game', async ({ page }) => {
    const panel = page.getByRole('complementary', { name: 'Spotlight' });
    await page.getByRole('button', { name: /^Rumored/ }).click();
    await expect(panel).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Show spotlight' })).toHaveCount(0);

    const first = page.locator('[aria-current], [class*="text-[17px]"]').first();
    const title = (await first.textContent()) ?? '';
    await first.click();
    await expect.poll(() => spotlightTitle(page)).toBe(title);
    await expect(panel.getByRole('button', { name: 'Edit', exact: true })).toBeVisible();

    await panel.getByRole('button', { name: 'Close spotlight' }).click();
    await expect(panel).toHaveCount(0);
  });

  test('folding to the outer display hides the spotlight', async ({ page }) => {
    await page.setViewportSize(OUTER);
    await expect(page.getByRole('complementary', { name: 'Spotlight' })).toHaveCount(0);
    await expect.poll(() => appWidth(page)).toBe(OUTER.width);
  });
});
