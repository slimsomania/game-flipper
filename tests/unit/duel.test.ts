import { describe, expect, it } from 'vitest';
import { Simulation } from '../../src/core/simulation';
import { DEFAULT_TUNING } from '../../src/core/tuning';
import { CAP, FLIPPED, SIDE, flipped, waterSequence, type PlacedPose } from '../shared';
import { run, runToOutcome } from './helpers';

const duel = (tuning = {}, seed = 3) => new Simulation({ seed, players: 2, tuning });

/** Place a bottle, let it be judged, then end the result at once. */
function placeAndSkip(sim: Simulation, pose: PlacedPose): void {
  expect(sim.placeBottle(pose)).toBe(true);
  runToOutcome(sim);
  expect(sim.skip()).toBe(true);
}

describe('Simulation without players', () => {
  it('is solo: players 1 and no duel', () => {
    const s = new Simulation({ seed: 1 }).snapshot();
    expect(s.players).toBe(1);
    expect(s.duel).toBeNull();
    expect(new Simulation({ seed: 1, players: 2 }).snapshot().players).toBe(2);
  });
});

describe('duel turns', () => {
  it('alternates 1, 2, 1, 2 and passes only when the result ends', () => {
    const sim = duel({ throwsPerRound: 10 });
    for (let pair = 1; pair <= 10; pair++) {
      for (const player of [1, 2]) {
        let s = sim.snapshot();
        expect(s.phase).toBe('aiming');
        expect(s.duel?.active).toBe(player);
        expect(s.throwNumber).toBe(pair);
        expect(sim.placeBottle(FLIPPED)).toBe(true);
        runToOutcome(sim);
        s = sim.snapshot();
        expect(s.phase).toBe('result');
        expect(s.duel?.active).toBe(player); // still theirs during the result
        if (player === 1) {
          run(sim, 400); // the delay and replay end the result too
        } else {
          sim.skip();
        }
        s = sim.snapshot();
        if (pair === 10 && player === 2) expect(s.phase).toBe('roundOver');
        else expect(s.phase).toBe('aiming');
      }
    }
    const end = sim.snapshot();
    expect(end.throws).toBe(20);
    expect(end.throwNumber).toBe(10);
    expect(sim.throwBottle(50)).toBe(false);
  });

  it('is not over before the 4th result of a 2-throw duel', () => {
    const sim = duel({ throwsPerRound: 2 });
    for (let i = 0; i < 3; i++) placeAndSkip(sim, FLIPPED);
    expect(sim.snapshot().phase).toBe('aiming');
    sim.placeBottle(FLIPPED);
    runToOutcome(sim);
    expect(sim.snapshot().phase).toBe('result');
    run(sim, 400);
    expect(sim.snapshot().phase).toBe('roundOver');
  });
});

describe('duel books', () => {
  it('keeps score, landings and streak per player', () => {
    const sim = duel();
    placeAndSkip(sim, FLIPPED); // P1 +1
    placeAndSkip(sim, SIDE); // P2 fails
    placeAndSkip(sim, flipped(2)); // P1 +2
    let s = sim.snapshot();
    expect(s.duel?.sides[0]).toMatchObject({ score: 3, landings: 2, streak: 2 });
    expect(s.duel?.sides[1]).toMatchObject({ score: 0, landings: 0, streak: 0 });
    // The top-level books are the active player's (P2).
    expect([s.score, s.landings, s.streak]).toEqual([0, 0, 0]);
    placeAndSkip(sim, CAP); // P2's cap pose
    s = sim.snapshot();
    expect(s.duel?.sides[0]).toMatchObject({ score: 3, landings: 2, streak: 2 });
    expect(s.score).toBe(3); // P1 is active again
    placeAndSkip(sim, SIDE); // P1 fails: streak resets
    s = sim.snapshot();
    expect(s.duel?.sides[0]).toMatchObject({ score: 3, landings: 2, streak: 0 });
  });

  it("a P2 fail doesn't reset P1's streak", () => {
    const sim = duel();
    placeAndSkip(sim, FLIPPED);
    placeAndSkip(sim, SIDE);
    placeAndSkip(sim, FLIPPED);
    expect(sim.snapshot().duel?.sides[0].streak).toBe(2);
    placeAndSkip(sim, SIDE);
    expect(sim.snapshot().duel?.sides[0].streak).toBe(2);
  });
});

describe('duel water', () => {
  /** Play a whole duel of placed bottles; returns each player's bottles and the waiting levels shown. */
  const playDuel = (sim: Simulation, pairs: number) => {
    const bottles: [number[], number[]] = [[], []];
    const shown: [(number | null)[], (number | null)[]] = [[], []];
    for (let pair = 0; pair < pairs; pair++) {
      for (const index of [0, 1] as const) {
        const s = sim.snapshot();
        expect(s.duel?.active).toBe(index + 1);
        bottles[index].push(s.bottle.water);
        shown[index].push(s.duel!.waitingWater);
        placeAndSkip(sim, FLIPPED);
      }
    }
    return { bottles, shown };
  };
  const sorted = (levels: number[]) => [...levels].sort((a, b) => a - b);

  it('gives both players the same levels in another order, never the same in a pair', () => {
    // A user's playtest: with the same water in a pair, Player 2 could copy Player 1's power.
    for (const seed of [3, 7, 11, 19, 42]) {
      const sim = duel({ throwsPerRound: 10 }, seed);
      const { bottles } = playDuel(sim, 10);
      expect(bottles[0]).toEqual(waterSequence(seed, 10));
      expect(sorted(bottles[1])).toEqual(sorted(bottles[0]));
      bottles[0].forEach((level, i) => expect(bottles[1][i]).not.toBe(level));
    }
  });

  it('shows on the waiting side the water that player gets next', () => {
    const sim = duel({ throwsPerRound: 10 }, 7);
    const { bottles, shown } = playDuel(sim, 10);
    for (let pair = 0; pair < 10; pair++) {
      expect(shown[0][pair]).toBe(bottles[1][pair]); // P1 aims, P2 waits for their bottle
      expect(shown[1][pair]).toBe(pair < 9 ? bottles[0][pair + 1] : null);
    }
  });

  it('deals more pairs when the tuning panel lengthens the duel', () => {
    const sim = duel({ throwsPerRound: 2 }, 5);
    placeAndSkip(sim, FLIPPED);
    sim.setTuning({ throwsPerRound: 4 });
    placeAndSkip(sim, FLIPPED);
    const { bottles } = playDuel(sim, 3);
    expect(bottles[0].every((level) => typeof level === 'number')).toBe(true);
    expect(sim.snapshot().phase).toBe('roundOver');
  });

  it('lockWater gives both players the locked level', () => {
    const sim = duel({}, 7);
    sim.lockWater(0.9);
    expect(sim.snapshot().bottle.water).toBe(0.9);
    expect(sim.snapshot().duel?.waitingWater).toBe(0.9);
    placeAndSkip(sim, FLIPPED);
    expect(sim.snapshot().bottle.water).toBe(0.9);
    expect(sim.snapshot().duel?.waitingWater).toBe(0.9);
    placeAndSkip(sim, FLIPPED);
    expect(sim.snapshot().bottle.water).toBe(0.9);
    // Unlocking goes back to the dealt levels: Player 2's next bottle differs from Player 1's.
    sim.lockWater(null);
    placeAndSkip(sim, FLIPPED);
    const p2 = sim.snapshot().bottle.water;
    placeAndSkip(sim, FLIPPED);
    expect(sim.snapshot().bottle.water).not.toBe(p2);
  });
});

describe('duel power bars', () => {
  it('keeps each player’s value', () => {
    const sim = duel();
    const start = DEFAULT_TUNING.powerStart;
    sim.powerMeter.set(30);
    expect(sim.snapshot().duel?.sides[0].power).toBe(30);
    expect(sim.throwBottle(sim.powerMeter.value)).toBe(true);
    runToOutcome(sim);
    sim.skip();
    expect(sim.snapshot().power).toBe(start);
    expect(sim.snapshot().duel?.sides[0].power).toBe(30);
    sim.powerMeter.set(70);
    sim.throwBottle(sim.powerMeter.value);
    runToOutcome(sim);
    sim.skip();
    expect(sim.snapshot().power).toBe(30);
    expect(sim.snapshot().duel?.sides[1].power).toBe(70);
  });

  it('lets go of a held key when the turn passes or the duel restarts', () => {
    // Copilot's M9-M11 review: an Up key held through Player 1's result ran Player 2's bar.
    const sim = duel();
    sim.powerMeter.press(1);
    placeAndSkip(sim, FLIPPED);
    const kept = sim.snapshot().power;
    run(sim, 60);
    expect(sim.snapshot().duel?.active).toBe(2);
    expect(sim.snapshot().power).toBe(kept);
    sim.powerMeter.press(-1);
    sim.restartRound();
    const restarted = sim.snapshot().power;
    run(sim, 60);
    expect(sim.snapshot().power).toBe(restarted);
  });

  it('restartRound starts the duel over with newly dealt water', () => {
    const sim = duel({ throwsPerRound: 10 }, 11);
    placeAndSkip(sim, FLIPPED);
    sim.powerMeter.set(65);
    placeAndSkip(sim, FLIPPED);
    placeAndSkip(sim, FLIPPED);
    sim.restartRound();
    const s = sim.snapshot();
    expect(s.phase).toBe('aiming');
    expect(s.duel?.active).toBe(1);
    expect(s.duel?.sides[0]).toMatchObject({ score: 0, landings: 0, streak: 0 });
    expect(s.duel?.sides[1]).toMatchObject({ score: 0, landings: 0, streak: 0 });
    expect(s.throwNumber).toBe(1);
    expect(s.duel?.waitingWater).not.toBe(s.bottle.water);
    // The restarted duel's bottles are a new deal, not the first one again.
    const p1: number[] = [];
    for (let i = 0; i < 10; i++) {
      p1.push(sim.snapshot().bottle.water);
      placeAndSkip(sim, FLIPPED);
      placeAndSkip(sim, FLIPPED);
    }
    expect(p1).not.toEqual(waterSequence(11, 10));
    expect(sim.snapshot().phase).toBe('roundOver');
  });
});

describe('duel fair sides', () => {
  const throwOnce = (sim: Simulation, water: number, power: number) => {
    sim.setWater(water);
    sim.powerMeter.set(power);
    expect(sim.throwBottle(power)).toBe(true);
    runToOutcome(sim);
    const outcome = sim.snapshot().outcome;
    const poses = sim.recording.map((f) => ({ x: f.x, y: f.y, angle: f.angle }));
    return { outcome, poses };
  };

  type Thrown = ReturnType<typeof throwOnce>;
  const same = (a: Thrown, b: Thrown): void => {
    const { rotation: ra, ...restA } = a.outcome!;
    const { rotation: rb, ...restB } = b.outcome!;
    expect(restA).toEqual(restB);
    expect(Math.abs(ra - rb)).toBeLessThan(1e-9);
    expect(a.poses.length).toBe(b.poses.length);
    a.poses.forEach((pose, i) => {
      expect(Math.abs(pose.x - b.poses[i].x)).toBeLessThan(1e-9);
      expect(Math.abs(pose.y - b.poses[i].y)).toBeLessThan(1e-9);
      expect(Math.abs(pose.angle - b.poses[i].angle)).toBeLessThan(1e-9);
    });
  };

  for (const water of [0.2, 0.5, 0.8]) {
    for (const power of [20, 50, 80]) {
      it(`P2 matches P1 and a solo throw at water ${water}, power ${power}`, () => {
        const sim = duel();
        const p1 = throwOnce(sim, water, power);
        sim.skip();
        const p2 = throwOnce(sim, water, power);
        const solo = throwOnce(new Simulation({ seed: 3 }), water, power);
        // A bottle made later in the same world can differ in the last bits (rounding), so the
        // poses are compared to 1e-9 m / rad and the discrete outcome exactly.
        same(p2, p1);
        same(p1, solo);
      });
    }
  }
});
