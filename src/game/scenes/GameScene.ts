import Phaser from 'phaser';
import { SIM_DT } from '../../core/constants';
import { createFixedStepper } from '../../core/fixedStep';
import { Simulation, type SimSnapshot } from '../../core/simulation';
import type { SimEvent } from '../../core/events';
import { registerSimulation } from '../../debug/currentSimulation';
import { watchFrameCost } from '../../debug/frameCost';
import { markReady, testControls } from '../../debug/testHooks';
import { tuningControl } from '../../debug/tuningControl';
import { sharedSfx } from '../audio/sfx';
import { SoundPlanner } from '../audio/soundPlan';
import { saveStore } from '../storage';
import { createEffectsView, type EffectsView } from '../effects/effectsView';
import { bindGameInput } from '../gameInput';
import { bindPauseKeys } from '../pauseKeys';
import { onRotateMessageChange } from '../rotateMessage';
import { intParam } from '../urlParams';
import { createBottleShadowView, type BottleShadowView } from '../view/bottleShadowView';
import { createBottleView, type BottleView } from '../view/bottleView';
import { createCursorView, type CursorView } from '../view/cursorView';
import { createFullscreenControl } from '../view/fullscreenButtonView';
import { createDuelHudView } from '../view/duelHudView';
import { createHudView } from '../view/hudView';
import { createWaitingSideView } from '../view/waitingSideView';
import { createMuteControl } from '../view/muteButtonView';
import { createOffscreenMarkerView, type OffscreenMarkerView } from '../view/offscreenMarkerView';
import { createPauseButton } from '../view/pauseButtonView';
import { createPowerBarView, type PowerBarView } from '../view/powerBarView';
import { createReplayLabelView, type ReplayLabelView } from '../view/replayLabelView';
import { createResultView, type ResultView } from '../view/resultView';
import { mirrorMeters, mirrorX, viewPose } from '../view/mirror';
import { createTableView } from '../view/tableView';
import type { HowToData } from './HowToScene';
import type { PauseData } from './PauseScene';
import type { SummaryData } from './SummaryScene';

interface GameSceneData {
  seed?: number;
  /** Open the How to play card over the first throw (the first Play from the Title). */
  showHowTo?: boolean;
  /** 2 starts a two-player duel; 1 or nothing starts solo play. */
  players?: 1 | 2;
}

/**
 * The game scene. It shows the pattern every gameplay scene follows: the simulation
 * (src/core) owns the state; the scene steps it on a fixed clock, draws its latest snapshot,
 * and turns input into simulation calls.
 */
export class GameScene extends Phaser.Scene {
  private sim!: Simulation;
  private readonly stepper = createFixedStepper(SIM_DT);
  private bottleView!: BottleView;
  private shadowView!: BottleShadowView;
  private powerBarView!: PowerBarView;
  private resultView!: ResultView;
  private replayLabelView!: ReplayLabelView;
  private offscreenMarkerView!: OffscreenMarkerView;
  private hudView!: { update(snapshot: SimSnapshot): void };
  private cursorView!: CursorView;
  private effectsView!: EffectsView;
  private planner = new SoundPlanner();
  /** The pause overlay has been asked for and this scene is about to be paused (until it resumes). */
  private pauseRequested = false;

  constructor() {
    super('Game');
  }

  create(data: GameSceneData): void {
    const seed = data.seed ?? intParam('seed') ?? Math.floor(Math.random() * 1_000_000);
    // The developer tuning (edits and water lock from the panel) carries over to a restarted game.
    this.sim = new Simulation({
      seed,
      players: data.players === 2 ? 2 : 1,
      ...tuningControl().simulationOptions(),
    });
    this.stepper.reset();
    this.planner = new SoundPlanner(); // its knock rate limit counts this simulation's ticks
    registerSimulation(this.sim);
    this.pauseRequested = false;
    const onResume = (): void => {
      this.pauseRequested = false;
    };
    this.events.on(Phaser.Scenes.Events.RESUME, onResume);
    // A phone turned upright covers the game with a message: pause so the round waits unseen.
    const stopWatching = onRotateMessageChange((showing) => {
      if (showing && this.scene.isActive()) this.openPause();
    });
    const stopTiming = watchFrameCost(this.game);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      stopTiming();
      this.events.off(Phaser.Scenes.Events.RESUME, onResume);
      stopWatching();
      registerSimulation(null);
    });

    createTableView(this);
    // The waiting side's picture goes in before the live bottle's view, so a bottle lands in front.
    const waiting = data.players === 2 ? createWaitingSideView(this) : null;
    this.shadowView = createBottleShadowView(this);
    this.bottleView = createBottleView(this);
    this.offscreenMarkerView = createOffscreenMarkerView(this);
    this.powerBarView = createPowerBarView(this);
    this.resultView = createResultView(this);
    this.replayLabelView = createReplayLabelView(this);
    this.hudView = waiting ? createDuelHudView(this, waiting) : createHudView(this);
    this.cursorView = createCursorView(this);
    this.effectsView = createEffectsView(this);
    createPauseButton(this, 'pause', () => this.openPause());
    createMuteControl(this);
    createFullscreenControl(this);

    bindGameInput(this, this.sim);
    bindPauseKeys(this, () => this.openPause());
    this.input.keyboard?.on('keydown-H', (event: KeyboardEvent) => {
      if (!event.repeat) this.openHowTo();
    });

    this.draw(this.sim.snapshot());
    if (data.showHowTo) {
      saveStore().update({ seenHowTo: true }); // seen as it opens, so a reload doesn't show it again
      this.openHowTo();
    }
    markReady();
  }

  update(_time: number, delta: number): void {
    // The pause overlay opens next frame: step nothing more in the meantime.
    if (this.pauseRequested) return;
    if (!testControls.paused) this.stepper.advance(delta, () => this.sim.step());
    const snapshot = this.sim.snapshot();
    this.draw(snapshot);
    // What happened since the last frame (core never plays or draws anything): heard and seen.
    const events = this.sim.drainEvents();
    this.playSounds(events);
    this.effectsView.update(
      events,
      snapshot,
      this.sim.tuning,
      snapshot.duel?.active === 2 ? mirrorMeters(snapshot.bottle.x) : undefined,
    );
    if (this.sim.phase === 'roundOver') this.openSummary();
  }

  /** Make the sounds for what the simulation reported since the last frame. */
  private playSounds(events: readonly SimEvent[]): void {
    for (const cue of this.planner.plan(events, this.sim.tuning)) sharedSfx().play(cue);
  }

  /**
   * The round is over: the Summary scene opens over this one, which is paused until the summary
   * closes (a paused scene hears no keys or mouse). A key still held or a grab still on would
   * otherwise carry over to the next round, so both are let go first.
   */
  private openSummary(): void {
    this.sim.powerMeter.release();
    this.sim.mouse.cancel();
    this.effectsView.stop(); // a paused scene's camera would hold a shake's offset until it resumed
    this.scene.launch('Summary', { sim: this.sim } satisfies SummaryData);
    this.scene.pause();
  }

  /**
   * Pause (Esc, P or the corner button): the Pause scene opens over this one, which is paused
   * until the overlay closes, so the simulation stops where it is and nothing is heard until then
   * (a paused scene hears no keys or mouse). Held keys and a grab would otherwise carry on at the
   * resume, as their release is never heard, so both are let go first, as at the round summary. Not
   * while the round is over (the summary opens instead), nor when a pause is already on its way.
   */
  private openPause(): void {
    if (this.pauseRequested || this.sim.phase === 'roundOver') return;
    this.pauseRequested = true;
    this.sim.powerMeter.release();
    this.sim.mouse.cancel();
    this.effectsView.stop();
    this.scene.launch('Pause', { sim: this.sim } satisfies PauseData);
    this.scene.pause();
  }

  /**
   * H opens the How to play card over the game: the same path as `openPause` (keys and a grab let
   * go, nothing once the round is over or while a pause is on its way), with the card in place of
   * the overlay. Closing the card resumes the game exactly where it stopped.
   */
  private openHowTo(): void {
    if (this.pauseRequested || this.sim.phase === 'roundOver') return;
    this.pauseRequested = true;
    this.sim.powerMeter.release();
    this.sim.mouse.cancel();
    this.effectsView.stop();
    this.scene.launch('HowTo', { from: 'Game' } satisfies HowToData);
    this.scene.pause();
  }

  private draw(snapshot: SimSnapshot): void {
    // During the replay the bottle view draws the recorded pose instead of the live bottle.
    const { replay } = snapshot;
    const shown = replay
      ? {
          ...snapshot.bottle,
          x: replay.x,
          y: replay.y,
          angle: replay.angle,
          waterOffset: replay.waterOffset,
        }
      : snapshot.bottle;
    // Player 2's throw is simulated from the left hand like any other and only drawn mirrored.
    const mirrored = snapshot.duel?.active === 2;
    const drawn = viewPose(shown, mirrored);
    this.bottleView.update(drawn, replay ? replay.tick : snapshot.tick);
    this.shadowView.update(drawn);
    this.offscreenMarkerView.update(drawn);
    this.replayLabelView.update(replay !== null);
    this.powerBarView.update(snapshot.power, mirrored);
    this.resultView.update(snapshot.outcome, snapshot.resultSteps);
    this.hudView.update(snapshot);
    const pointer = this.input.activePointer;
    const pointerX = mirrored ? mirrorX(pointer.x) : pointer.x;
    this.cursorView.update(snapshot.dragging, this.sim.mouse.canGrab(pointerX, pointer.y));
  }
}
