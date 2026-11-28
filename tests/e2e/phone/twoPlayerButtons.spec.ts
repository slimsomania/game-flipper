import { expect, test } from '@playwright/test';
import { HOW_TO_LAYOUT } from '../../../src/game/view/howToLayout';
import { howToTexts } from '../../../src/game/view/howToText';
import { TITLE_LAYOUT } from '../../../src/game/view/titleLayout';
import { fsCalls, stubFullscreen } from '../fullscreenHelpers';
import { gameState, openTitle, settleInput } from '../helpers';
import { gamePoint } from '../mouseHelpers';

// F063 on a phone: a tap on 2 Players starts a duel and asks for fullscreen; the Title's texts are
// readable and clear of each other; the card with the two-player line fits.

test('a tap on 2 Players starts a duel and asks for fullscreen', async ({ page }) => {
  await stubFullscreen(page, 'ok');
  const errors = await openTitle(page, '?seed=7');
  const at = await gamePoint(page, TITLE_LAYOUT.twoPlayers.x, TITLE_LAYOUT.twoPlayers.y);
  await page.touchscreen.tap(at.x, at.y);
  await page.waitForFunction(() => window.__FLIPPER__!.state() !== null);
  await settleInput(page);
  expect(await gameState(page)).toMatchObject({ players: 2, throwNumber: 1 });
  expect(await fsCalls(page)).toEqual({ req: 1, exit: 0 });
  expect(errors).toEqual([]);
});

test('every Title text is at least 24 game px tall and overlaps nothing', async ({ page }) => {
  await openTitle(page, '?seed=7');
  const boxes = await page.evaluate(() => window.__FLIPPER__!.textBounds());
  expect(boxes.length).toBeGreaterThan(5);
  for (const b of boxes) {
    expect(b.bottom - b.top, `${b.text} height`).toBeGreaterThanOrEqual(24);
  }
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i];
      const b = boxes[j];
      const hit = a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
      expect(hit, `"${a.text}" overlaps "${b.text}"`).toBe(false);
    }
  }
});

test('the card has the two-player line and fits inside the card on the phone', async ({ page }) => {
  await openTitle(page, '?seed=7');
  await page.keyboard.press('h');
  await expect.poll(() => page.evaluate(() => window.__FLIPPER__!.howToOpen())).toBe(true);
  await settleInput(page);
  const boxes = await page.evaluate(() => window.__FLIPPER__!.textBounds());
  const line = howToTexts('touch').lines[5];
  expect(boxes.map((b) => b.text)).toContain(line);
  const { box } = HOW_TO_LAYOUT;
  for (const b of boxes) {
    expect(b.bottom - b.top, `${b.text} height`).toBeGreaterThanOrEqual(24);
    expect(b.bottom, `${b.text} bottom`).toBeLessThanOrEqual(box.bottom);
  }
});
