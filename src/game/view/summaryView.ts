import type Phaser from 'phaser';
import { detectInputKind } from '../inputKind';
import { COLORS, FONT_FAMILY } from '../theme';
import { createButton, type ButtonView } from './buttonView';
import { SUMMARY_LAYOUT } from './summaryLayout';
import {
  duelSummaryTexts,
  summaryTexts,
  type DuelSummarySide,
  type SummaryState,
} from './summaryText';

const CARD_DEPTH = 1;
const TEXT_DEPTH = 2;

export interface SummaryView {
  /** The Play again button (its click and the keyboard shortcuts do the same thing). */
  playAgain: ButtonView;
  /** The Title button: back to the title screen (click only). */
  title: ButtonView;
}

type Spot = { x: number; y: number; width: number; height: number };
type Line = (
  textY: number,
  content: string,
  size: number,
  color: string,
) => Phaser.GameObjects.Text;

/** The white card (with its shadow) and a function that adds a centered, bold line of text. */
function drawCard(scene: Phaser.Scene): Line {
  const layout = SUMMARY_LAYOUT;
  const { x, y, width, height, radius } = layout.card;
  scene.add
    .graphics()
    .setDepth(CARD_DEPTH)
    .fillStyle(COLORS.cardShadow)
    .fillRoundedRect(x - width / 2, y - height / 2 + layout.shadow, width, height, radius)
    .fillStyle(COLORS.card)
    .fillRoundedRect(x - width / 2, y - height / 2, width, height, radius);

  return (textY, content, size, color) => {
    const text = scene.add
      .text(x, textY, content, {
        fontFamily: FONT_FAMILY,
        fontSize: `${size}px`,
        fontStyle: 'bold',
        color,
      })
      .setOrigin(0.5)
      .setDepth(TEXT_DEPTH);
    if (text.width > layout.maxTextWidth) text.setScale(layout.maxTextWidth / text.width);
    return text;
  };
}

function createButtons(
  scene: Phaser.Scene,
  spots: { playAgain: Spot; title: Spot },
  labels: { playAgain: string; title: string },
  onPlayAgain: (pointer?: Phaser.Input.Pointer) => void,
  onTitle: () => void,
): SummaryView {
  const button = (spot: Spot, name: string, label: string, onActivate: () => void) =>
    createButton(scene, { ...spot, name, label, depth: TEXT_DEPTH, onActivate });
  return {
    playAgain: button(spots.playAgain, 'playAgainButton', labels.playAgain, onPlayAgain),
    title: button(spots.title, 'titleButton', labels.title, onTitle),
  };
}

/**
 * The round summary: a white card, centered on the plain light background, with "Round over", the
 * round's points as the biggest line, its landings out of its throws, the best score (with "New
 * best!" under it when this round set it), the Play again and Title buttons side by side and a line
 * about the keys (they are for Play again; Title is a click). The camera has no background, so the
 * page's gradient shows through as on the other screens; the SummaryScene hides the Game scene
 * underneath while the summary is open.
 */
export function createSummaryView(
  scene: Phaser.Scene,
  state: SummaryState,
  onPlayAgain: (pointer?: Phaser.Input.Pointer) => void,
  onTitle: () => void,
): SummaryView {
  const layout = SUMMARY_LAYOUT;
  const texts = summaryTexts(state, detectInputKind());
  const line = drawCard(scene);

  line(layout.titleY, texts.title, 40, COLORS.muted);
  line(layout.scoreY, texts.scoreLine, 96, COLORS.text);
  line(layout.landedY, texts.landedLine, 44, COLORS.text);
  line(layout.bestY, texts.bestLine, 36, COLORS.text);
  // Only a round that set a best has the note: otherwise there is no text object to see.
  if (texts.newBestLine !== null) line(layout.newBestY, texts.newBestLine, 32, COLORS.successText);

  const view = createButtons(
    scene,
    layout,
    { playAgain: texts.playAgainLabel, title: texts.toTitleLabel },
    onPlayAgain,
    onTitle,
  );
  if (texts.keyHint !== null) {
    line(layout.keyHintY, texts.keyHint, 24, COLORS.muted).setFontStyle('normal');
  }
  return view;
}

/**
 * The duel summary: the winner ("Player 1 wins!" or "Draw!", in the usual text colors) as the
 * biggest line, each player's points and landings under it, and the same two buttons. No best
 * score: a duel never counts toward it.
 */
export function createDuelSummaryView(
  scene: Phaser.Scene,
  sides: readonly [DuelSummarySide, DuelSummarySide],
  throwsPerRound: number,
  onPlayAgain: (pointer?: Phaser.Input.Pointer) => void,
  onTitle: () => void,
): SummaryView {
  const layout = SUMMARY_LAYOUT.duel;
  const texts = duelSummaryTexts(sides, throwsPerRound, detectInputKind());
  const line = drawCard(scene);

  line(layout.winnerY, texts.winnerLine, 72, COLORS.text);
  for (const i of [0, 1] as const) {
    line(layout.sideY[i], texts.sideLines[i], 48, COLORS.text);
    line(layout.landedY[i], texts.landedLines[i], 36, COLORS.muted);
  }

  const view = createButtons(
    scene,
    layout,
    { playAgain: texts.playAgainLabel, title: texts.toTitleLabel },
    onPlayAgain,
    onTitle,
  );
  if (texts.keyHint !== null) {
    line(layout.keyHintY, texts.keyHint, 24, COLORS.muted).setFontStyle('normal');
  }
  return view;
}
