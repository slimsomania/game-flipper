import { expect, test, type Page } from '@playwright/test';
import { HAND_X } from '../../src/core/bottle';
import { BOTTLE_HEIGHT } from '../../src/core/bottleShape';
import { GAME_WIDTH, PIXELS_PER_METER } from '../../src/core/constants';
import { gameState, openTitle, settleInput } from './helpers';
import { canvasCursor, dragInPage, gamePoint, nextBottle, press } from './mouseHelpers';

// F062 (desktop): every input plays the active side; the waiting side takes none.

async function startDuel(page: Page): Promise<void> {
  await openTitle(page, '?seed=7', true);
  await page.evaluate(() => window.__FLIPPER__!.startScene('Game', { players: 2 }));
  await page.waitForFunction(() => window.__FLIPPER__!.state()?.players === 2);
  await page.evaluate(() => window.__FLIPPER__!.lockWater(0.5));
}

const HAND_PX = HAND_X * PIXELS_PER_METER;
/** The middle of the held bottle at the left hand (Player 1's place) or mirrored at the right. */
async function handPoint(page: Page, right: boolean) {
  const { bottle } = await gameState(page);
  const y = (bottle.y - BOTTLE_HEIGHT / 2) * PIXELS_PER_METER;
  return gamePoint(page, right ? GAME_WIDTH - HAND_PX : HAND_PX, y);
}

test('Player 2 throws with the mouse at the right-hand bottle, with the same power as Player 1', async ({
  page,
}) => {
  await startDuel(page);
  const push = { rise: 200, ms: 120, end: 'release' as const };
  await dragInPage(page, { at: await handPoint(page, false), ...push });
  const first = (await gameState(page)).lastThrow!;
  expect(first.source).toBe('mouse');
  await nextBottle(page);
  expect((await gameState(page)).duel!.active).toBe(2);

  // The empty left hand grabs nothing.
  await press(page, await handPoint(page, false), false);
  expect((await gameState(page)).dragging).toBe(false);
  await page.mouse.up();

  await dragInPage(page, { at: await handPoint(page, true), ...push });
  const second = (await gameState(page)).lastThrow!;
  expect(second.source).toBe('mouse');
  // Mirroring x rounds in the last digits, so compare to a tolerance, not bit for bit.
  expect(second.power).toBeCloseTo(first.power, 6);
});

test("keys and the wheel set and throw Player 2's power", async ({ page }) => {
  await startDuel(page);
  await page.evaluate(() => window.__FLIPPER__!.throwBottle(50));
  await nextBottle(page);
  expect((await gameState(page)).duel!.active).toBe(2);
  await page.evaluate(() => window.__FLIPPER__!.pause());
  const before = (await gameState(page)).power;
  await page.keyboard.down('ArrowUp');
  await page.evaluate(() => window.__FLIPPER__!.step(30));
  await page.keyboard.up('ArrowUp');
  const raised = (await gameState(page)).power;
  expect(raised).toBeGreaterThan(before);
  await page.keyboard.down('ArrowDown');
  await page.evaluate(() => window.__FLIPPER__!.step(10));
  await page.keyboard.up('ArrowDown');
  const lowered = (await gameState(page)).power;
  expect(lowered).toBeLessThan(raised);
  await page.mouse.move(640, 300);
  await page.mouse.wheel(0, -100);
  await settleInput(page);
  expect((await gameState(page)).power).toBeGreaterThan(lowered);
  await page.keyboard.press('Space');
  const s = await gameState(page);
  expect(s.phase).toBe('flying');
  expect(s.lastThrow).toMatchObject({ source: 'keyboard' });
});

test("a press on the waiting side's bottle grabs nothing; the cursor is grab over the active bottle only", async ({
  page,
}) => {
  await startDuel(page);
  await page.evaluate(() => window.__FLIPPER__!.pause());
  const power = (await gameState(page)).power;
  const right = await handPoint(page, true);
  await press(page, right, false);
  const s = await gameState(page);
  expect(s.dragging).toBe(false);
  expect(s.power).toBe(power);
  expect(await canvasCursor(page)).not.toBe('grabbing');
  await page.mouse.up();
  const left = await handPoint(page, false);
  await page.mouse.move(left.x, left.y);
  await expect.poll(() => canvasCursor(page)).toBe('grab');
  await page.mouse.move(right.x, right.y);
  await expect.poll(() => canvasCursor(page)).not.toBe('grab');
  expect((await gameState(page)).power).toBe(power);
});
