import { describe, expect, it } from 'vitest';
import { findWindows, sweepPowers } from '../../src/core/flipWindow';
import {
  MIRRORED_HAND_X,
  PICTURE_BOX,
  measureTableRoom,
  type RoomThrow,
} from '../../src/core/tableRoom';
import { TABLE_CENTER_X } from '../../src/core/table';
import { DEFAULT_TUNING } from '../../src/core/tuning';

const T = DEFAULT_TUNING;
const LEVELS = Array.from(
  { length: Math.round((T.waterMax - T.waterMin) / T.waterStep) + 1 },
  (_, i) => Math.round((T.waterMin + i * T.waterStep) * 1e6) / 1e6,
);

describe('sweep results carry x', () => {
  it('gives the bottle x at the deciding step', () => {
    const points = sweepPowers(0.5, {}, [40, 60]);
    for (const p of points) {
      expect(Number.isFinite(p.x)).toBe(true);
      expect(p.x).toBeGreaterThan(0);
    }
  });
});

describe('measureTableRoom on a made-up sweep', () => {
  const rest = (power: number, x: number, turns = 1): RoomThrow => ({
    power,
    x,
    turns,
    result: 'success',
    reason: 'upright',
  });
  const fall = (power: number, x: number): RoomThrow => ({
    power,
    x,
    turns: 0,
    result: 'fail',
    reason: 'offTable',
  });
  const made = [
    fall(0, 0.5), // off the near end: not the far end
    rest(1, 3), // elsewhere
    rest(2, MIRRORED_HAND_X), // window, at the picture
    rest(3, PICTURE_BOX.maxX), // window, at the picture (edge)
    rest(4, PICTURE_BOX.maxX + 0.01), // window, just beyond
    fall(5, TABLE_CENTER_X + 4), // far end
    fall(6, MIRRORED_HAND_X), // falls off the far end, so it is no rest at the picture
  ];

  it('counts far-end and picture cases, overall and inside windows', () => {
    const room = measureTableRoom([0.5], { sweep: () => made });
    expect(room.all).toMatchObject({ throws: 7, farEnd: 2, atPicture: 2 });
    expect(room.all.farEndShare).toBeCloseTo(2 / 7, 9);
    // Windows: powers 2 to 4 (turns 1); power 1 is a lone window too (turns 1), 0 and 5 fail.
    expect(findWindows(made).map((w) => [w.low, w.high])).toEqual([[1, 4]]);
    expect(room.inWindows).toMatchObject({ throws: 4, farEnd: 0, atPicture: 2 });
    expect(room.inWindows.atPictureShare).toBe(0.5);
  });

  it('puts the picture at the mirrored hand', () => {
    expect(MIRRORED_HAND_X).toBeGreaterThan(TABLE_CENTER_X);
    expect(PICTURE_BOX.minX).toBeLessThan(MIRRORED_HAND_X);
  });
});

describe('the default tuning', () => {
  it('has no throw inside a 1- or 2-flip window that falls off the far end, at any of 17 levels', () => {
    expect(LEVELS).toHaveLength(17);
    const room = measureTableRoom(LEVELS);
    expect(room.inWindows.throws).toBeGreaterThan(0);
    expect(room.inWindows.farEnd).toBe(0);
    // The share at the picture is reported (scripts/flip-windows.ts), not asserted.
  });
});
