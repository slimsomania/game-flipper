import { expect, test, type Page } from '@playwright/test';
import { TITLE_LAYOUT } from '../../src/game/view/titleLayout';
import { SIDE } from '../shared';
import { openTitle, visibleTexts } from './helpers';
import { activeScenes, land, next } from './roundHelpers';
import {
  DRAW,
  P1_WINS,
  P2_WINS,
  beginShortDuel,
  clickSpot,
  expectFreshDuel,
  playAgain,
  playDuelToSummary,
  startShortDuel,
  title,
} from './duelSummaryHelpers';
import { clickQuit, clickRestart, pauseWith } from './pauseHelpers';

/*
 * F064: a duel ends on a summary with the winner (or "Draw!"), both players' points and landings,
 * Play again and Title. It never touches the saved best.
 */

const SAVE_KEY = 'flipper.save.v1';
const savedEntry = (page: Page) =>
  page.evaluate(
    (key) => JSON.parse(window.localStorage.getItem(key) ?? 'null') as { best?: number } | null,
    SAVE_KEY,
  );

test('a duel ends on the summary with the winner, both players and the two buttons', async ({
  page,
}) => {
  const errors = await startShortDuel(page);
  await playDuelToSummary(page, P1_WINS);
  const texts = await visibleTexts(page);
  expect(texts).toEqual(
    expect.arrayContaining([
      'Player 1 wins!',
      'Player 1: 3 points',
      'Landed 1 / 2',
      'Player 2: 2 points',
      'Landed 2 / 2',
      'Play again',
      'Title',
    ]),
  );
  const buttons = (await page.evaluate(() => window.__FLIPPER__!.buttons())).map((b) => b.name);
  expect(buttons).toEqual(expect.arrayContaining(['playAgainButton', 'titleButton']));
  expect(texts.filter((t) => t.startsWith('Best') || t === 'New best!')).toEqual([]);
  expect(errors).toEqual([]);
});

test('Player 2 can win', async ({ page }) => {
  await startShortDuel(page);
  await playDuelToSummary(page, P2_WINS);
  expect(await visibleTexts(page)).toContain('Player 2 wins!');
});

test('equal points are a draw, whatever the landings', async ({ page }) => {
  await startShortDuel(page);
  await playDuelToSummary(page, DRAW);
  const texts = await visibleTexts(page);
  expect(texts).toEqual(
    expect.arrayContaining(['Draw!', 'Player 1: 2 points', 'Landed 1 / 2', 'Landed 2 / 2']),
  );
  expect(texts.filter((t) => t.includes('wins'))).toEqual([]);
});

test('a duel never changes the saved best; a solo round afterwards still does', async ({
  page,
}) => {
  await startShortDuel(page);
  await playDuelToSummary(page, P1_WINS);
  expect((await savedEntry(page))?.best ?? 0).toBe(0);
  expect(await visibleTexts(page)).not.toContain('New best!');

  await clickSpot(page, title);
  await expect.poll(() => activeScenes(page)).toEqual(['Title']);
  expect((await savedEntry(page))?.best ?? 0).toBe(0);

  // A solo round of 2 throws (the tuning stays): 1 + 1 points.
  await page.evaluate(() => window.__FLIPPER__!.startScene('Game'));
  await page.waitForFunction(() => window.__FLIPPER__!.state()?.players === 1);
  await land(page, P2_WINS[0]);
  await next(page);
  await land(page, P2_WINS[0]);
  await next(page);
  await expect.poll(() => activeScenes(page)).toEqual(['Summary']);
  expect((await savedEntry(page))?.best).toBe(2);
  expect(await visibleTexts(page)).toEqual(expect.arrayContaining(['Best: 2', 'New best!']));
});

for (const how of ['click', 'Enter', 'Space', 'r'] as const) {
  test(`Play again by ${how} starts a new duel at Player 1, throw 1, both scores 0`, async ({
    page,
  }) => {
    await startShortDuel(page);
    await playDuelToSummary(page, P1_WINS);
    if (how === 'click') await clickSpot(page, playAgain);
    else await page.keyboard.press(how);
    await expectFreshDuel(page);
  });
}

test('Title goes back to the Title, and 1 Player then starts a solo game', async ({ page }) => {
  await startShortDuel(page);
  await playDuelToSummary(page, DRAW);
  await clickSpot(page, title);
  await expect.poll(() => activeScenes(page)).toEqual(['Title']);
  await clickSpot(page, TITLE_LAYOUT.play);
  await page.waitForFunction(() => window.__FLIPPER__!.state()?.players === 1);
});

test('R and the overlay’s Restart mid-duel restart the whole duel', async ({ page }) => {
  await startShortDuel(page);
  await land(page, P1_WINS[0]);
  await next(page);
  await page.evaluate(() => window.__FLIPPER__!.resume());
  await page.keyboard.press('r');
  await expectFreshDuel(page);

  await land(page, P1_WINS[0]);
  await next(page);
  await page.evaluate(() => window.__FLIPPER__!.resume());
  await pauseWith(page);
  await clickRestart(page);
  await expectFreshDuel(page);
});

test('Quit to title abandons the duel, and 1 Player starts a solo game', async ({ page }) => {
  await startShortDuel(page);
  await land(page, SIDE);
  await next(page);
  await page.evaluate(() => window.__FLIPPER__!.resume());
  await pauseWith(page);
  await clickQuit(page);
  await expect.poll(() => activeScenes(page)).toEqual(['Title']);
  await clickSpot(page, TITLE_LAYOUT.play);
  await page.waitForFunction(() => window.__FLIPPER__!.state()?.players === 1);
  expect((await savedEntry(page))?.best ?? 0).toBe(0);
});

test('a second duel can be started after the first', async ({ page }) => {
  await openTitle(page, '?seed=7');
  await beginShortDuel(page);
  await beginShortDuel(page);
  await expectFreshDuel(page);
});
