/*
 * Helpers for the e2e tests of the duel summary (`duelSummary.spec.ts`, phone/duelSummary.spec.ts).
 * A duel is shortened to 2 throws each (`throwsPerRound`) and its four throws are placed, in the
 * order played: Player 1, Player 2, Player 1, Player 2.
 */
import { expect, type Page } from '@playwright/test';
import { SUMMARY_LAYOUT } from '../../src/game/view/summaryLayout';
import { FLIPPED, SIDE, flipped, type PlacedPose } from '../shared';
import { gameState, openTitle, settleInput } from './helpers';
import { gamePoint } from './mouseHelpers';
import { activeScenes, next, playThrows } from './roundHelpers';

/** Player 1: 3 points from 1 landing. Player 2: 2 points from 2 landings. Player 1 wins. */
export const P1_WINS: PlacedPose[] = [flipped(3), FLIPPED, SIDE, FLIPPED];
/** Player 1: 1 point from 1 landing. Player 2: 3 points from 2 landings. Player 2 wins. */
export const P2_WINS: PlacedPose[] = [FLIPPED, flipped(2), SIDE, FLIPPED];
/** Both 2 points: Player 1 from 1 landing, Player 2 from 2. A draw. */
export const DRAW: PlacedPose[] = [flipped(2), FLIPPED, SIDE, FLIPPED];

export const { playAgain, title } = SUMMARY_LAYOUT.duel;

/** Open the Title, then a duel of 2 throws each at Player 1's turn (replay off). */
export async function startShortDuel(page: Page, query = '?seed=7'): Promise<string[]> {
  const errors = await openTitle(page, query);
  await beginShortDuel(page);
  return errors;
}

/** Start a new short duel, from the Title or from any scene. */
export async function beginShortDuel(page: Page): Promise<void> {
  await page.evaluate(() => {
    window.__FLIPPER__!.setTuningValue('replaySpeed', 0);
    window.__FLIPPER__!.setTuningValue('throwsPerRound', 2);
    window.__FLIPPER__!.startScene('Game', { players: 2 });
  });
  await page.waitForFunction(() => window.__FLIPPER__!.state()?.players === 2);
  await settleInput(page);
}

/** Play the four throws and let the last result end: the summary is open. */
export async function playDuelToSummary(page: Page, poses: PlacedPose[]): Promise<void> {
  await playThrows(page, poses);
  await next(page);
  await expect.poll(() => activeScenes(page)).toEqual(['Summary']);
}

/** Wait for the Game scene to run a new duel: Player 1, throw 1, both scores 0. */
export async function expectFreshDuel(page: Page): Promise<void> {
  await expect.poll(() => activeScenes(page)).toEqual(['Game']);
  expect(await gameState(page)).toMatchObject({
    players: 2,
    phase: 'aiming',
    throwNumber: 1,
    score: 0,
  });
  const duel = await page.evaluate(() => window.__FLIPPER__!.state()!.duel!);
  expect(duel.active).toBe(1);
  expect(duel.sides.map((s) => [s.score, s.landings])).toEqual([
    [0, 0],
    [0, 0],
  ]);
}

export async function clickSpot(page: Page, spot: { x: number; y: number }): Promise<void> {
  const at = await gamePoint(page, spot.x, spot.y);
  await page.mouse.click(at.x, at.y);
}
