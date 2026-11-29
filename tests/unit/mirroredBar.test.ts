import { describe, expect, it } from 'vitest';
import { HAND_X } from '../../src/core/bottle';
import { GAME_WIDTH, PIXELS_PER_METER } from '../../src/core/constants';
import { DEFAULT_TUNING } from '../../src/core/tuning';
import { cornerHitBoxes, type Box } from '../../src/game/view/duelLayout';
import { BAR_TOUCH, BAR_TOUCH_MIRRORED } from '../../src/game/view/powerBarLayout';

const overlap = (a: Box, b: Box): boolean =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

// F062: on Player 2's turn the bar's touch area is Player 1's mirrored about the canvas middle.
describe('the mirrored power bar touch area', () => {
  it('is as large as BAR_TOUCH and on the canvas', () => {
    expect(BAR_TOUCH_MIRRORED.right - BAR_TOUCH_MIRRORED.left).toBeGreaterThanOrEqual(
      BAR_TOUCH.right - BAR_TOUCH.left,
    );
    expect(BAR_TOUCH_MIRRORED.bottom - BAR_TOUCH_MIRRORED.top).toBeGreaterThanOrEqual(
      BAR_TOUCH.bottom - BAR_TOUCH.top,
    );
    expect(BAR_TOUCH_MIRRORED.right).toBeLessThanOrEqual(GAME_WIDTH);
  });

  it("overlaps neither the mirrored bottle's touch grab box nor a corner button's hit area", () => {
    const reach = 40 + DEFAULT_TUNING.touchGrabPadding;
    const handX = GAME_WIDTH - HAND_X * PIXELS_PER_METER;
    const grab: Box = {
      left: handX - reach,
      right: handX + reach,
      top: BAR_TOUCH.top,
      bottom: BAR_TOUCH.bottom,
    };
    expect(overlap(BAR_TOUCH_MIRRORED, grab)).toBe(false);
    for (const corner of cornerHitBoxes()) expect(overlap(BAR_TOUCH_MIRRORED, corner)).toBe(false);
  });
});
