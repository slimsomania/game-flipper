import { describe, expect, it } from 'vitest';
import { duelSummaryTexts } from '../../src/game/view/summaryText';

const side = (score: number, landings: number) => ({ score, landings });

describe('duelSummaryTexts', () => {
  it('names the player with more points as the winner', () => {
    expect(duelSummaryTexts([side(9, 5), side(4, 4)], 10).winnerLine).toBe('Player 1 wins!');
    expect(duelSummaryTexts([side(4, 4), side(9, 5)], 10).winnerLine).toBe('Player 2 wins!');
  });

  it('wins on points, not landings', () => {
    expect(duelSummaryTexts([side(8, 3), side(7, 7)], 10).winnerLine).toBe('Player 1 wins!');
  });

  it('calls equal points a draw, even with different landings', () => {
    expect(duelSummaryTexts([side(6, 3), side(6, 6)], 10).winnerLine).toBe('Draw!');
    expect(duelSummaryTexts([side(0, 0), side(0, 0)], 10).winnerLine).toBe('Draw!');
  });

  it('gives each player a line with their name and points, and their landings', () => {
    const texts = duelSummaryTexts([side(11, 7), side(1, 1)], 10);
    expect(texts.sideLines).toEqual(['Player 1: 11 points', 'Player 2: 1 point']);
    expect(texts.landedLines).toEqual(['Landed 7 / 10', 'Landed 1 / 10']);
    expect(texts).toMatchObject({ playAgainLabel: 'Play again', toTitleLabel: 'Title' });
  });

  it('has the solo summary’s keys, none on a touch device, and no best line', () => {
    expect(duelSummaryTexts([side(1, 1), side(0, 0)], 10).keyHint).toBe('or press Enter or Space');
    expect(duelSummaryTexts([side(1, 1), side(0, 0)], 10, 'touch').keyHint).toBeNull();
    expect(Object.keys(duelSummaryTexts([side(1, 1), side(0, 0)], 10))).not.toContain('bestLine');
  });
});
