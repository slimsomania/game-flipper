/*
 * Safe edits of a feature's bookkeeping fields, and the safety net that reconciles a session's
 * progress entry with feature_list.json.
 *
 * Agents used to edit feature_list.json by hand or with `sed` on a line number. In session 186 a
 * builder's `sed` missed its line: the progress entry said "F063 → needs_review", the list still
 * said "todo", and the harness counted the third attempt and blocked a finished, green feature.
 * `harness/feature.ts` (built on `editFeature`) prevents that; `reconcileDeclaredStatus` catches
 * it if it happens anyway. Pure functions only (tests/harness/featureEdit.test.ts).
 */
import type { Role } from './config';
import {
  STATUSES,
  applyBuilderStatus,
  type Feature,
  type FeatureList,
  type FeatureStatus,
} from './features';

export interface FeatureEdit {
  status?: string;
  notes?: string;
  appendNotes?: string;
  feedback?: string;
}

export type EditResult =
  { ok: true; list: FeatureList; before: Feature; after: Feature } | { ok: false; error: string };

/** Apply an edit to one feature's status, notes and review_feedback. Nothing else can change. */
export function editFeature(list: FeatureList, id: string, edit: FeatureEdit): EditResult {
  const index = list.features.findIndex((f) => f.id === id);
  if (index < 0) return { ok: false, error: `no feature ${id} in the list` };
  if (edit.notes !== undefined && edit.appendNotes !== undefined)
    return { ok: false, error: 'use --notes or --append-notes, not both' };
  if (edit.status !== undefined && !(STATUSES as readonly string[]).includes(edit.status))
    return {
      ok: false,
      error: `status must be one of ${STATUSES.join(', ')} (got "${edit.status}")`,
    };

  const result = structuredClone(list);
  const before = list.features[index]!;
  const after = result.features[index]!;
  if (edit.status !== undefined) after.status = edit.status as FeatureStatus;
  if (edit.notes !== undefined) after.notes = edit.notes.trim();
  if (edit.appendNotes !== undefined)
    after.notes = [after.notes.trim(), edit.appendNotes.trim()].filter(Boolean).join(' ');
  if (edit.feedback !== undefined) after.review_feedback = edit.feedback.trim();
  return { ok: true, list: result, before, after };
}

export interface DeclaredOutcome {
  status: FeatureStatus;
  /** A failing reviewer's Problems text, used only when review_feedback was left empty. */
  feedback?: string;
}

const ARROW = String.raw`(?:→|->)`;

/**
 * The outcome a session's own progress entry declares for its feature: a builder's
 * "- Status: F063 → needs_review" line, or a reviewer's "- Verdict: pass|fail". The last match
 * wins. `added` is only the text this session appended to progress.md.
 */
export function declaredOutcome(
  added: string,
  role: Role,
  featureId: string,
): DeclaredOutcome | null {
  const text = added.replace(/\r\n/g, '\n');
  if (role === 'builder') {
    const id = featureId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(String.raw`^- Status:\s*\**${id}\**\s*${ARROW}\s*\**\`?([a-z_]+)`, 'gm');
    const matches = [...text.matchAll(re)];
    const status = matches.at(-1)?.[1];
    return status && (STATUSES as readonly string[]).includes(status)
      ? { status: status as FeatureStatus }
      : null;
  }
  if (role === 'reviewer') {
    const verdicts = [...text.matchAll(/^- Verdict:\s*\**(pass|fail)\b/gim)];
    const verdict = verdicts.at(-1)?.[1]?.toLowerCase();
    if (verdict === 'pass') return { status: 'done' };
    if (verdict === 'fail') {
      const feedback = problemsText(text);
      return feedback ? { status: 'todo', feedback } : { status: 'todo' };
    }
  }
  return null;
}

/** The last "- Problems:" item of a reviewer entry, up to the next item, heading or harness line. */
function problemsText(text: string): string {
  const lines = text.split('\n');
  let start = -1;
  lines.forEach((line, i) => {
    if (line.startsWith('- Problems:')) start = i;
  });
  if (start < 0) return '';
  const out = [lines[start]!.slice('- Problems:'.length)];
  for (const line of lines.slice(start + 1)) {
    if (/^(- [A-Z][^:]{0,40}:|## |> )/.test(line)) break;
    out.push(line);
  }
  const feedback = out.join('\n').trim();
  return /^none\.?$/i.test(feedback) ? '' : feedback;
}

/**
 * If the progress entry declares a status the list doesn't have, apply it with the same rules
 * the guard uses for that role, and say so. Mutates `target`; returns a violation or null.
 */
export function reconcileDeclaredStatus(
  target: Feature,
  declared: DeclaredOutcome | null,
  role: Role,
  review: boolean,
): string | null {
  if (!declared || declared.status === target.status) return null;
  const was = target.status;
  if (role === 'builder') {
    const ignored: string[] = [];
    applyBuilderStatus(target, declared.status, review, ignored);
  } else if (role === 'reviewer' && (declared.status === 'done' || declared.status === 'todo')) {
    target.status = declared.status;
    if (declared.status === 'todo' && declared.feedback && !target.review_feedback.trim())
      target.review_feedback = declared.feedback;
  }
  if (target.status === was) return null;
  return `${target.id}: the progress entry says "${declared.status}" but feature_list.json still said "${was}" (applied "${target.status}"; use harness/feature.ts to set it)`;
}
