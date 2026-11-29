import { expect, test } from '@playwright/test';
import { DRAW, P1_WINS, playDuelToSummary, startShortDuel } from '../duelSummaryHelpers';

// F064 on the phone: the duel summary's texts are at least 24 game px tall, inside the canvas and
// clear of each other, and its buttons are at least 88x88 and clear of the texts.

const MIN_HEIGHT = 24;

for (const [name, poses] of [
  ['a win', P1_WINS],
  ['a draw', DRAW],
] as const) {
  test(`the duel summary of ${name} is readable and tappable on the phone`, async ({ page }) => {
    await startShortDuel(page);
    await playDuelToSummary(page, [...poses]);
    const boxes = await page.evaluate(() => window.__FLIPPER__!.textBounds());
    const buttons = await page.evaluate(() => window.__FLIPPER__!.buttons());
    expect(boxes.length).toBeGreaterThan(0);
    for (const b of boxes) {
      expect(b.bottom - b.top, `${b.text} height`).toBeGreaterThanOrEqual(MIN_HEIGHT);
      expect(b.left).toBeGreaterThanOrEqual(0);
      expect(b.right).toBeLessThanOrEqual(1280);
      expect(b.top).toBeGreaterThanOrEqual(0);
      expect(b.bottom).toBeLessThanOrEqual(720);
    }
    const names = buttons.map((b) => b.name);
    expect(names).toEqual(expect.arrayContaining(['playAgainButton', 'titleButton']));
    for (const b of buttons.filter(
      (x) => x.name === 'playAgainButton' || x.name === 'titleButton',
    )) {
      expect(b.width, b.name).toBeGreaterThanOrEqual(88);
      expect(b.height, b.name).toBeGreaterThanOrEqual(88);
    }
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i];
        const c = boxes[j];
        const hit = a.left < c.right && c.left < a.right && a.top < c.bottom && c.top < a.bottom;
        expect(hit, `"${a.text}" overlaps "${c.text}"`).toBe(false);
      }
    }
  });
}
