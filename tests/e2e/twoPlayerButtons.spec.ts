import { expect, test, type Page } from '@playwright/test';
import { howToTexts } from '../../src/game/view/howToText';
import { TITLE_LAYOUT } from '../../src/game/view/titleLayout';
import { gameState, openTitle, settleInput, visibleTexts } from './helpers';
import { gamePoint } from './mouseHelpers';
import { activeScenes } from './roundHelpers';

/*
 * F063: the Title has two start buttons, 1 Player and 2 Players. Enter and Space start 1 Player; 2
 * Players has no key of its own. The first start in this browser opens the How to play card.
 */

const isOpen = (page: Page) => page.evaluate(() => window.__FLIPPER__!.howToOpen());

async function click(page: Page, x: number, y: number): Promise<void> {
  const at = await gamePoint(page, x, y);
  await page.mouse.click(at.x, at.y);
}

async function expectSolo(page: Page): Promise<void> {
  await expect.poll(() => activeScenes(page)).toEqual(['Game']);
  await settleInput(page);
  expect(await gameState(page)).toMatchObject({ players: 1, throwNumber: 1, phase: 'aiming' });
}

test('a click on 1 Player starts a solo game', async ({ page }) => {
  const errors = await openTitle(page, '?seed=7');
  await click(page, TITLE_LAYOUT.play.x, TITLE_LAYOUT.play.y);
  await expectSolo(page);
  expect(errors).toEqual([]);
});

test('Enter and Space each start a solo game', async ({ page }) => {
  for (const key of ['Enter', 'Space']) {
    const errors = await openTitle(page, '?seed=7');
    await page.keyboard.press(key);
    await expectSolo(page);
    expect(errors).toEqual([]);
  }
});

test('a click on 2 Players starts a duel: Player 1 first, throw 1', async ({ page }) => {
  const errors = await openTitle(page, '?seed=7');
  await click(page, TITLE_LAYOUT.twoPlayers.x, TITLE_LAYOUT.twoPlayers.y);
  await expect.poll(() => activeScenes(page)).toEqual(['Game']);
  await settleInput(page);
  const state = await gameState(page);
  expect(state).toMatchObject({ players: 2, throwNumber: 1, phase: 'aiming' });
  expect(state.duel).toMatchObject({ active: 1 });
  expect(errors).toEqual([]);
});

test('a click between the two buttons starts nothing', async ({ page }) => {
  const errors = await openTitle(page, '?seed=7');
  await click(page, 640, TITLE_LAYOUT.play.y);
  await settleInput(page);
  expect(await activeScenes(page)).toEqual(['Title']);
  expect(await page.evaluate(() => window.__FLIPPER__!.state())).toBeNull();
  expect(errors).toEqual([]);
});

test('with an empty save, 2 Players opens the card over the first throw, and then neither button does', async ({
  page,
}) => {
  const errors = await openTitle(page, '?seed=7', true);
  await click(page, TITLE_LAYOUT.twoPlayers.x, TITLE_LAYOUT.twoPlayers.y);
  await expect.poll(() => isOpen(page)).toBe(true);
  expect(await gameState(page)).toMatchObject({ players: 2, throwNumber: 1, phase: 'aiming' });
  const lines = howToTexts('keyboard').lines;
  expect(await visibleTexts(page)).toContain(lines[5]);
  await page.keyboard.press('Escape');
  await expect.poll(() => isOpen(page)).toBe(false);

  // Back to the Title through the pause overlay's Quit, with the save now marked as seen.
  await page.evaluate(() => window.__FLIPPER__!.startScene('Title'));
  await expect.poll(() => activeScenes(page)).toEqual(['Title']);
  await click(page, TITLE_LAYOUT.play.x, TITLE_LAYOUT.play.y);
  await expectSolo(page);
  expect(await isOpen(page)).toBe(false);

  await page.evaluate(() => window.__FLIPPER__!.startScene('Title'));
  await expect.poll(() => activeScenes(page)).toEqual(['Title']);
  await click(page, TITLE_LAYOUT.twoPlayers.x, TITLE_LAYOUT.twoPlayers.y);
  await expect.poll(async () => (await gameState(page)).players).toBe(2);
  await settleInput(page);
  expect(await isOpen(page)).toBe(false);
  expect(errors).toEqual([]);
});
