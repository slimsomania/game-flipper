/**
 * Measure the flip windows and the difficulty of the default tuning:
 * `npx tsx scripts/flip-windows.ts [name=value ...]`.
 *
 * For each water level the game draws (10% to 90% in 5% steps, from the tuning's `waterMin`,
 * `waterMax` and `waterStep`: 17 levels) it throws one bottle at every power from
 * 0 to 100 (headless, through `src/core/flipWindow.ts`) and prints two windows: the single-flip
 * window (the widest run of powers that land upright after exactly one turn) and the double-flip
 * window (the same with two turns), each as low, high, center and width, or `none`.
 *
 * Then it runs the difficulty benchmark (`src/core/difficulty.ts`: 200 random bottles, a practiced
 * and a new simulated player, both with a normal error of about 8 points of power) and prints how
 * often each lands, the best single fixed power and how often it lands, and each player's average
 * points per 10 throws. The design's targets (section 3) count landings: a new player lands about
 * 20 to 40%, a practiced player 60 to 80%, and no fixed power more than about 60%.
 *
 * Arguments of the form `name=value` override a tuning number (for example
 * `npx tsx scripts/flip-windows.ts shellDensity=0.4 throwLinearImpulse=2.5`), to try a tuning
 * before changing the defaults in `src/core/tuning.ts`.
 *
 * Sloshing water (F023, the default since F025) is a moving mass in the bottle once it comes down to
 * the table (`src/core/slosh.ts`). `--solid` (or `sloshing=0`) makes the water one solid body
 * instead, and `--sloshing` (or `sloshing=1`) turns it on. When the water model differs from the
 * default, the output starts with a line saying which one it is; otherwise it starts with the table.
 */
import { runBenchmark } from '../src/core/difficulty';
import {
  findWindows,
  sweepPowers,
  widestWindow,
  type FlipWindow,
  type SweepPoint,
} from '../src/core/flipWindow';
import { measureTableRoom, type RoomCount } from '../src/core/tableRoom';
import { isSloshing } from '../src/core/slosh';
import { DEFAULT_TUNING, type Tuning } from '../src/core/tuning';

/** Every water level the game draws: `waterMin` plus whole steps of `waterStep`, up to `waterMax`. */
const LEVELS = Array.from(
  {
    length:
      Math.round((DEFAULT_TUNING.waterMax - DEFAULT_TUNING.waterMin) / DEFAULT_TUNING.waterStep) +
      1,
  },
  (_, i) => Math.round((DEFAULT_TUNING.waterMin + i * DEFAULT_TUNING.waterStep) * 1e6) / 1e6,
);

const pad = (text: string | number, width: number): string => String(text).padStart(width);
const num = (n: number): string => (Number.isInteger(n) ? String(n) : n.toFixed(1));
const percent = (rate: number): string => `${(rate * 100).toFixed(1)}%`;

/** The overrides given as `name=value` arguments; an unknown name or a non-number is an error. */
function overridesFromArgs(args: readonly string[]): Partial<Tuning> {
  const overrides: Record<string, number> = {};
  for (const arg of args) {
    if (arg === '--sloshing' || arg === '--solid') {
      overrides.sloshing = arg === '--sloshing' ? 1 : 0;
      continue;
    }
    const [name, text] = arg.split('=');
    const value = Number(text);
    if (!name || !(name in DEFAULT_TUNING) || text === undefined || !Number.isFinite(value)) {
      console.error(`Unknown argument "${arg}": use name=value with a number from the tuning.`);
      process.exit(1);
    }
    overrides[name] = value;
  }
  return overrides as Partial<Tuning>;
}

/** The four columns of one window (low, high, center, width), or `none` in the first. */
function cells(window: FlipWindow | null): string {
  if (!window) return `${pad('none', 5)}${pad('', 5 + 7 + 6 + 3)}`; // blanks keep the columns aligned
  return [
    pad(window.low, 5),
    pad(window.high, 5),
    pad(num(window.center), 7),
    pad(window.width, 6),
  ].join(' ');
}

const started = Date.now();
const tuning = overridesFromArgs(process.argv.slice(2));
const columns = `${pad('low', 5)} ${pad('high', 5)} ${pad('center', 7)} ${pad('width', 6)}`;
const sloshing = isSloshing({ sloshing: tuning.sloshing ?? DEFAULT_TUNING.sloshing });
const note = sloshing
  ? 'sloshing: on (the water is a moving mass; see src/core/slosh.ts)'
  : 'sloshing: off (solid water: the water is one body with the bottle)';
const lines = [
  ...(sloshing !== isSloshing(DEFAULT_TUNING) ? [note] : []),
  `${pad('', 6)} ${'single flip (1 turn)'.padEnd(columns.length)}   double flip (2 turns)`,
  `${pad('water', 6)} ${columns}   ${columns}`,
];
/** Each level's sweep, kept for the benchmark, which throws at the same levels (same tuning, same results). */
const sweeps = new Map<number, SweepPoint[]>();
for (const water of LEVELS) {
  const points = sweepPowers(water, tuning);
  sweeps.set(water, points);
  const windows = findWindows(points);
  const label = `${Math.round(water * 100)}%`;
  lines.push(
    `${pad(label, 6)} ${cells(widestWindow(windows, 1))}   ${cells(widestWindow(windows, 2))}`,
  );
}
console.log(lines.map((line) => line.trimEnd()).join('\n'));

// Room on the table (F065): where throws end, for a duel's mirrored picture of the waiting bottle.
const room = measureTableRoom(LEVELS, { sweep: (water) => sweeps.get(water) ?? [] });
const roomRow = (label: string, c: RoomCount): string =>
  `  ${label.padEnd(30)} ${pad(c.throws, 6)} throws: far end ${percent(c.farEndShare)}, at the waiting picture ${percent(c.atPictureShare)}`;
console.log('');
console.log('room on the table (17 levels, powers 0 to 100; a report, nothing is asserted):');
console.log(roomRow('all throws', room.all));
console.log(roomRow('inside a 1- or 2-flip window', room.inWindows));

const result = runBenchmark({
  tuning,
  sweep: (water) => sweeps.get(water) ?? sweepPowers(water, tuning),
});
const aim = Math.round(result.newPlayerAim * 10) / 10;
// The two fixed powers are a perfect hand with no error: a ceiling for "ignore the water".
const rows: [player: string, rate: string, points: string][] = [
  [
    'practiced player (aims at each window center)',
    percent(result.practiced.landingRate),
    result.practiced.pointsPer10.toFixed(1),
  ],
  [
    `new player (one fixed power, ${aim})`,
    percent(result.newPlayer.landingRate),
    result.newPlayer.pointsPer10.toFixed(1),
  ],
  [
    `best fixed power (${result.bestFixed.power}, no error)`,
    percent(result.bestFixed.landingRate),
    result.bestFixed.pointsPer10.toFixed(1),
  ],
  [
    `best-scoring fixed power (${result.bestScoringFixed.power}, no error)`,
    percent(result.bestScoringFixed.landingRate),
    result.bestScoringFixed.pointsPer10.toFixed(1),
  ],
];
console.log('');
console.log(
  `difficulty benchmark: ${result.bottles} random bottles, seed ${result.seed}, error σ ${result.errorSigma} points`,
);
console.log(`${'player'.padEnd(58)}${pad('landing rate', 14)}${pad('points per 10', 15)}`);
for (const [player, rate, points] of rows) {
  console.log(`${player.padEnd(58)}${pad(rate, 14)}${pad(points, 15)}`);
}
// The rates above are one draw of 200 bottles; the expected rates are free of that luck (every water
// level equally likely, the error integrated over every power), and are what a tuning is judged on.
const { expected } = result;
console.log('');
console.log(
  `expected landing rates, any seed (aim ${expected.newPlayerAim.toFixed(1)}): practiced ${percent(expected.practiced)}, new player ${percent(expected.newPlayer)}`,
);
console.log(
  `expected points per 10, same error: practiced ${expected.practicedPointsPer10.toFixed(2)}, best fixed power (${expected.bestFixedAim.aim}) ${expected.bestFixedAim.pointsPer10.toFixed(2)}`,
);
const capPts = tuning.capPoints ?? DEFAULT_TUNING.capPoints;
const tipPts = tuning.capTipPoints ?? DEFAULT_TUNING.capTipPoints;
console.log(
  `worst cap farming (cap ${capPts} points, tip-over ${tipPts}): water ${Math.round(expected.worstCap.water * 100)}%, aim ${expected.worstCap.aim}, ${percent(expected.worstCap.chance)} of throws land on the cap for ${capPts} (limit 10.0%)`,
);
console.log(`(power 0 to 100 in steps of 1; ${((Date.now() - started) / 1000).toFixed(1)} s)`);
