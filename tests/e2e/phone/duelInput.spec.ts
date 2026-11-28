import { expect, test, type Page } from '@playwright/test';
import { HAND_X } from '../../../src/core/bottle';
import { GAME_WIDTH, PIXELS_PER_METER } from '../../../src/core/constants';
import { BAR_BOTTOM, BAR_HEIGHT, BAR_X } from '../../../src/game/view/powerBarLayout';
import { gameState, openTitle, settleInput } from '../helpers';
import { gamePoint } from '../mouseHelpers';
import { dragTouchInPage, sendTouch } from './touchHelpers';

// F062 (phone): the finger plays the active side: the bottle and the bar are at the mirrored side
// on Player 2's turn, and the waiting bar takes no touch.

async function startPlayer2(page: Page): Promise<void> {
  await openTitle(page, '?seed=7');
  await page.evaluate(() => window.__FLIPPER__!.startScene('Game', { players: 2 }));
  await page.waitForFunction(() => window.__FLIPPER__!.state()?.players === 2);
  await page.evaluate(() => window.__FLIPPER__!.lockWater(0.5));
  await page.evaluate(() => window.__FLIPPER__!.throwBottle(50));
  await page.waitForFunction(() => window.__FLIPPER__!.state()?.phase === 'result');
  await page.evaluate(() => window.__FLIPPER__!.skip());
  await page.waitForFunction(() => window.__FLIPPER__!.state()?.duel?.active === 2);
  await page.evaluate(() => window.__FLIPPER__!.pause());
  await settleInput(page);
}

async function rightBottle(page: Page) {
  const { bottle } = await gameState(page);
  return gamePoint(
    page,
    GAME_WIDTH - HAND_X * PIXELS_PER_METER,
    (bottle.y - 0.5) * PIXELS_PER_METER,
  );
}
const rightBar = (page: Page, fraction: number) =>
  gamePoint(page, GAME_WIDTH - BAR_X, BAR_BOTTOM - fraction * BAR_HEIGHT);
const leftBar = (page: Page, fraction: number) =>
  gamePoint(page, BAR_X, BAR_BOTTOM - fraction * BAR_HEIGHT);

test("on Player 2's turn a finger push at the right-hand bottle throws with source touch", async ({
  page,
}) => {
  await startPlayer2(page);
  await dragTouchInPage(page, { at: await rightBottle(page), rise: 330, ms: 150, end: 'release' });
  const s = await gameState(page);
  expect(s.phase).toBe('flying');
  expect(s.lastThrow).toMatchObject({ source: 'touch' });
});

test("a slide on Player 2's bar sets its power, then a tap on the bottle throws at it", async ({
  page,
}) => {
  await startPlayer2(page);
  const from = await rightBar(page, 0.1);
  const to = await rightBar(page, 0.62);
  await sendTouch(page, [
    { type: 'start', x: from.x, y: from.y, after: 0 },
    { type: 'move', x: to.x, y: to.y, after: 30 },
    { type: 'end', x: to.x, y: to.y, after: 10 },
  ]);
  expect((await gameState(page)).power).toBe(62);
  await dragTouchInPage(page, { at: await rightBottle(page), rise: 0, ms: 100, end: 'release' });
  const s = await gameState(page);
  expect(s.phase).toBe('flying');
  expect(s.lastThrow).toMatchObject({ power: 62, source: 'tap' });
});

test("a slide on the left (waiting) bar changes nothing on Player 2's turn", async ({ page }) => {
  await startPlayer2(page);
  const { power: before, lastThrow } = await gameState(page); // lastThrow is Player 1's
  const from = await leftBar(page, 0.1);
  const to = await leftBar(page, 0.8);
  await sendTouch(page, [
    { type: 'start', x: from.x, y: from.y, after: 0 },
    { type: 'move', x: to.x, y: to.y, after: 30 },
    { type: 'end', x: to.x, y: to.y, after: 10 },
  ]);
  const s = await gameState(page);
  expect(s.power).toBe(before);
  expect(s.phase).toBe('aiming');
  expect(s.lastThrow).toEqual(lastThrow);
  expect(s.dragging).toBe(false);
});
