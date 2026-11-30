import type { Rng } from './rng';

/**
 * The second player's bottles in a duel (design section 5): the same water levels as the first
 * player's, in a seeded random order, with no pair of throws sharing a level where that can be
 * helped. Both players get equally hard bottles over the game, but Player 2 can't copy Player 1's
 * power on the bottle just thrown.
 *
 * A Fisher-Yates shuffle, then a repair pass: a pair with the same level swaps with another pair
 * where the swap clears both. Such a pair always exists while no level fills half the list or more;
 * otherwise (a locked level, a 1-throw duel) some pairs keep sharing a level.
 */
export function pairedOrder(levels: readonly number[], rng: Rng): number[] {
  const order = [...levels];
  for (let i = order.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [order[i], order[j]] = [order[j], order[i]];
  }
  for (let i = 0; i < order.length; i++) {
    if (order[i] !== levels[i]) continue;
    const j = order.findIndex((level, k) => level !== levels[i] && order[i] !== levels[k]);
    if (j >= 0) [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}
