import { HAND_X } from './bottle';
import { BOTTLE_BODY_WIDTH } from './bottleShape';
import { findWindows, sweepPowers, type SweepPoint } from './flipWindow';
import { TABLE_CENTER_X } from './table';
import type { Tuning } from './tuning';

/*
 * Room on the table (design section 5, M11): in a duel Player 2 is simulated from the left hand and
 * only drawn mirrored, so falling off the far end is as likely as in solo. What can differ is a
 * bottle coming to rest where the waiting player's bottle picture stands (the mirrored hand). This
 * measures how often, headless. It is a report only: nothing here changes the table or the tuning.
 */

/** Extra room, in meters, on each side of the picture's box beyond half the bottle's width. */
export const PICTURE_MARGIN = 0.2;

/** Where the waiting player's bottle picture stands: the hand mirrored about the table's center. */
export const MIRRORED_HAND_X = 2 * TABLE_CENTER_X - HAND_X;

/** The picture's box: the mirrored hand plus or minus half the bottle's width and the margin. */
export const PICTURE_BOX = {
  minX: MIRRORED_HAND_X - BOTTLE_BODY_WIDTH / 2 - PICTURE_MARGIN,
  maxX: MIRRORED_HAND_X + BOTTLE_BODY_WIDTH / 2 + PICTURE_MARGIN,
};

/** The part of a sweep point the measure reads. */
export type RoomThrow = Pick<SweepPoint, 'power' | 'result' | 'turns' | 'x'> &
  Partial<Pick<SweepPoint, 'reason'>>;

/** Counts over a set of throws. */
export interface RoomCount {
  throws: number;
  /** Throws that ended off the far (right) end of the table. */
  farEnd: number;
  /** Throws that came to rest (did not fall off) within the picture's box. */
  atPicture: number;
  farEndShare: number;
  atPictureShare: number;
}

export interface TableRoom {
  /** Every throw at every level and power. */
  all: RoomCount;
  /** Only throws inside a single- or double-flip window. */
  inWindows: RoomCount;
}

const share = (n: number, of: number): number => (of === 0 ? 0 : n / of);

function tally(throws: readonly RoomThrow[]): RoomCount {
  let farEnd = 0;
  let atPicture = 0;
  for (const t of throws) {
    if (t.reason === 'offTable' || t.reason === 'offScreen') {
      if (t.x > TABLE_CENTER_X) farEnd++;
    } else if (t.x >= PICTURE_BOX.minX && t.x <= PICTURE_BOX.maxX) {
      atPicture++;
    }
  }
  return {
    throws: throws.length,
    farEnd,
    atPicture,
    farEndShare: share(farEnd, throws.length),
    atPictureShare: share(atPicture, throws.length),
  };
}

/**
 * Measure the shares over `levels` (water levels) and the powers each sweep covers. `sweep` is how
 * a bottle with a water level is thrown (default: the real simulation with `tuning`); tests give a
 * made-up one.
 */
export function measureTableRoom(
  levels: readonly number[],
  options: {
    tuning?: Partial<Tuning>;
    sweep?: (water: number) => readonly RoomThrow[];
  } = {},
): TableRoom {
  const sweep = options.sweep ?? ((water: number) => sweepPowers(water, options.tuning));
  const all: RoomThrow[] = [];
  const inWindows: RoomThrow[] = [];
  for (const water of levels) {
    const points = sweep(water);
    all.push(...points);
    const windows = findWindows(points).filter((w) => w.turns === 1 || w.turns === 2);
    for (const p of points) {
      if (windows.some((w) => p.power >= w.low && p.power <= w.high)) inWindows.push(p);
    }
  }
  return { all: tally(all), inWindows: tally(inWindows) };
}
