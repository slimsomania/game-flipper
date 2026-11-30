import type { PowerMeter } from './powerMeter';
import { Round, roundLength } from './round';
import type { Tuning } from './tuning';
import type { WaterSupply } from './waterSupply';

/*
 * The two-player rules (design section 5): the players alternate throws, each has their own books
 * (a `Round`) and their own power bar value. Both players get the same water levels over the duel,
 * but in different orders, so the two bottles of a pair differ where they can (see `pairedOrder`):
 * Player 2 can't copy the power Player 1 just used on the same bottle. The Simulation tells the
 * duel when a result ends; the duel says whose turn is next and which water the next bottle has.
 * The one PowerMeter holds the active player's value: a turn pass stores it and restores the other
 * player's. A turn pass or restart also lets go of any held Up/Down key, so a key still down from
 * one player's turn can't run the other player's bar.
 */

export type Side = 1 | 2;

/** One player's books and bar value, as the snapshot shows them. */
export interface SideSnapshot {
  score: number;
  landings: number;
  streak: number;
  power: number;
}

export interface DuelSnapshot {
  active: Side;
  sides: [SideSnapshot, SideSnapshot];
  /** The water the waiting player's next bottle will have; null if they have no throws left. */
  waitingWater: number | null;
}

export class Duel {
  private side: Side = 1;
  readonly rounds: [Round, Round];
  /** Each player's bar value while the other one aims (the active side's entry is out of date). */
  private readonly powers: [number, number];
  /** Each player's water levels for the whole duel, dealt at the start (see `WaterSupply.deal`). */
  private orders: [number[], number[]] = [[], []];
  /** How many bottles each player has been handed so far. */
  private readonly handed: [number, number] = [0, 0];

  constructor(
    private readonly tuning: () => Tuning,
    private readonly water: WaterSupply,
    private readonly meter: PowerMeter,
  ) {
    this.rounds = [new Round(tuning), new Round(tuning)];
    this.powers = [meter.value, meter.value];
    this.deal();
  }

  get active(): Side {
    return this.side;
  }

  /** The books of the player whose turn it is. */
  get round(): Round {
    return this.rounds[this.side - 1];
  }

  /** The water of the bottle in the active player's hand (or the one they have just thrown). */
  get currentWater(): number {
    const index = this.side - 1;
    return this.level(index, this.handed[index] - 1);
  }

  /** The water the waiting player's next bottle will have, or null if they have no throws left. */
  get waitingWater(): number | null {
    const index = this.side === 1 ? 1 : 0;
    return this.rounds[index].complete ? null : this.level(index, this.handed[index]);
  }

  /**
   * A result has ended. Passes the turn and returns the water of the bottle that is now in the
   * hand, or null when that was the last throw of the duel (the turn stays with Player 2).
   */
  endTurn(): number | null {
    if (this.side === 2 && this.rounds[1].complete) return null;
    this.powers[this.side - 1] = this.meter.value;
    this.side = this.side === 1 ? 2 : 1;
    this.handed[this.side - 1]++;
    this.dealUpTo(Math.max(...this.handed) + 1);
    this.meter.release();
    this.meter.set(this.powers[this.side - 1]);
    return this.currentWater;
  }

  /** Start the whole duel over: Player 1 aims first with newly dealt water; returns that water. */
  restart(): number {
    this.powers[this.side - 1] = this.meter.value;
    this.rounds[0].reset();
    this.rounds[1].reset();
    this.side = 1;
    this.meter.release();
    this.meter.set(this.powers[0]);
    this.deal();
    return this.currentWater;
  }

  snapshot(): DuelSnapshot {
    const side = (index: 0 | 1): SideSnapshot => ({
      score: this.rounds[index].score,
      landings: this.rounds[index].landings,
      streak: this.rounds[index].streak,
      power: this.side === index + 1 ? this.meter.value : this.powers[index],
    });
    return { active: this.side, sides: [side(0), side(1)], waitingWater: this.waitingWater };
  }

  /** New water for a whole duel; Player 1 holds their first bottle. */
  private deal(): void {
    this.orders = this.water.deal(roundLength(this.tuning()));
    this.handed[0] = 1;
    this.handed[1] = 0;
  }

  /** A duel the tuning panel has made longer deals more pairs once a turn passes into them. */
  private dealUpTo(places: number): void {
    const missing = places - this.orders[0].length;
    if (missing <= 0) return;
    const [first, second] = this.water.deal(missing);
    this.orders[0].push(...first);
    this.orders[1].push(...second);
  }

  /**
   * A player's bottle by its place in the duel; a locked level (tuning tools) wins. A place not
   * dealt yet (the tuning panel lengthened the duel since the last turn pass) shows the player's
   * last dealt level until the pass deals it.
   */
  private level(index: number, place: number): number {
    const order = this.orders[index];
    return this.water.locked ?? order[Math.min(place, order.length - 1)];
  }
}
