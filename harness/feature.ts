/**
 * Set a feature's status, notes or review_feedback in harness/state/feature_list.json without
 * hand-editing the JSON. Agents use this instead of an editor or `sed` (see lib/featureEdit.ts).
 *
 *   npx tsx harness/feature.ts F063 --status needs_review --notes "What was built and verified."
 *   npx tsx harness/feature.ts F063 --append-notes "Reviewed: …" --status done
 *   npx tsx harness/feature.ts F063 --status todo --feedback - <<'EOF'
 *   1. The problem …
 *   EOF
 *
 * A value of "-" is read from stdin (one option per call). Prints the feature's status as saved.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { editFeature, type FeatureEdit } from './lib/featureEdit';
import { parseFeatureList, serializeFeatureList } from './lib/features';
import { PATHS } from './lib/paths';

const OPTIONS: Record<string, keyof FeatureEdit> = {
  '--status': 'status',
  '--notes': 'notes',
  '--append-notes': 'appendNotes',
  '--feedback': 'feedback',
};

function fail(message: string): never {
  console.error(`harness/feature.ts: ${message}`);
  process.exit(1);
}

const [id, ...rest] = process.argv.slice(2);
if (!id || id.startsWith('-'))
  fail(
    'usage: npx tsx harness/feature.ts <FEATURE_ID> [--status S] [--notes T | --append-notes T] [--feedback T]',
  );

const edit: FeatureEdit = {};
let usedStdin = false;
for (let i = 0; i < rest.length; i += 2) {
  const key = OPTIONS[rest[i]!];
  const value = rest[i + 1];
  if (!key) fail(`unknown option ${rest[i]}`);
  if (value === undefined) fail(`${rest[i]} needs a value`);
  if (value === '-') {
    if (usedStdin) fail('only one option can read from stdin');
    usedStdin = true;
    edit[key] = readFileSync(0, 'utf8');
  } else edit[key] = value;
}
if (Object.keys(edit).length === 0) fail('nothing to change');

const parsed = parseFeatureList(readFileSync(PATHS.featureList, 'utf8'));
if (!parsed.ok) fail(`feature_list.json is invalid: ${parsed.errors.join('; ')}`);
const result = editFeature(parsed.list, id, edit);
if (!result.ok) fail(result.error);
writeFileSync(PATHS.featureList, serializeFeatureList(result.list));

const saved = parseFeatureList(readFileSync(PATHS.featureList, 'utf8'));
const now = saved.ok ? saved.list.features.find((f) => f.id === id) : undefined;
if (!now || (edit.status !== undefined && now.status !== edit.status))
  fail('the change did not save');
console.log(`${id}: status ${result.before.status} → ${now.status}`);
if (edit.notes !== undefined || edit.appendNotes !== undefined) console.log(`${id}: notes updated`);
if (edit.feedback !== undefined) console.log(`${id}: review_feedback updated`);
