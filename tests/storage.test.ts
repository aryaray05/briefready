import { describe, expect, it } from 'vitest';
import { analyzeRequest } from '../lib/analyzer';
import { makeScopeVersionSnapshot } from '../lib/scope-guard';
import type { AnalysisResult } from '../lib/types';
import {
  STORAGE_KEY,
  clearPersistedState,
  isReviewEdited,
  loadPersistedState,
  parsePersistedState,
  savePersistedState,
  serializePersistedState,
  type PersistedState,
  type StorageLike,
  type StoredWorkspace,
} from '../lib/storage';
import {
  applyQuestionChanges,
  confirmField,
  editFieldDraft,
  editFieldState,
  editFieldValue,
  initChecklist,
  initQuestionState,
  syncChecklist,
  syncQuestions,
  toEditableFields,
} from '../lib/workspace';

const TEST_NOW = '2026-12-31T12:00:00Z';
const BAKERY =
  "Hi! We need a modern website for our bakery. It should feel simple and premium, with online ordering maybe. We need it live ASAP — we'll send the photos and logo.";

function buildReview(text = BAKERY): { result: AnalysisResult; workspace: StoredWorkspace } {
  const result = analyzeRequest(text, { now: TEST_NOW });
  const fields = toEditableFields(result.fields);
  const workspace: StoredWorkspace = {
    fields,
    checklist: initChecklist(result.fields),
    ...initQuestionState(result.fields),
  };
  return { result, workspace };
}

function updateField(
  result: AnalysisResult,
  workspace: StoredWorkspace,
  key: StoredWorkspace['fields'][number]['key'],
  updater: (field: StoredWorkspace['fields'][number]) => StoredWorkspace['fields'][number]
): StoredWorkspace {
  const fields = workspace.fields.map((f) => (f.key === key ? updater(f) : f));
  return {
    ...workspace,
    ...syncQuestions(workspace, fields),
    fields,
    checklist: syncChecklist(workspace.checklist, workspace.fields, fields),
  };
}

function memoryStorage(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

function throwingStorage(): StorageLike {
  return {
    getItem: () => {
      throw new Error('storage blocked');
    },
    setItem: () => {
      throw new Error('quota exceeded');
    },
    removeItem: () => {
      throw new Error('storage blocked');
    },
  };
}

describe('Task 8 — edited review detection', () => {
  it('a fresh review is not edited', () => {
    const { result, workspace } = buildReview();
    expect(isReviewEdited(result, workspace)).toBe(false);
  });

  it('a confirmed field, an edited value, a label override or a typed draft counts as edited', () => {
    const base = buildReview();
    expect(
      isReviewEdited(base.result, updateField(base.result, base.workspace, 'pages', (f) => editFieldState(f, 'confirmed')))
    ).toBe(true);
    expect(
      isReviewEdited(
        base.result,
        updateField(base.result, base.workspace, 'deliverable', (f) => editFieldValue(f, 'Website and shop'))
      )
    ).toBe(true);
    expect(
      isReviewEdited(base.result, updateField(base.result, base.workspace, 'style', (f) => editFieldState(f, 'missing')))
    ).toBe(true);
    // Typed text that has not been confirmed yet is still the user's work.
    expect(
      isReviewEdited(base.result, updateField(base.result, base.workspace, 'pages', (f) => editFieldDraft(f, '5 pages')))
    ).toBe(true);
  });

  it('confirming a field through draft + Confirm counts as edited', () => {
    const base = buildReview();
    const next = updateField(base.result, base.workspace, 'pages', (f) =>
      confirmField(editFieldDraft(editFieldState(f, 'missing'), '5 pages'))
    );
    expect(isReviewEdited(base.result, next)).toBe(true);
  });

  it('ticking, adding or retyping a checklist row counts as edited', () => {
    const base = buildReview();
    expect(
      isReviewEdited(base.result, {
        ...base.workspace,
        checklist: base.workspace.checklist.map((item, index) => (index === 0 ? { ...item, checked: true } : item)),
      })
    ).toBe(true);
    expect(
      isReviewEdited(base.result, {
        ...base.workspace,
        checklist: [
          ...base.workspace.checklist,
          { id: 'chk-custom', text: 'Send invoice', checked: false, fieldKey: null, custom: true },
        ],
      })
    ).toBe(true);
    expect(
      isReviewEdited(base.result, {
        ...base.workspace,
        checklist: base.workspace.checklist.map((item, index) => (index === 0 ? { ...item, edited: true } : item)),
      })
    ).toBe(true);
  });

  it('editing, adding or removing a question counts as edited', () => {
    const base = buildReview();
    expect(
      isReviewEdited(base.result, {
        ...base.workspace,
        questions: base.workspace.questions.map((q, index) =>
          index === 0 ? { ...q, text: 'Rewritten question', edited: true } : q
        ),
      })
    ).toBe(true);
    expect(
      isReviewEdited(base.result, {
        ...base.workspace,
        questions: [
          ...base.workspace.questions,
          {
            id: 'q-custom',
            fieldKey: null,
            text: 'Do you have a domain?',
            originalText: 'Do you have a domain?',
            edited: false,
            custom: true,
            score: 0,
            impact: 'Added by you',
            priority: 'low',
            fieldLabel: 'Custom question',
          },
        ],
      })
    ).toBe(true);

    const withoutFirst = base.workspace.questions.slice(1);
    const afterRemove: StoredWorkspace = {
      ...base.workspace,
      ...applyQuestionChanges(base.workspace, withoutFirst),
    };
    expect(afterRemove.questions).toHaveLength(base.workspace.questions.length - 1);
    expect(afterRemove.deletedQuestionKeys.length).toBeGreaterThan(0);
    expect(isReviewEdited(base.result, afterRemove)).toBe(true);
  });
});

describe('Task 8 — persisted review round-trip', () => {
  it('serializes and parses back text, analysis result and edited workspace exactly', () => {
    const base = buildReview();
    const workspace = updateField(base.result, base.workspace, 'pages', (f) =>
      confirmField(editFieldDraft(editFieldState(f, 'missing'), '5 pages: Home, Menu'))
    );
    const state: PersistedState = { version: 1, text: BAKERY, result: base.result, workspace };
    const raw = serializePersistedState(state);
    const parsed = parsePersistedState(raw);
    expect(parsed).not.toBeNull();
    expect(parsed).toEqual(state);
    expect(parsed!.workspace!.fields.find((f) => f.key === 'pages')!.state).toBe('confirmed');
    expect(parsed!.workspace!.fields.find((f) => f.key === 'pages')!.originalState).toBe('missing');
    expect(parsed!.workspace!.checklist.some((item) => item.text === 'Home')).toBe(true);
  });

  it('round-trips a request that has been typed but not analyzed yet', () => {
    const state: PersistedState = { version: 1, text: BAKERY, result: null, workspace: null };
    expect(parsePersistedState(serializePersistedState(state))).toEqual(state);
  });

  it('rejects missing, malformed, wrong-version and tampered data', () => {
    const base = buildReview();
    const good: PersistedState = { version: 1, text: BAKERY, result: base.result, workspace: base.workspace };

    expect(parsePersistedState(null)).toBeNull();
    expect(parsePersistedState('')).toBeNull();
    expect(parsePersistedState('not json')).toBeNull();
    expect(parsePersistedState('{}')).toBeNull();
    expect(parsePersistedState(JSON.stringify({ ...good, version: 2 }))).toBeNull();
    expect(parsePersistedState(JSON.stringify({ ...good, text: 42 }))).toBeNull();
    expect(parsePersistedState(JSON.stringify({ ...good, workspace: null }))).toBeNull();
    expect(parsePersistedState(JSON.stringify({ ...good, result: { ...base.result, fields: [] } }))).toBeNull();

    // Workspace tampering: missing fields, bad checklist or bad question shapes.
    expect(
      parsePersistedState(
        JSON.stringify({ ...good, workspace: { ...base.workspace, fields: base.workspace.fields.slice(0, 3) } })
      )
    ).toBeNull();
    expect(
      parsePersistedState(
        JSON.stringify({
          ...good,
          workspace: { ...base.workspace, checklist: base.workspace.checklist.map(() => ({ id: 1 })) },
        })
      )
    ).toBeNull();
    expect(
      parsePersistedState(
        JSON.stringify({
          ...good,
          workspace: { ...base.workspace, questions: [{ id: 'x', text: 'broken' }] },
        })
      )
    ).toBeNull();
    expect(
      parsePersistedState(
        JSON.stringify({ ...good, workspace: { ...base.workspace, deletedQuestionKeys: ['not-a-field'] } })
      )
    ).toBeNull();
    expect(
      parsePersistedState(
        JSON.stringify({
          ...good,
          workspace: {
            ...base.workspace,
            fields: base.workspace.fields.map((f, i) => (i === 0 ? { ...f, originalState: 'maybe' } : f)),
          },
        })
      )
    ).toBeNull();
  });
});

describe('Task 8 — storage adapter is defensive', () => {
  it('saves, loads and clears through a storage object', () => {
    const storage = memoryStorage();
    const base = buildReview();
    const state: PersistedState = { version: 1, text: BAKERY, result: base.result, workspace: base.workspace };

    expect(loadPersistedState(storage)).toBeNull();
    savePersistedState(state, storage);
    expect(storage.data.has(STORAGE_KEY)).toBe(true);
    expect(loadPersistedState(storage)).toEqual(state);

    clearPersistedState(storage);
    expect(storage.data.has(STORAGE_KEY)).toBe(false);
    expect(loadPersistedState(storage)).toBeNull();
  });

  it('removes the stored entry when there is nothing worth saving', () => {
    const storage = memoryStorage();
    storage.data.set(STORAGE_KEY, 'old');
    savePersistedState({ version: 1, text: '', result: null, workspace: null }, storage);
    expect(storage.data.has(STORAGE_KEY)).toBe(false);
  });

  it('keeps uploaded sources when the primary request text is empty', () => {
    const storage = memoryStorage();
    const state: PersistedState = {
      version: 1,
      text: '',
      result: null,
      workspace: null,
      sourceDocuments: [{ id: 'source-1', name: 'Client chat', kind: 'txt', text: 'A detailed project request.' }],
    };

    savePersistedState(state, storage);
    expect(loadPersistedState(storage)).toEqual(state);
  });

  it('saves validated Scope Guard versions and rejects malformed snapshots', () => {
    const storage = memoryStorage();
    const base = buildReview();
    const snapshot = makeScopeVersionSnapshot(1, base.workspace.fields, [], TEST_NOW);
    const state: PersistedState = {
      version: 1,
      text: BAKERY,
      result: base.result,
      workspace: { ...base.workspace, scopeVersions: [snapshot] },
    };

    savePersistedState(state, storage);
    expect(loadPersistedState(storage)).toEqual(state);
    const tampered = JSON.parse(storage.data.get(STORAGE_KEY) ?? '{}') as { workspace: Record<string, unknown> };
    tampered.workspace.scopeVersions = [{ ...snapshot, fields: [{ key: 'budget', label: 'Budget', state: 'confirmed', value: '₹40,000' }] }];
    expect(parsePersistedState(JSON.stringify(tampered))).toBeNull();
  });

  it('ignores corrupted storage content instead of throwing', () => {
    const storage = memoryStorage();
    storage.data.set(STORAGE_KEY, '{broken json');
    expect(loadPersistedState(storage)).toBeNull();
    storage.data.set(STORAGE_KEY, JSON.stringify({ version: 1, text: 'hi', result: null, workspace: 'nope' }));
    expect(loadPersistedState(storage)).toBeNull();
  });

  it('never throws when the browser blocks storage', () => {
    const blocked = throwingStorage();
    const base = buildReview();
    expect(() =>
      savePersistedState({ version: 1, text: BAKERY, result: base.result, workspace: base.workspace }, blocked)
    ).not.toThrow();
    expect(loadPersistedState(blocked)).toBeNull();
    expect(() => clearPersistedState(blocked)).not.toThrow();
  });
});
