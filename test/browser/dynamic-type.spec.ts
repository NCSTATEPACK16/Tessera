/**
 * Dynamic Type (§C Track 3): the seven `--text-N` tokens moved from px to
 * rem, so text actually grows with the browser's root font size rather than
 * staying fixed. This is the one place that growth is verified — a token
 * migration with no test would silently regress the moment someone reaches
 * back for a `text-[13px]` arbitrary value out of habit.
 */

import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { BoardPage, chooseFirstCuratedPhoto, reachPicker } from './board-page';

async function horizontalOverflowIssues(page: Page, rootSelector?: string): Promise<string[]> {
  return page.evaluate((sel) => {
    const root = sel ? document.querySelector(sel) : document.documentElement;
    if (!root) return [`<root not found: ${sel}>`];
    const bad: string[] = [];
    if (root.scrollWidth > root.clientWidth + 1) {
      bad.push(`root(${root.tagName}): ${root.scrollWidth} > ${root.clientWidth}`);
    }
    const rootRect = root.getBoundingClientRect();
    const isScrollableX = (el: Element): boolean => {
      const ox = getComputedStyle(el).overflowX;
      return ox === 'auto' || ox === 'scroll';
    };
    const insideScrollableX = (el: Element): boolean => {
      let cur = el.parentElement;
      while (cur && cur !== root) {
        if (isScrollableX(cur)) return true;
        cur = cur.parentElement;
      }
      return false;
    };

    for (const el of root.querySelectorAll('*')) {
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      // The aria-live announcer is visually hidden by clipping, on purpose.
      if (el.closest('.sr-only')) continue;
      if (isScrollableX(el) || insideScrollableX(el)) continue;
      const cls = el.className?.toString() || el.tagName;
      if (el.scrollWidth > el.clientWidth + 1) {
        const overflow = getComputedStyle(el).overflowX;
        if (overflow !== 'visible' || el.matches('button, [role="button"], input, select, textarea, h1, h2, h3, label')) {
          bad.push(`scrollWidth(${el.tagName}.${cls.slice(0, 40)}): ${el.scrollWidth} > ${el.clientWidth}`);
        }
      }
      if (
        el.matches('button, [role="button"], a[href], input, select, textarea') &&
        rootRect.width > 0 &&
        (rect.right > rootRect.right + 1 || rect.left < rootRect.left - 1)
      ) {
        const label = el.getAttribute('aria-label') || el.textContent?.trim().slice(0, 30) || el.tagName;
        bad.push(`clippedControl(${label}): [${rect.left.toFixed(1)}, ${rect.right.toFixed(1)}] outside [${rootRect.left.toFixed(1)}, ${rootRect.right.toFixed(1)}]`);
      }
    }
    return bad;
  }, rootSelector);
}

test('the text tokens actually scale with the root font size', async ({ page }) => {
  const board = await BoardPage.open(page);
  void board;

  const at16 = await page.evaluate(
    () => getComputedStyle(document.documentElement).getPropertyValue('--text-3'),
  );

  await page.evaluate(() => {
    document.documentElement.style.fontSize = '32px'; // 200% of the 16px root
  });

  const fontSizeAt200 = await page.evaluate(() => {
    const probe = document.createElement('div');
    probe.className = 'text-3';
    document.body.appendChild(probe);
    const size = parseFloat(getComputedStyle(probe).fontSize);
    probe.remove();
    return size;
  });

  // 1.0625rem (17px) at a 32px root is 34px — double the 17px it would be at
  // the default root, proving the token is relative, not a fixed pixel value.
  expect(at16.trim()).toBe('1.0625rem');
  expect(fontSizeAt200).toBeCloseTo(34, 0);
});

test('nothing clips or overflows horizontally at 200% text zoom on Today', async ({ page }) => {
  await page.goto('/', { waitUntil: 'load' });
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const request = indexedDB.deleteDatabase('tessera');
        request.onsuccess = () => resolve();
        request.onerror = () => resolve();
        request.onblocked = () => resolve();
      }),
  );
  await page.reload({ waitUntil: 'load' });
  await reachPicker(page);
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Today’s puzzle' })).toBeVisible();

  await page.evaluate(() => {
    document.documentElement.style.fontSize = '32px';
  });

  expect(await horizontalOverflowIssues(page)).toEqual([]);
});

test('nothing clips or overflows horizontally at 200% text zoom on Setup', async ({ page }) => {
  await page.goto('/', { waitUntil: 'load' });
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const request = indexedDB.deleteDatabase('tessera');
        request.onsuccess = () => resolve();
        request.onerror = () => resolve();
        request.onblocked = () => resolve();
      }),
  );
  await page.reload({ waitUntil: 'load' });
  await reachPicker(page);
  await chooseFirstCuratedPhoto(page);

  await page.evaluate(() => {
    document.documentElement.style.fontSize = '32px';
  });

  expect(await horizontalOverflowIssues(page)).toEqual([]);
});

test('nothing clips or overflows horizontally at 200% text zoom on Play', async ({ page }) => {
  const board = await BoardPage.open(page);
  void board;

  await page.evaluate(() => {
    document.documentElement.style.fontSize = '32px';
  });

  expect(await horizontalOverflowIssues(page)).toEqual([]);
});

test('nothing clips at 200% text zoom on the pause sheet', async ({ page }) => {
  const board = await BoardPage.open(page);
  void board;

  await page.evaluate(() => {
    document.documentElement.style.fontSize = '32px';
  });
  await page.getByLabel('Pause').click();
  await expect(page.getByRole('dialog', { name: 'Paused' })).toBeVisible();

  expect(await horizontalOverflowIssues(page, '[role="dialog"]')).toEqual([]);
});

test('an axe scan of the paused board finds no target-size or scrollable-content violations at 200%', async ({
  page,
}) => {
  const board = await BoardPage.open(page);
  void board;

  await page.evaluate(() => {
    document.documentElement.style.fontSize = '32px';
  });
  await page.getByLabel('Pause').click();

  const results = await new AxeBuilder({ page }).analyze();
  const relevant = results.violations.filter((v) =>
    ['target-size', 'scrollable-region-focusable'].includes(v.id),
  );
  expect(relevant).toEqual([]);
});
