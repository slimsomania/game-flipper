import { describe, expect, it } from 'vitest';
import { pairedOrder } from '../../src/core/duelWater';
import { createRng } from '../../src/core/rng';
import { DEFAULT_TUNING } from '../../src/core/tuning';
import { WaterSupply } from '../../src/core/waterSupply';
import { waterSequence } from '../shared';

const sorted = (levels: number[]) => [...levels].sort((a, b) => a - b);
const clashes = (a: readonly number[], b: readonly number[]) =>
  a.filter((level, i) => b[i] === level).length;

describe('pairedOrder', () => {
  it('keeps the same levels, in an order with no shared pair', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const levels = waterSequence(seed, 10);
      const order = pairedOrder(levels, createRng(seed * 31));
      expect(sorted(order)).toEqual(sorted(levels));
      expect(clashes(levels, order)).toBe(0);
    }
  });

  it('clears pairs even when most levels repeat', () => {
    const levels = [0.2, 0.2, 0.2, 0.2, 0.5, 0.5, 0.5, 0.8, 0.8, 0.9];
    for (let seed = 1; seed <= 50; seed++) {
      const order = pairedOrder(levels, createRng(seed));
      expect(sorted(order)).toEqual(sorted(levels));
      expect(clashes(levels, order)).toBe(0);
    }
  });

  it('gives back what it can when one level fills half the list or more', () => {
    expect(pairedOrder([0.4], createRng(1))).toEqual([0.4]);
    expect(pairedOrder([0.3, 0.3, 0.3], createRng(1))).toEqual([0.3, 0.3, 0.3]);
    const order = pairedOrder([0.3, 0.3, 0.3, 0.6], createRng(2));
    expect(sorted(order)).toEqual([0.3, 0.3, 0.3, 0.6]);
    expect(clashes([0.3, 0.3, 0.3, 0.6], order)).toBe(2);
    expect(pairedOrder([], createRng(1))).toEqual([]);
  });

  it('is the same for the same seed', () => {
    const levels = waterSequence(9, 10);
    expect(pairedOrder(levels, createRng(4))).toEqual(pairedOrder(levels, createRng(4)));
  });
});

describe('WaterSupply.deal', () => {
  it('deals the seed’s next draws to Player 1 and pairs them for Player 2', () => {
    const water = new WaterSupply(createRng(6), () => DEFAULT_TUNING);
    const [first, second] = water.deal(10);
    expect(first).toEqual(waterSequence(6, 10));
    expect(sorted(second)).toEqual(sorted(first));
    expect(clashes(first, second)).toBe(0);
  });

  it('ignores a lock: the duel applies it bottle by bottle', () => {
    const water = new WaterSupply(createRng(6), () => DEFAULT_TUNING, 0.5);
    expect(water.deal(3)[0]).toEqual(waterSequence(6, 3));
  });
});
