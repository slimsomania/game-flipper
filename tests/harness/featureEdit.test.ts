import { describe, expect, it } from 'vitest';
import {
  declaredOutcome,
  editFeature,
  reconcileDeclaredStatus,
} from '../../harness/lib/featureEdit';
import type { Feature, FeatureList } from '../../harness/lib/features';

function feature(id: string, overrides: Partial<Feature> = {}): Feature {
  return {
    id,
    milestone: 'M1',
    category: 'gameplay',
    title: `Feature ${id}`,
    description: 'Does a thing.',
    acceptance: ['It works'],
    depends_on: [],
    status: 'todo',
    attempts: 0,
    notes: '',
    review_feedback: '',
    ...overrides,
  };
}

const list = (...features: Feature[]): FeatureList => ({
  project: 'Flipper',
  milestones: [{ id: 'M1', title: 'One', goal: 'Goal' }],
  features,
});

// The builder entry of session 186, whose status edit missed feature_list.json.
const SESSION_186 = `
## Session 186 · builder · F063 Put the 1 Player and 2 Players buttons on the Title
- Did: Review fix. howToText.ts line 5 now states all four design points.
- Verified: npm run format, typecheck, npm test 1020/1020.
- Status: F063 → needs_review
- Issues / follow-ups: none
- Next: reviewer re-checks the card line and the desktop fit test.
`;

describe('editFeature', () => {
  it('changes only status, notes and review_feedback of the named feature', () => {
    const before = list(feature('F001'), feature('F002', { notes: 'Old.' }));
    const r = editFeature(before, 'F002', { status: 'needs_review', notes: ' New notes. ' });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.list.features[1]).toEqual({
      ...before.features[1],
      status: 'needs_review',
      notes: 'New notes.',
    });
    expect(r.list.features[0]).toEqual(before.features[0]);
    expect(before.features[1]!.status).toBe('todo');
  });

  it('appends notes with a space and sets feedback', () => {
    const r = editFeature(list(feature('F001', { notes: 'Built it.' })), 'F001', {
      appendNotes: 'Reviewed: tests pass.',
      feedback: '1. Fix it.\n',
    });
    expect(r.ok && r.after.notes).toBe('Built it. Reviewed: tests pass.');
    expect(r.ok && r.after.review_feedback).toBe('1. Fix it.');
  });

  it('rejects an unknown feature, an unknown status and notes given twice', () => {
    const l = list(feature('F001'));
    expect(editFeature(l, 'F009', { status: 'done' }).ok).toBe(false);
    expect(editFeature(l, 'F001', { status: 'finished' }).ok).toBe(false);
    expect(editFeature(l, 'F001', { notes: 'a', appendNotes: 'b' }).ok).toBe(false);
  });
});

describe('declaredOutcome', () => {
  it("reads the builder's Status line for its own feature", () => {
    expect(declaredOutcome(SESSION_186, 'builder', 'F063')).toEqual({ status: 'needs_review' });
    expect(declaredOutcome(SESSION_186, 'builder', 'F064')).toBeNull();
    expect(declaredOutcome('- Status: F010 -> todo (part 1 of 2)', 'builder', 'F010')).toEqual({
      status: 'todo',
    });
    expect(declaredOutcome('- Status: **F010** → `blocked`', 'builder', 'F010')).toEqual({
      status: 'blocked',
    });
  });

  it('ignores a Status line that names no known status, and takes the last one', () => {
    expect(declaredOutcome('- Status: F010 → <new status>', 'builder', 'F010')).toBeNull();
    const two = '- Status: F010 → todo\n...\n- Status: F010 → needs_review\n';
    expect(declaredOutcome(two, 'builder', 'F010')).toEqual({ status: 'needs_review' });
  });

  it("reads the reviewer's verdict and, on a fail, its Problems", () => {
    expect(declaredOutcome('- Verdict: pass\n- Problems: none\n', 'reviewer', 'F001')).toEqual({
      status: 'done',
    });
    const fail =
      '- Verdict: fail\n- Evidence: ran it.\n- Problems: (1) The line is short.\n  (2) Add a test.\n- Notes for later: x\n';
    expect(declaredOutcome(fail, 'reviewer', 'F001')).toEqual({
      status: 'todo',
      feedback: '(1) The line is short.\n  (2) Add a test.',
    });
    expect(declaredOutcome('- Verdict: fail\n- Problems: none\n', 'reviewer', 'F001')).toEqual({
      status: 'todo',
    });
  });

  it('declares nothing for other roles or an entry without the line', () => {
    expect(declaredOutcome(SESSION_186, 'maintainer', 'F063')).toBeNull();
    expect(declaredOutcome('- Did: things', 'builder', 'F063')).toBeNull();
  });
});

describe('reconcileDeclaredStatus', () => {
  it('applies the status the builder declared but did not save (session 186)', () => {
    const target = feature('F063', { attempts: 2 });
    const v = reconcileDeclaredStatus(
      target,
      declaredOutcome(SESSION_186, 'builder', 'F063'),
      'builder',
      true,
    );
    expect(target.status).toBe('needs_review');
    expect(v).toMatch(/F063.*needs_review.*todo/);
  });

  it('changes nothing when the list already matches or nothing is declared', () => {
    const target = feature('F063', { status: 'needs_review' });
    expect(reconcileDeclaredStatus(target, { status: 'needs_review' }, 'builder', true)).toBeNull();
    expect(reconcileDeclaredStatus(target, null, 'builder', true)).toBeNull();
    expect(target.status).toBe('needs_review');
  });

  it("keeps the builder's limits: done becomes needs_review when review is on", () => {
    const target = feature('F001');
    reconcileDeclaredStatus(target, { status: 'done' }, 'builder', true);
    expect(target.status).toBe('needs_review');
  });

  it("applies a reviewer's fail with its Problems only when feedback was left empty", () => {
    const empty = feature('F001', { status: 'needs_review' });
    reconcileDeclaredStatus(empty, { status: 'todo', feedback: '(1) Fix.' }, 'reviewer', true);
    expect(empty).toMatchObject({ status: 'todo', review_feedback: '(1) Fix.' });

    const written = feature('F001', { status: 'needs_review', review_feedback: '1. Mine.' });
    reconcileDeclaredStatus(written, { status: 'todo', feedback: '(1) Fix.' }, 'reviewer', true);
    expect(written.review_feedback).toBe('1. Mine.');
  });

  it('never lets a reviewer declaration set needs_review or blocked', () => {
    const target = feature('F001', { status: 'needs_review' });
    expect(reconcileDeclaredStatus(target, { status: 'blocked' }, 'reviewer', true)).toBeNull();
    expect(target.status).toBe('needs_review');
  });
});
