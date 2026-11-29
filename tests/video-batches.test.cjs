'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const C = require('../assets/core.js');

const platforms = ['youtube', 'tiktok'];
const terms = ['تعليم الرياضيات', '#رياضيات', 'شرح الكسور', '#تعليم_الرياضيات', 'حل المعادلات'];
const category = () => ({ id: 'batch-math', title: 'رياضيات', language: 'ar', terms });
const state = options => ({ version: 1, categories: [category()], selected: ['batch-math'], options, extra: '', draft: C.defaultDraft(), session: null, savedSessions: [], samples: [] });

test('video batches group distinct terms in order without applying stored X operators', () => {
  for (const platform of platforms) {
    const plan = C.buildPlan([...terms, terms[0], terms[3]], { platform, videoBatchSize: 2, batchSize: 20, accounts: ['math_demo'], since: '2026-01-01', required: 'مدرسة', exclude: 'إعلان', language: 'ar', noReplies: true });
    assert.deepEqual(plan.terms, terms);
    assert.deepEqual(plan.batches.map(b => b.terms), [terms.slice(0, 2), terms.slice(2, 4), terms.slice(4)]);
    assert.deepEqual(plan.batches.map(b => b.query), ['تعليم الرياضيات #رياضيات', 'شرح الكسور #تعليم_الرياضيات', 'حل المعادلات']);
    assert.ok(plan.batches.every(b => !/OR|AND|from:|since:|lang:|مدرسة|إعلان/.test(b.query)));
    assert.deepEqual(plan.options.accounts, ['math_demo']);
    assert.equal(plan.options.batchSize, 20);
  }
});

test('mixed hashtags and literal punctuation survive grouped native URLs exactly once', () => {
  const input = ['#فجر_اليمن', 'عملية فجر اليمن', '#تعليم_الرياضيات', 'A&B + 25%'];
  for (const platform of platforms) {
    const batch = C.buildPlan(input, { platform, videoBatchSize: 20 }).batches[0];
    const url = new URL(batch.url);
    assert.equal(url.searchParams.get(platform === 'youtube' ? 'search_query' : 'q'), input.join(' '));
    assert.equal(url.hash, '');
    assert.equal(batch.query, input.join(' '));
    assert.deepEqual(batch.terms, input);
  }
});

test('video batch sizes accept every integer 1 to 20 and reject invalid inputs', () => {
  for (let size = 1; size <= 20; size++) assert.equal(C.normalizeOptions({ videoBatchSize: String(size) }).videoBatchSize, size);
  for (const size of [0, -1, 21, 1.5, '', 'invalid', Infinity, NaN, {}]) {
    assert.throws(() => C.buildPlan(terms, { platform: 'youtube', videoBatchSize: size }), /1 إلى 20/);
  }
});

test('grouped video searches split long queries without dropping, clipping or mutating terms', () => {
  const input = Array.from({ length: 15 }, (_, i) => 'تعليم الرياضيات المتخصص '.repeat(5) + i);
  const before = [...input];
  for (const platform of platforms) {
    const plan = C.buildPlan(input, { platform, videoBatchSize: 20 });
    assert.ok(plan.batches.length > 1);
    assert.deepEqual(plan.batches.flatMap(b => b.terms), input);
    assert.ok(plan.batches.every(b => b.query.length <= 380 && b.url.length <= 3500 && b.terms.length <= 20));
  }
  assert.deepEqual(input, before);
});

test('invalid individual terms fail the whole grouped plan rather than silently disappearing', () => {
  for (const platform of platforms) {
    for (const bad of ['a'.repeat(381), '"\\"']) {
      const input = [...terms, bad], before = [...input];
      assert.throws(() => C.buildPlan(input, { platform, videoBatchSize: 5 }), /أطول|فارغة/);
      assert.deepEqual(input, before);
    }
    assert.equal(C.buildPlan([], { platform, videoBatchSize: 5 }).batches.length, 0);
  }
});

test('changing video batch size does not alter any X query or archived X list round', () => {
  const opts = { platform: 'x', batchSize: 2, language: 'ar', accounts: ['math_demo'], exclude: 'إعلان', since: '2026-01-01' };
  assert.deepEqual(C.buildPlan(terms, { ...opts, videoBatchSize: 1 }).batches, C.buildPlan(terms, { ...opts, videoBatchSize: 20 }).batches);
  const archive = C.buildPlan(terms, { ...opts, type: 'lists', videoBatchSize: 20 });
  assert.deepEqual(archive.batches.map(b => b.query), terms);
  assert.ok(archive.batches.every(b => new URL(b.url).searchParams.get('f') === 'list'));
});

test('legacy video sessions retain exact URLs, indexes and opened marks after import', () => {
  for (const platform of platforms) {
    // Literal pre-1.1 options intentionally omit videoBatchSize.
    const options = { platform, batchSize: 20, type: 'latest' }, s = state(options);
    s.categories[0].preset = options;
    s.session = { terms, options, index: 3, opened: [1, 3], startedAt: '2026-11-29' };
    s.savedSessions = [{ ...s.session, id: 'legacy-session', name: 'جلسة قديمة', savedAt: '2026-11-29' }];
    const restored = C.parseArchive(JSON.stringify({ format: 'research-hunter-general-backup', version: 1, categories: s.categories, state: s })).state;
    assert.equal(restored.options.videoBatchSize, 1);
    assert.equal(restored.categories[0].preset.videoBatchSize, 1);
    for (const session of [restored.session, restored.savedSessions[0]]) {
      assert.equal(session.index, 3);
      assert.deepEqual(session.opened, [1, 3]);
      const plan = C.buildPlan(session.terms, session.options);
      assert.deepEqual(plan.batches.map(b => b.url), terms.map(t => C.searchUrl(t, 'latest', platform)));
    }
  }
});

test('new grouped sessions and category presets round-trip through both full and library backups', () => {
  for (const platform of platforms) {
    const options = C.normalizeOptions({ platform, videoBatchSize: 2, batchSize: 12 }), s = state(options);
    s.categories[0].preset = options;
    s.session = { terms, options, index: 2, opened: [0, 2], startedAt: '2026-11-29' };
    s.savedSessions = [{ ...s.session, id: 'grouped-session', name: 'جلسة مجمعة', savedAt: '2026-11-29' }];
    const restored = C.parseArchive(JSON.stringify(C.backupArchive(s))).state;
    for (const value of [restored.options, restored.session.options, restored.savedSessions[0].options, restored.categories[0].preset]) {
      assert.equal(value.videoBatchSize, 2);
      assert.equal(value.batchSize, 12);
    }
    assert.equal(restored.session.index, 2);
    assert.deepEqual(restored.savedSessions[0].opened, [0, 2]);
    assert.deepEqual(C.buildPlan(restored.session.terms, restored.session.options).batches, C.buildPlan(terms, options).batches);
    const library = C.parseArchive(JSON.stringify(C.webLibraryArchive(s.categories, ['batch-math'])));
    assert.equal(library.categories[0].preset.videoBatchSize, 2);
  }
});

test('current size changes mark context stale while leaving saved round contents intact', () => {
  const old = C.buildPlan(terms, { platform: 'youtube', videoBatchSize: 2 });
  const session = { terms: old.terms, options: old.options, index: 1 }, before = JSON.stringify(session);
  assert.equal(C.isSessionStale(session, C.buildPlan(terms, { platform: 'youtube', videoBatchSize: 5 })), true);
  assert.equal(JSON.stringify(session), before);
  assert.deepEqual(C.buildPlan(session.terms, session.options).batches[1].terms, terms.slice(2, 4));
});

test('CSV and sample replay preserve the whole grouped query and platform destination', () => {
  for (const platform of platforms) {
    const plan = C.buildPlan(terms, { platform, videoBatchSize: 3 }), csv = C.planCSV(plan);
    for (const batch of plan.batches) {
      assert.ok(csv.includes(batch.url));
      const sample = C.validateSample({ platform, label: 'مراجعة دفعة', query: batch.query, reviewed: 10, relevant: 7 });
      assert.equal(C.searchUrl(sample.query, sample.type, sample.platform), batch.url);
    }
  }
});

test('every supported video size preserves coverage and enforces the total input limit', () => {
  const input = Array.from({ length: 43 }, (_, i) => i % 2 ? '#رياضيات_' + i : 'تعليم الرياضيات ' + i);
  for (const platform of platforms) {
    for (let size = 1; size <= 20; size++) {
      const plan = C.buildPlan([...input, input[0]], { platform, videoBatchSize: size });
      assert.deepEqual(plan.batches.flatMap(b => b.terms), input);
      assert.ok(plan.batches.every(b => b.terms.length <= size && b.query.length <= 380 && b.url.length <= 3500));
    }
    assert.throws(() => C.buildPlan(Array.from({ length: 2001 }, (_, i) => 'مصطلح ' + i), { platform, videoBatchSize: 20 }), /2000/);
  }
});
