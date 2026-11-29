import type { InputKind } from '../inputKind';

/** What the round summary needs from the simulation's snapshot and from the saved best score. */
export interface SummaryState {
  /** The round's points. */
  score: number;
  /** The throws that landed upright. */
  landings: number;
  throwsPerRound: number;
  /** The best round score, this round included. */
  best: number;
  /** True when this round beat the best score saved before it. */
  isNewBest: boolean;
}

/** The lines of the round summary, as the player reads them. */
export interface SummaryTexts {
  title: string;
  scoreLine: string;
  landedLine: string;
  bestLine: string;
  /** "New best!" when the round beat the saved best, otherwise null: no line at all. */
  newBestLine: string | null;
  playAgainLabel: string;
  /** The button that goes back to the title screen. */
  toTitleLabel: string;
  /** The keys for Play again; null on a touch device (no keys). */
  keyHint: string | null;
}

/**
 * "Score: 14" is the round's points and "Landed 7 / 10" the throws that landed out of the round's
 * throws (a double is worth 2 points but is still one landing); "Best: 14" is the best round score
 * and "New best!" says this round just set it: the words are the design's (section 6).
 */
export function summaryTexts(state: SummaryState, kind: InputKind = 'keyboard'): SummaryTexts {
  return {
    title: 'Round over',
    scoreLine: `Score: ${state.score}`,
    landedLine: `Landed ${state.landings} / ${state.throwsPerRound}`,
    bestLine: `Best: ${state.best}`,
    newBestLine: state.isNewBest ? 'New best!' : null,
    playAgainLabel: 'Play again',
    toTitleLabel: 'Title',
    keyHint: kind === 'touch' ? null : 'or press Enter or Space',
  };
}

/** One player's books at the end of a duel. */
export interface DuelSummarySide {
  score: number;
  landings: number;
}

/** The lines of the duel summary (design section 5): the winner, then each player's books. */
export interface DuelSummaryTexts {
  /** "Player 1 wins!", "Player 2 wins!" or "Draw!". */
  winnerLine: string;
  /** Each player's name and points, "Player 1: 11 points". */
  sideLines: [string, string];
  /** Each player's "Landed 7 / 10". */
  landedLines: [string, string];
  playAgainLabel: string;
  toTitleLabel: string;
  keyHint: string | null;
}

/**
 * More points win; equal points are a draw, whatever the landings (a duel has no tie-break). The
 * winner line uses the usual text colors: nothing here is per player. No best score is shown: a
 * duel never counts toward it.
 */
export function duelSummaryTexts(
  sides: readonly [DuelSummarySide, DuelSummarySide],
  throwsPerRound: number,
  kind: InputKind = 'keyboard',
): DuelSummaryTexts {
  const [one, two] = sides;
  const winnerLine =
    one.score === two.score ? 'Draw!' : `Player ${one.score > two.score ? 1 : 2} wins!`;
  const points = (n: number) => `${n} ${n === 1 ? 'point' : 'points'}`;
  const solo = summaryTexts(
    { score: 0, landings: 0, throwsPerRound, best: 0, isNewBest: false },
    kind,
  );
  return {
    winnerLine,
    sideLines: [`Player 1: ${points(one.score)}`, `Player 2: ${points(two.score)}`],
    landedLines: [
      `Landed ${one.landings} / ${throwsPerRound}`,
      `Landed ${two.landings} / ${throwsPerRound}`,
    ],
    playAgainLabel: solo.playAgainLabel,
    toTitleLabel: solo.toTitleLabel,
    keyHint: solo.keyHint,
  };
}
