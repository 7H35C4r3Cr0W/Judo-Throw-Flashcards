/* Run with:  node --test tests/
   No dependencies — uses Node's built-in test runner. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const require = createRequire(import.meta.url);
const C = require("../js/core.js");
const DATA = require("../js/data.js");
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

const { THROWS, WAZA, TECHNIQUES, CATEGORIES, KYU_GROUPS, MOVED_TERMS,
  BELT_ORDER, BELT_META, MODES, TERMS, TERM_CATEGORIES, ATJA_KYU } = DATA;

/* ── Data integrity ─────────────────────────────────────────── */

test("data: exactly 53 throws", () => {
  assert.equal(THROWS.length, 53);
});

test("data: names, images, and kanji are unique and non-empty", () => {
  const names = new Set(), imgs = new Set();
  for (const t of THROWS) {
    assert.ok(t.name && t.english && t.kanji && t.img, `incomplete entry: ${t.name}`);
    assert.ok(!names.has(t.name), `duplicate name: ${t.name}`);
    assert.ok(!imgs.has(t.img), `duplicate image: ${t.img}`);
    names.add(t.name);
    imgs.add(t.img);
  }
});

test("data: every belt is a known belt with metadata", () => {
  for (const t of THROWS) {
    assert.ok(BELT_ORDER.includes(t.belt), `unknown belt ${t.belt} on ${t.name}`);
    assert.ok(BELT_META[t.belt], `no metadata for belt ${t.belt}`);
  }
});

test("data: belt ↔ group mapping is consistent", () => {
  const groupOf = {
    Yellow: "Dai Ikkyo", Orange: "Dai Nikyo", Green: "Dai Sankyo",
    Blue: "Dai Yonkyo", Brown: "Dai Gokyo", Preserved: "Habukareta Waza",
    Shinmeisho: "Shinmeisho no Waza"
  };
  for (const t of THROWS) {
    assert.equal(t.group, groupOf[t.belt], `${t.name}: group ${t.group} vs belt ${t.belt}`);
  }
});

test("data: 17 chokes, arm locks and breakfalls join the throws as 70 technique cards", () => {
  assert.equal(WAZA.length, 17);
  assert.equal(TECHNIQUES.length, 70);
  assert.deepEqual(TECHNIQUES, THROWS.concat(WAZA));
  const perCat = {};
  for (const t of TECHNIQUES) perCat[t.cat] = (perCat[t.cat] || 0) + 1;
  assert.deepEqual(perCat, { nage: 53, shime: 8, kansetsu: 5, ukemi: 4 });
  assert.deepEqual(CATEGORIES.map((c) => c.key), ["nage", "shime", "kansetsu", "ukemi"]);
  for (const c of CATEGORIES) {
    assert.ok(c.label && c.sub && c.noun && c.color, `incomplete category: ${c.key}`);
  }
});

test("data: the non-throw cards are complete, and unique against every other card", () => {
  const names = new Set(), kanji = new Set(), english = new Set(), photos = new Set();
  const labelOf = Object.fromEntries(CATEGORIES.map((c) => [c.key, c.label]));
  for (const t of TECHNIQUES) {
    assert.ok(t.name && t.english && t.kanji && t.group, `incomplete entry: ${t.name}`);
    for (const [set, v, what] of [[names, t.name.toLowerCase(), "name"], [kanji, t.kanji, "kanji"], [english, t.english.toLowerCase(), "english"]]) {
      // unique meanings and kanji keep every multiple-choice question single-answer
      assert.ok(!set.has(v), `duplicate ${what}: ${v}`);
      set.add(v);
    }
  }
  for (const t of WAZA) {
    assert.notEqual(t.cat, "nage", `${t.name} is filed under throws`);
    assert.equal(t.group, labelOf[t.cat], `${t.name}: group must be its category label`);
    assert.equal(t.img, undefined, `${t.name}: photo cards carry .photos, not .img`);
    assert.equal(t.belt, undefined, `${t.name}: gokyo belts are for throws only`);
    assert.ok(Array.isArray(t.photos), `${t.name}: photos must be a list (empty until they are added)`);
    assert.ok(t.photos.length >= 1 && t.photos.length <= 3, `${t.name}: expected 1–3 club photos`);
    assert.ok(t.note && t.note.length > 20, `${t.name}: needs a how-it-is-done note`);
    for (const ph of t.photos) {
      assert.ok(existsSync(path.join(ROOT, ph)), `missing photo: ${ph}`);
      assert.ok(!photos.has(ph), `photo used twice: ${ph}`);
      photos.add(ph);
    }
    if (t.ref) {
      // a reference picture must carry what its license needs: author, license, source page
      assert.ok(existsSync(path.join(ROOT, t.ref.src)), `missing reference image: ${t.ref.src}`);
      assert.ok(t.ref.by && t.ref.license && /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/.test(t.ref.url), `${t.name}: incomplete reference credit`);
    }
    for (const a of t.aka || []) {
      assert.ok(!names.has(a.toLowerCase()), `${t.name}: alias "${a}" is another card's name`);
    }
  }
});

test("data: every card sits in exactly one kyu group, as the ATJA form grades it", () => {
  const perKyu = {};
  for (const t of TECHNIQUES) {
    const k = C.kyuOf(t);
    assert.ok(KYU_GROUPS.some((g) => g.kyu === k), `${t.name}: no kyu group ${k}`);
    perKyu[k] = (perKyu[k] || 0) + 1;
  }
  assert.deepEqual(perKyu, { 0: 27, 1: 7, 2: 6, 3: 6, 4: 6, 5: 10, 6: 8 });
  assert.deepEqual(KYU_GROUPS.map((g) => g.kyu), [6, 5, 4, 3, 2, 1, 0]);
  // only throws exist outside the kyu exam
  for (const t of WAZA) assert.ok(C.kyuOf(t) >= 1, `${t.name} has no kyu grade`);
  // the katame-waza and ukemi rows of the exam form, grade by grade
  const kyu = Object.fromEntries(WAZA.map((t) => [t.name, t.atja.kyu]));
  assert.deepEqual(kyu, {
    "Hadaka Jime": 6, "Nami Juji Jime": 5, "Kata Juji Jime": 5, "Gyaku Juji Jime": 5,
    "Okuri Eri Jime": 4, "Kataha Jime": 3, "Ryote Jime": 2, "Sankaku Jime": 1,
    "Ude Garami": 5, "Ude Gatame": 4, "Ude Juji Gatame": 3, "Ude Hiza Gatame": 2, "Ude Sankaku Gatame": 1,
    "Koho Ukemi": 6, "Yoko Ukemi": 6, "Mae Ukemi": 5, "Zenpo Kaiten": 5
  });
  const by = (n) => WAZA.find((t) => t.name === n);
  assert.equal(by("Kataha Jime").atja.english, "Single Shoulder Choke"); // the form's own wording
  assert.equal(by("Zenpo Kaiten").atja.english, "Forward Rolls");
});

test("data: every referenced GIF exists on disk", () => {
  for (const t of THROWS) {
    assert.ok(existsSync(path.join(ROOT, t.img)), `missing file: ${t.img}`);
  }
});

test("data: group sizes match the canonical syllabus (full Gokyo, 5 Shinmeisho)", () => {
  const count = {};
  for (const t of THROWS) count[t.group] = (count[t.group] || 0) + 1;
  assert.deepEqual(count, {
    "Dai Ikkyo": 8, "Dai Nikyo": 8, "Dai Sankyo": 8,
    "Dai Yonkyo": 8, "Dai Gokyo": 8, "Habukareta Waza": 8,
    "Shinmeisho no Waza": 5
  });
});

test("service worker: precache lists exist on disk and cover every data.js GIF", () => {
  const sw = readFileSync(path.join(ROOT, "sw.js"), "utf8");
  const urls = [...sw.matchAll(/"((?:images|css|js|icons)\/[^"]+|[a-z_.-]+\.(?:html|js|jpg|webmanifest|svg|png))"/g)]
    .map((m) => m[1]);
  assert.ok(urls.includes("index.html") && urls.includes("js/app.js"), "app shell present");
  for (const u of urls) {
    assert.ok(existsSync(path.join(ROOT, u)), `sw.js precaches missing file: ${u}`);
  }
  for (const t of THROWS) {
    assert.ok(urls.includes(t.img), `data.js GIF not precached by sw.js: ${t.img}`);
  }
  for (const t of WAZA) {
    for (const ph of t.photos) assert.ok(urls.includes(ph), `data.js photo not precached by sw.js: ${ph}`);
    if (t.ref) assert.ok(urls.includes(t.ref.src), `reference image not precached by sw.js: ${t.ref.src}`);
  }
});

test("data: all four quiz modes have display metadata", () => {
  for (const k of ["image-to-name", "english-to-name", "name-to-english", "smart"]) {
    assert.ok(MODES[k] && MODES[k].title && MODES[k].label, `mode ${k}`);
  }
});

/* ── Utilities ──────────────────────────────────────────────── */

test("shuffle: returns a permutation and does not mutate the input", () => {
  const input = [1, 2, 3, 4, 5, 6, 7, 8];
  const copy = input.slice();
  const out = C.shuffle(input);
  assert.deepEqual(input, copy);
  assert.deepEqual([...out].sort((a, b) => a - b), copy);
});

test("shuffle: deterministic with a seeded rng", () => {
  let calls = 0;
  const rng = () => ((calls++ * 37) % 100) / 100;
  const a = C.shuffle([1, 2, 3, 4, 5], rng);
  calls = 0;
  const b = C.shuffle([1, 2, 3, 4, 5], rng);
  assert.deepEqual(a, b);
});

test("escapeHtml escapes all dangerous characters", () => {
  assert.equal(C.escapeHtml(`<img src="x" onerror='a&b'>`),
    "&lt;img src=&quot;x&quot; onerror=&#39;a&amp;b&#39;&gt;");
  assert.equal(C.escapeHtml(123), "123");
});

test("clamp bounds values", () => {
  assert.equal(C.clamp(10, 1, 5), 5);
  assert.equal(C.clamp(-3, 1, 5), 1);
  assert.equal(C.clamp(3, 1, 5), 3);
});

test("fmtDuration formats m:ss", () => {
  assert.equal(C.fmtDuration(0), "0:00");
  assert.equal(C.fmtDuration(65000), "1:05");
  assert.equal(C.fmtDuration(-500), "0:00");
  assert.equal(C.fmtDuration(3600000), "60:00");
});

test("fmtRelative buckets", () => {
  const now = 1_700_000_000_000;
  assert.equal(C.fmtRelative(now - 10_000, now), "just now");
  assert.equal(C.fmtRelative(now - 5 * 60_000, now), "5m ago");
  assert.equal(C.fmtRelative(now - 3 * 3_600_000, now), "3h ago");
  assert.equal(C.fmtRelative(now - 2 * 86_400_000, now), "2d ago");
  // ≥7 days falls back to a locale date string
  assert.match(C.fmtRelative(now - 10 * 86_400_000, now), /\d/);
});

/* ── Deck building ──────────────────────────────────────────── */

test("buildDeck: 'all' returns the whole pool, numbers slice, junk falls back", () => {
  const pool = THROWS.slice(0, 12);
  assert.equal(C.buildDeck(pool, "all").length, 12);
  assert.equal(C.buildDeck(pool, "10").length, 10);
  assert.equal(C.buildDeck(pool, "20").length, 12); // clamped to pool
  assert.equal(C.buildDeck(pool, "garbage").length, 12);
  assert.equal(C.buildDeck(pool, "-5").length, 12);
});

test("pickDistinct: n distinct items, never the correct answer", () => {
  const correct = THROWS[0];
  const out = C.pickDistinct(THROWS, correct, 3, (t) => t.name);
  assert.equal(out.length, 3);
  const keys = new Set(out.map((t) => t.name));
  assert.equal(keys.size, 3);
  assert.ok(!keys.has(correct.name));
});

test("pickSmartDistractors: distinct, excludes correct, prefers confusable throws", () => {
  const osotoGari = THROWS.find((t) => t.name === "Osoto Gari");
  const out = C.pickSmartDistractors(THROWS, osotoGari, 3, (t) => t.name, () => 0);
  assert.equal(out.length, 3);
  assert.ok(!out.some((t) => t.name === "Osoto Gari"));
  // with zero jitter every pick must be related: shared name stem, group, or belt
  for (const t of out) {
    const related =
      t.name.split(" ")[0] === "Osoto" ||
      t.name.split(" ").pop() === "Gari" ||
      t.group === osotoGari.group ||
      t.belt === osotoGari.belt;
    assert.ok(related, `${t.name} is unrelated to Osoto Gari`);
  }
});

test("pickSmartDistractors: a choke, lock or breakfall is only offered against its own kind", () => {
  for (const t of WAZA) {
    for (let i = 0; i < 20; i++) {
      const out = C.pickSmartDistractors(TECHNIQUES, t, 3, (x) => x.name);
      assert.equal(out.length, 3);
      assert.ok(out.every((x) => x.cat === t.cat), `${t.name} offered against ${out.map((x) => x.name)}`);
    }
  }
  // …and a throw never gets a choke as a wrong answer, however alike the names
  const kataGuruma = THROWS.find((t) => t.name === "Kata Guruma");
  for (let i = 0; i < 50; i++) {
    const out = C.pickSmartDistractors(TECHNIQUES, kataGuruma, 3, (x) => x.name);
    assert.ok(out.every((x) => x.cat === "nage"));
  }
});

test("pickSmartDistractors: works when pool is tiny", () => {
  const pool = THROWS.slice(0, 3);
  const out = C.pickSmartDistractors(pool, pool[0], 3, (t) => t.name);
  assert.equal(out.length, 2); // only two other candidates exist
});

test("pickTermDistractors: distinct, excludes correct, prefers same category", () => {
  const ippon = TERMS.find((t) => t.term === "Ippon");
  const out = C.pickTermDistractors(TERMS, ippon, 3, (t) => t.term, () => 0);
  assert.equal(out.length, 3);
  const keys = new Set(out.map((t) => t.term));
  assert.equal(keys.size, 3);
  assert.ok(!keys.has("Ippon"));
  // zero jitter → every pick must be from the same category (Scoring has 6 terms → 3 distractors)
  assert.ok(out.every((t) => t.category === ippon.category));
});

test("pickTermDistractors: dedupes by the key fn and survives a tiny pool", () => {
  const pool = TERMS.slice(0, 3);
  const out = C.pickTermDistractors(pool, pool[0], 3, (t) => t.english);
  assert.equal(out.length, 2); // only two other candidates
  assert.ok(!out.some((t) => t.english === pool[0].english));
});

/* ── Stats aggregation ──────────────────────────────────────── */

test("aggregateLifetime: empty and populated history", () => {
  assert.deepEqual(C.aggregateLifetime([]), {
    tests: 0, totalQuestions: 0, totalCorrect: 0, accuracy: null, bestStreak: 0
  });
  const agg = C.aggregateLifetime([
    { total: 10, score: 8, bestStreak: 5 },
    { total: 10, score: 6, bestStreak: 9 }
  ]);
  assert.equal(agg.tests, 2);
  assert.equal(agg.totalQuestions, 20);
  assert.equal(agg.totalCorrect, 14);
  assert.equal(agg.accuracy, 0.7);
  assert.equal(agg.bestStreak, 9);
});

test("masteredCount: ≥80% over 3+ attempts", () => {
  const stats = {
    [THROWS[0].name]: { seen: 3, correct: 3 },  // mastered
    [THROWS[1].name]: { seen: 5, correct: 4 },  // mastered (80%)
    [THROWS[2].name]: { seen: 2, correct: 2 },  // too few attempts
    [THROWS[3].name]: { seen: 4, correct: 3 }   // 75%
  };
  assert.equal(C.masteredCount(stats, THROWS), 2);
});

test("computeFocus: weakest first, excludes perfect and barely-seen", () => {
  const stats = {
    [THROWS[0].name]: { seen: 4, correct: 1 },  // 25%
    [THROWS[1].name]: { seen: 4, correct: 3 },  // 75%
    [THROWS[2].name]: { seen: 4, correct: 4 },  // perfect → excluded
    [THROWS[3].name]: { seen: 1, correct: 0 }   // seen < 2 → excluded
  };
  const rows = C.computeFocus(stats, THROWS, 6);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].t.name, THROWS[0].name);
  assert.equal(rows[1].t.name, THROWS[1].name);
});

/* ── Spaced repetition ──────────────────────────────────────── */

test("srsOnAnswer: correct promotes, wrong demotes to box 1", () => {
  const now = 1_700_000_000_000;
  const fresh = C.srsOnAnswer(undefined, true, now);
  assert.equal(fresh.box, 2);
  assert.equal(fresh.due, now + 1 * C.DAY_MS);

  const top = C.srsOnAnswer({ box: 5 }, true, now);
  assert.equal(top.box, 5); // capped
  assert.equal(top.due, now + 14 * C.DAY_MS);

  const missed = C.srsOnAnswer({ box: 4 }, false, now);
  assert.equal(missed.box, 1);
  assert.equal(missed.due, now); // box 1 is due immediately
});

test("srsIsDue: unseen entries are due, future entries are not", () => {
  const now = 1_700_000_000_000;
  assert.equal(C.srsIsDue(undefined, now), true);
  assert.equal(C.srsIsDue({ due: now + 1000 }, now), false);
  assert.equal(C.srsIsDue({ due: now - 1000 }, now), true);
});

test("buildSmartDeck: due before unseen before strong, weakest-first tail", () => {
  const now = 1_700_000_000_000;
  const [a, b, c, d] = THROWS;
  const srs = {
    [a.name]: { box: 2, due: now - C.DAY_MS },       // overdue
    [c.name]: { box: 3, due: now + 5 * C.DAY_MS },   // not due
    [d.name]: { box: 3, due: now + 5 * C.DAY_MS }    // not due
  };
  const stats = {
    [a.name]: { seen: 4, correct: 2 },
    [c.name]: { seen: 4, correct: 4 },   // strong
    [d.name]: { seen: 4, correct: 1 }    // weak
  };
  const deck = C.buildSmartDeck([a, b, c, d], srs, stats, "all", now);
  assert.equal(deck[0].name, a.name);          // due first
  assert.equal(deck[1].name, b.name);          // unseen next
  assert.equal(deck[2].name, d.name);          // weakest of the rest
  assert.equal(deck[3].name, c.name);
  assert.equal(C.buildSmartDeck([a, b, c, d], srs, stats, "2", now).length, 2);
});

test("buildSmartDeck: legacy stats-only throws are 'rest', not due (consistent with countDue)", () => {
  const now = 1_700_000_000_000;
  const [a, b] = THROWS;
  // a: quizzed in the old app (stats) but never scheduled (no srs entry)
  const deck = C.buildSmartDeck([a, b], {}, { [a.name]: { seen: 4, correct: 1 } }, "all", now);
  assert.equal(deck[0].name, b.name); // unseen first
  assert.equal(deck[1].name, a.name); // stats-only goes to the weakness-sorted tail
  assert.equal(C.countDue([a, b], {}, now), 0); // and countDue agrees: nothing scheduled → nothing due
});

test("countDue counts only scheduled-and-due entries", () => {
  const now = 1_700_000_000_000;
  const srs = {
    [THROWS[0].name]: { box: 1, due: now - 1 },
    [THROWS[1].name]: { box: 4, due: now + C.DAY_MS }
  };
  assert.equal(C.countDue(THROWS, srs, now), 1);
});

test("SRS functions accept a keyFn so terms can be keyed by .term", () => {
  const now = 1_700_000_000_000;
  const items = [{ term: "A" }, { term: "B" }, { term: "C" }];
  const key = (t) => t.term;
  const srs = { A: { box: 2, due: now - C.DAY_MS }, C: { box: 3, due: now + 5 * C.DAY_MS } };
  const stats = { A: { seen: 4, correct: 1 }, C: { seen: 4, correct: 4 } };

  assert.equal(C.countDue(items, srs, now, key), 1);

  const deck = C.buildSmartDeck(items, srs, stats, "all", now, undefined, key);
  assert.deepEqual(deck.map((t) => t.term), ["A", "B", "C"]); // due, unseen, rest

  assert.equal(C.masteredCount({ A: { seen: 3, correct: 3 }, B: { seen: 3, correct: 1 } }, items, key), 1);

  const focus = C.computeFocus({ A: { seen: 4, correct: 1 }, C: { seen: 4, correct: 4 } }, items, 6, key);
  assert.equal(focus.length, 1);        // C is perfect → excluded
  assert.equal(focus[0].t.term, "A");
});

test("fmtDueBreakdown: splits the combined due count into techniques and terms", () => {
  assert.equal(C.fmtDueBreakdown(0, 0), "all caught up");
  assert.equal(C.fmtDueBreakdown(12, 5), "12 techniques · 5 terms");
  assert.equal(C.fmtDueBreakdown(1, 1), "1 technique · 1 term");
  assert.equal(C.fmtDueBreakdown(3, 0), "3 techniques · tap to drill");
  assert.equal(C.fmtDueBreakdown(0, 1), "1 term · tap to drill");
});

test("countDue: throws and terms are counted from separate stores", () => {
  const now = 1_700_000_000_000;
  const throwSrs = { [THROWS[0].name]: { box: 1, due: now - 1 } };
  const termSrs = {
    [TERMS[0].term]: { box: 1, due: now - 1 },
    [TERMS[1].term]: { box: 1, due: now - 1 },
    [TERMS[2].term]: { box: 3, due: now + C.DAY_MS }
  };
  const key = (t) => t.term;
  assert.equal(C.countDue(THROWS, throwSrs, now), 1);
  assert.equal(C.countDue(TERMS, termSrs, now, key), 2);
  // a term schedule never leaks into the throw count (and vice versa)
  assert.equal(C.countDue(THROWS, termSrs, now), 0);
  assert.equal(C.countDue(TERMS, throwSrs, now, key), 0);
});

/* ── Storage sanitizers ─────────────────────────────────────── */

test("sanitizeHistory: rejects garbage shapes wholesale", () => {
  assert.deepEqual(C.sanitizeHistory(null), []);
  assert.deepEqual(C.sanitizeHistory("boom"), []);
  assert.deepEqual(C.sanitizeHistory({}), []);
  assert.deepEqual(C.sanitizeHistory(42), []);
});

test("sanitizeHistory: drops invalid entries, keeps and normalizes valid ones", () => {
  const now = Date.now();
  const out = C.sanitizeHistory([
    { id: "ok", completedAt: now, durationMs: 5000, mode: "smart", total: 10, score: 8, bestStreak: 3, results: [{ name: "Osoto Gari" }] },
    { completedAt: now, total: 0, score: 0, results: [] },          // total 0
    { completedAt: now, total: 5, score: 9, results: [] },          // score > total
    { completedAt: "yesterday", total: 5, score: 3, results: [] },  // bad timestamp
    null,
    "junk",
    { id: 7, completedAt: now, durationMs: -50, total: 3, score: 3, results: [null, { name: "Uchi Mata" }, { noName: true }] }
  ]);
  assert.equal(out.length, 2);
  assert.equal(out[0].id, "ok");
  assert.equal(typeof out[1].id, "string");   // coerced
  assert.equal(out[1].durationMs, 0);         // clamped
  assert.equal(out[1].results.length, 1);     // invalid results dropped
});

test("sanitizeThrowStats: clamps and drops garbage", () => {
  const out = C.sanitizeThrowStats({
    "Osoto Gari": { seen: 5, correct: 9 },   // correct clamped to seen
    "Uchi Mata": { seen: 0, correct: 0 },    // never seen → dropped
    "Tai Otoshi": "junk",
    "O Goshi": { seen: 2.9, correct: 1.2 }
  });
  assert.equal(out["Osoto Gari"].correct, 5);
  assert.ok(!("Uchi Mata" in out));
  assert.ok(!("Tai Otoshi" in out));
  assert.equal(out["O Goshi"].seen, 2);
  assert.equal(out["O Goshi"].correct, 1);
  assert.deepEqual(C.sanitizeThrowStats([1, 2]), {});
  assert.deepEqual(C.sanitizeThrowStats("x"), {});
});

test("sanitizeSrs: clamps box, validates flag", () => {
  const out = C.sanitizeSrs({
    a: { box: 99, lastSeen: 1, due: 2, flag: "known" },
    b: { box: 0, flag: "banana" },
    c: { flag: "review" },              // no box → dropped
    d: "junk"
  });
  assert.equal(out.a.box, 5);
  assert.equal(out.a.flag, "known");
  assert.equal(out.b.box, 1);
  assert.equal(out.b.flag, null);
  assert.ok(!("c" in out));
  assert.ok(!("d" in out));
});

test("sanitizePrefs: whitelists everything", () => {
  const modes = Object.keys(MODES);
  const cats = CATEGORIES.map((c) => c.key);
  const kyus = KYU_GROUPS.map((g) => g.kyu);
  const p = C.sanitizePrefs(
    { mode: "hack", cats: ["ukemi", "nope", "nage"], kyus: [6, 9, "5", 0], length: 15, theme: "sepia", studyFront: "x", libraryGroup: "zzz" },
    modes, cats, kyus
  );
  assert.equal(p.mode, "image-to-name");
  assert.deepEqual(p.cats, ["nage", "ukemi"]); // unknown keys dropped, canonical order
  assert.deepEqual(p.kyus, [6, 0]);            // 9 and the string "5" are not kyu groups
  assert.equal(p.length, "10"); // 15 is not an allowed value → default
  assert.equal(p.theme, null);
  assert.equal(p.studyFront, "visual");
  assert.equal(p.libraryGroup, "kyu");

  const good = C.sanitizePrefs({ mode: "smart", length: "10", theme: "light", studyFront: "name", libraryGroup: "gokyo" }, modes, cats, kyus);
  assert.equal(good.mode, "smart");
  assert.equal(good.length, "10");
  assert.equal(good.theme, "light");
  assert.equal(good.studyFront, "name");
  assert.equal(good.libraryGroup, "gokyo");
  // no filter keys → everything selected. This is also how prefs saved before
  // the category/kyu filters existed (they held a gokyo `belts` list) are read.
  assert.deepEqual(good.cats, cats);
  assert.deepEqual(good.kyus, kyus);
  const legacy = C.sanitizePrefs({ belts: ["Yellow"] }, modes, cats, kyus);
  assert.deepEqual(legacy.cats, cats);
  assert.deepEqual(legacy.kyus, kyus);
  assert.equal(legacy.belts, undefined);
  // an explicitly empty selection stays empty
  assert.deepEqual(C.sanitizePrefs({ cats: [], kyus: [] }, modes, cats, kyus).cats, []);
});

test("migrateMovedTerms: progress on a term follows it to the card that replaced it", () => {
  const map = { "Hadaka-jime": ["Hadaka Jime"], "Juji-jime": ["Nami Juji Jime", "Kata Juji Jime"], "Mae ukemi": ["Mae Ukemi"] };
  const terms = { "Hadaka-jime": { box: 3, due: 5 }, "Juji-jime": { box: 2, due: 9 }, "Hajime": { box: 4, due: 1 } };
  const techs = { "Osoto Gari": { box: 5, due: 2 }, "Kata Juji Jime": { box: 1, due: 7 } };
  const out = C.migrateMovedTerms(terms, techs, map);
  assert.equal(out.changed, true);
  assert.deepEqual(out.terms, { "Hajime": { box: 4, due: 1 } });          // ordinary terms untouched
  assert.deepEqual(out.techniques["Hadaka Jime"], { box: 3, due: 5 });
  assert.deepEqual(out.techniques["Nami Juji Jime"], { box: 2, due: 9 }); // one term → every card it became
  assert.deepEqual(out.techniques["Kata Juji Jime"], { box: 1, due: 7 }); // never over the card's own progress
  assert.deepEqual(out.techniques["Osoto Gari"], { box: 5, due: 2 });
  assert.equal(out.techniques["Mae Ukemi"], undefined);                   // nothing to carry over
  // inputs are not mutated, copies are independent, and a second run is a no-op
  assert.ok(terms["Hadaka-jime"] && !techs["Hadaka Jime"]);
  assert.notEqual(out.techniques["Hadaka Jime"], terms["Hadaka-jime"]);
  const again = C.migrateMovedTerms(out.terms, out.techniques, map);
  assert.equal(again.changed, false);
  assert.deepEqual(again.techniques, out.techniques);
  assert.deepEqual(C.migrateMovedTerms({}, {}, map), { terms: {}, techniques: {}, changed: false });
});

test("MOVED_TERMS: every old term is gone from the glossary and points at real cards", () => {
  const terms = new Set(TERMS.map((t) => t.term));
  const cards = new Set(WAZA.map((t) => t.name));
  const targets = new Set();
  for (const [oldName, names] of Object.entries(MOVED_TERMS)) {
    assert.ok(!terms.has(oldName), `${oldName} is still a term`);
    for (const n of names) {
      assert.ok(cards.has(n), `${oldName} → unknown card ${n}`);
      targets.add(n);
    }
  }
  assert.equal(targets.size, 17, "all 17 new cards inherit from a term");
});

/* ── Typed-answer matching ──────────────────────────────────── */

test("normalizeAnswer strips case, spacing, punctuation, macrons", () => {
  assert.equal(C.normalizeAnswer("Ō-soto Gari!"), "osotogari");
  assert.equal(C.normalizeAnswer("  seoi   nage "), "seoinage");
  assert.equal(C.normalizeAnswer("123"), "");
});

test("levenshtein distances", () => {
  assert.equal(C.levenshtein("", ""), 0);
  assert.equal(C.levenshtein("abc", "abc"), 0);
  assert.equal(C.levenshtein("abc", "abd"), 1);
  assert.equal(C.levenshtein("abc", ""), 3);
  assert.equal(C.levenshtein("kitten", "sitting"), 3);
});

test("matchAnswer: forgiving but not sloppy", () => {
  const others = (name) => THROWS.map((t) => t.name).filter((n) => n !== name);
  assert.ok(C.matchAnswer("osoto gari", "Osoto Gari", others("Osoto Gari")));
  assert.ok(C.matchAnswer("O-Soto-Gari", "Osoto Gari", others("Osoto Gari")));
  assert.ok(C.matchAnswer("osoto gsri", "Osoto Gari", others("Osoto Gari")));      // 1 typo
  assert.ok(C.matchAnswer("harai tsurikomi ashi", "Harai Tsurikomi Ashi", others("Harai Tsurikomi Ashi")));
  assert.ok(C.matchAnswer("harai tsurikomi ashee", "Harai Tsurikomi Ashi", others("Harai Tsurikomi Ashi"))); // 2 edits, long name
  assert.ok(!C.matchAnswer("", "Osoto Gari", others("Osoto Gari")));
  assert.ok(!C.matchAnswer("kosoto gari", "Osoto Gari", others("Osoto Gari")));    // a DIFFERENT throw must never match
  assert.ok(!C.matchAnswer("uchi mata", "Osoto Gari", others("Osoto Gari")));
  assert.ok(!C.matchAnswer("o goshi", "O Guruma", others("O Guruma")));            // short names: no tolerance
});

test("matchAnswer: every throw matches itself and no other throw", () => {
  const names = THROWS.map((t) => t.name);
  for (const t of THROWS) {
    const others = names.filter((n) => n !== t.name);
    assert.ok(C.matchAnswer(t.name, t.name, others), t.name);
    for (const u of THROWS) {
      if (u.name === t.name) continue;
      assert.ok(!C.matchAnswer(u.name, t.name, names.filter((n) => n !== t.name)),
        `${u.name} wrongly matches ${t.name}`);
    }
  }
});

test("matchTechnique: every card answers to its own names and to no other card's", () => {
  for (const t of TECHNIQUES) {
    for (const n of C.answerNames(t)) {
      assert.ok(C.matchTechnique(n, t, TECHNIQUES), `${t.name} rejects its own name "${n}"`);
      for (const u of TECHNIQUES) {
        if (u !== t) assert.ok(!C.matchTechnique(n, u, TECHNIQUES), `"${n}" wrongly accepted for ${u.name}`);
      }
    }
  }
});

test("matchTechnique: common short names, typos and kanji", () => {
  const by = (n) => TECHNIQUES.find((t) => t.name === n);
  assert.ok(C.matchTechnique("juji gatame", by("Ude Juji Gatame"), TECHNIQUES));
  assert.ok(C.matchTechnique("ude-hishigi-juji-gatame", by("Ude Juji Gatame"), TECHNIQUES));
  assert.ok(C.matchTechnique("ushiro ukemi", by("Koho Ukemi"), TECHNIQUES));
  assert.ok(C.matchTechnique("mae mawari ukemi", by("Zenpo Kaiten"), TECHNIQUES));
  assert.ok(C.matchTechnique("hadaka jimi", by("Hadaka Jime"), TECHNIQUES));     // one typo
  assert.ok(C.matchTechnique("裸絞", by("Hadaka Jime"), TECHNIQUES));
  // the three cross chokes differ by one word — never let them blur together
  assert.ok(!C.matchTechnique("juji jime", by("Nami Juji Jime"), TECHNIQUES));
  assert.ok(!C.matchTechnique("kata juji jime", by("Nami Juji Jime"), TECHNIQUES));
  // one edit apart, two different arm locks: an in-between spelling matches neither
  assert.ok(!C.matchTechnique("ude gatami", by("Ude Gatame"), TECHNIQUES));
  assert.ok(!C.matchTechnique("ude gatami", by("Ude Garami"), TECHNIQUES));
  // throws are unaffected by the wider answer list
  assert.ok(C.matchTechnique("osoto gari", by("Osoto Gari"), TECHNIQUES));
  assert.ok(!C.matchTechnique("kosoto gari", by("Osoto Gari"), TECHNIQUES));
});

/* ── Hints ──────────────────────────────────────────────────── */

test("maskName levels", () => {
  assert.equal(C.maskName("Osoto Gari", 1), "O____ G___");
  assert.equal(C.maskName("Osoto Gari", 2), "O_o_o G_r_");
  assert.equal(C.maskName("O Goshi", 1), "O G____");
  // punctuation stays visible so hyphenated meanings keep their shape
  assert.equal(C.maskName("Lift-Pull Hip", 1), "L___-____ H__");
});

test("matchAnswer: exact kanji is accepted, other throws' kanji is not", () => {
  const osoto = THROWS.find((t) => t.name === "Osoto Gari");
  const others = THROWS.map((t) => t.name).filter((n) => n !== osoto.name);
  assert.ok(C.matchAnswer("大外刈", "Osoto Gari", others, osoto.kanji));
  assert.ok(C.matchAnswer(" 大外刈 ", "Osoto Gari", others, osoto.kanji)); // whitespace tolerated
  assert.ok(!C.matchAnswer("小外刈", "Osoto Gari", others, osoto.kanji)); // Kosoto Gari's kanji
  assert.ok(C.matchAnswer("osoto gari", "Osoto Gari", others, osoto.kanji)); // romaji still fine
});

/* ── Day streak ─────────────────────────────────────────────── */

test("computeDayStreak counts consecutive days, tolerates today unplayed", () => {
  const now = new Date("2026-07-17T12:00:00").getTime();
  const day = 86400000;
  const act = {};
  assert.equal(C.computeDayStreak(act, now), 0);
  act[C.ymd(now)] = 1;
  assert.equal(C.computeDayStreak(act, now), 1);
  act[C.ymd(now - day)] = 2;
  act[C.ymd(now - 2 * day)] = 1;
  assert.equal(C.computeDayStreak(act, now), 3);
  // gap breaks the streak
  act[C.ymd(now - 4 * day)] = 1;
  assert.equal(C.computeDayStreak(act, now), 3);
  // today not yet studied → streak from yesterday still counts
  delete act[C.ymd(now)];
  assert.equal(C.computeDayStreak(act, now), 2);
});

test("sanitizeActivity keeps only valid ymd keys with positive counts", () => {
  const out = C.sanitizeActivity({ "2026-07-17": 3, "junk": 5, "2026-07-16": -1, "2026-07-15": 2.9 });
  assert.deepEqual(out, { "2026-07-17": 3, "2026-07-15": 2 });
  assert.deepEqual(C.sanitizeActivity(null), {});
  assert.deepEqual(C.sanitizeActivity([1]), {});
});

/* ── Filtering ──────────────────────────────────────────────── */

test("filterThrows: query matches name, english, kanji, and group", () => {
  const all = C.filterThrows(THROWS, { query: "", belts: null });
  assert.equal(all.length, 53);

  const byName = C.filterThrows(THROWS, { query: "osoto", belts: null });
  assert.ok(byName.every((t) => t.name.toLowerCase().includes("osoto")));
  assert.ok(byName.length >= 3);

  const byEnglish = C.filterThrows(THROWS, { query: "hip", belts: null });
  assert.ok(byEnglish.length >= 5);

  const byKanji = C.filterThrows(THROWS, { query: "腰", belts: null });
  assert.ok(byKanji.length >= 5);

  const byGroup = C.filterThrows(THROWS, { query: "habukareta", belts: null });
  assert.equal(byGroup.length, 8);
});

test("filterThrows: belts set restricts results", () => {
  const yellow = C.filterThrows(THROWS, { query: "", belts: new Set(["Yellow"]) });
  assert.equal(yellow.length, 8);
  assert.ok(yellow.every((t) => t.belt === "Yellow"));
  const none = C.filterThrows(THROWS, { query: "", belts: new Set() });
  assert.equal(none.length, 0);
});

test("filterThrows: category and kyu sets intersect; an empty set matches nothing", () => {
  const f = (o) => C.filterThrows(TECHNIQUES, Object.assign({ query: "" }, o)).map((t) => t.name);
  assert.equal(f({}).length, 70);
  assert.equal(f({ cats: new Set(["shime"]) }).length, 8);
  assert.equal(f({ cats: new Set(["kansetsu", "ukemi"]) }).length, 9);
  assert.equal(f({ kyus: new Set([6]) }).length, 8);
  assert.deepEqual(f({ cats: new Set(["shime", "ukemi"]), kyus: new Set([6]) }), ["Hadaka Jime", "Koho Ukemi", "Yoko Ukemi"]);
  assert.deepEqual(f({ cats: new Set(["kansetsu"]), kyus: new Set([6]) }), []); // no arm lock at yellow belt
  assert.equal(f({ kyus: new Set([0]) }).length, 27);                            // throws beyond the kyu exam
  assert.ok(C.filterThrows(TECHNIQUES, { query: "", kyus: new Set([0]) }).every((t) => t.cat === "nage"));
  assert.deepEqual(f({ cats: new Set() }), []);
  assert.deepEqual(f({ kyus: new Set() }), []);
  // the brown belt's three grades together
  assert.equal(f({ kyus: new Set([3, 2, 1]) }).length, 19);
});

test("filterThrows: search reaches the new cards by name, other names, category and grade", () => {
  const f = (q) => C.filterThrows(TECHNIQUES, { query: q }).map((t) => t.name);
  assert.deepEqual(f("juji jime"), ["Nami Juji Jime", "Kata Juji Jime", "Gyaku Juji Jime"]);
  assert.deepEqual(f("ushiro ukemi"), ["Koho Ukemi"]);       // an alias
  assert.deepEqual(f("mae mawari"), ["Zenpo Kaiten"]);
  assert.equal(f("shime waza").length, 8);                   // the category
  assert.equal(f("dai ikkyo").length, 8);                    // gokyo groups still searchable
  assert.equal(f("6th kyu").length, 8);                      // 5 throws + a choke + 2 breakfalls
  assert.deepEqual(f("single shoulder"), ["Kataha Jime"]);   // ATJA's own name for it
  assert.deepEqual(f("絞").length, 8);
});

/* ── Terms (general vocabulary) ──────────────────────────────── */

test("terms: categories have unique keys and full metadata", () => {
  const keys = new Set();
  for (const c of TERM_CATEGORIES) {
    assert.ok(c.key && c.label && c.sub && c.color, `incomplete category: ${c.key}`);
    assert.ok(!keys.has(c.key), `duplicate category key: ${c.key}`);
    keys.add(c.key);
  }
  assert.equal(TERM_CATEGORIES.length, 9);
});

test("terms: every entry is complete, unique, and in a known category", () => {
  const catKeys = new Set(TERM_CATEGORIES.map((c) => c.key));
  const names = new Set();
  for (const t of TERMS) {
    assert.ok(t.term && t.english && t.category, `incomplete term: ${t.term}`);
    assert.ok(catKeys.has(t.category), `unknown category ${t.category} on ${t.term}`);
    assert.ok(!names.has(t.term), `duplicate term: ${t.term}`);
    names.add(t.term);
  }
});

test("terms: no term shares a name with a technique (a due drill looks cards up in both sets)", () => {
  // hyphens and spaces are the only difference between "Hadaka-jime" and "Hadaka Jime"
  const flat = (x) => x.toLowerCase().replace(/[^a-z]/g, "");
  const cardNames = new Set();
  for (const t of TECHNIQUES) for (const n of C.answerNames(t)) cardNames.add(flat(n));
  for (const t of TERMS) {
    assert.ok(!cardNames.has(flat(t.term)), `term duplicates a technique card: ${t.term}`);
    assert.equal(t.name, undefined, `a term must not carry a .name (it is how cards are told apart): ${t.term}`);
  }
  for (const t of TECHNIQUES) assert.equal(t.term, undefined, `a technique must not carry a .term: ${t.name}`);
});

test("terms: english glosses are unique, so a multiple-choice question has one right answer", () => {
  const seen = new Set();
  for (const t of TERMS) {
    const g = t.english.toLowerCase();
    assert.ok(!seen.has(g), `duplicate english gloss: ${t.english}`);
    seen.add(g);
  }
});

test("terms: category sizes match the deck and every category is used", () => {
  const count = {};
  for (const t of TERMS) count[t.category] = (count[t.category] || 0) + 1;
  assert.deepEqual(count, {
    etiquette: 19, concepts: 5, phases: 7, basics: 5, body: 15, names: 11, waza: 13, osaekomi: 6, scoring: 6
  });
  assert.equal(TERMS.length, 87); // 102 before the chokes, arm locks and breakfalls became picture cards
  for (const c of TERM_CATEGORIES) {
    assert.ok(count[c.key] > 0, `category ${c.key} has no terms`);
  }
});

test("terms: fact-checked corrections are locked in (no regressions)", () => {
  const by = (name) => TERMS.find((t) => t.term === name);
  // "Hajimi" was a misspelling of Hajime and must not reappear
  assert.ok(!TERMS.some((t) => /hajimi/i.test(t.term)), "stray 'Hajimi' term");
  assert.ok(by("Hajime"), "single Hajime entry present");
  // Kubi is the neck, not the head
  assert.equal(by("Kubi").english, "Neck");
  // post-2017 Kodokan counts: nage-waza 68, katame-waza 32
  assert.match(by("Nage-waza").note, /68/);
  assert.match(by("Katame-waza").note, /32/);
  // Mate (not "Matte") is the chosen romanization
  assert.ok(by("Mate") && !by("Matte"), "Mate is the chosen spelling");
  // the line-up terms and Kano's principle (second fact-check pass)
  assert.equal(by("Ki o tsuke").kanji, "気を付け");
  assert.equal(by("Shomen").kanji, "正面");
  assert.equal(by("Shomen ni rei").kanji, "正面に礼");
  assert.equal(by("Sensei ni rei").kanji, "先生に礼");
  assert.equal(by("Jita Kyoei").kanji, "自他共栄");
  assert.equal(by("Jita Kyoei").english, "Mutual welfare and benefit");
  // yuko returned in the IJF's 2025 rules: it must exist and waza-ari must not call it abolished
  assert.ok(by("Yuko"), "Yuko is a current score again");
  assert.doesNotMatch(by("Waza-ari").note, /abolished/i);
  assert.match(by("Osaekomi").note, /20 s ippon/);
});

test("filterTerms: null categories returns everything, query matches all fields", () => {
  assert.equal(C.filterTerms(TERMS, { query: "", categories: null }).length, TERMS.length);

  // by romaji — note text matches too (Uchi-komi's note mentions "kuzushi"),
  // so assert membership, not an exact count
  const kuzushi = C.filterTerms(TERMS, { query: "kuzushi", categories: null });
  assert.ok(kuzushi.some((t) => t.term === "Kuzushi"));

  // a term whose romaji is unique across every field matches exactly one
  const tatami = C.filterTerms(TERMS, { query: "tatami", categories: null });
  assert.equal(tatami.length, 1);
  assert.equal(tatami[0].term, "Tatami");

  // by english gloss
  const hips = C.filterTerms(TERMS, { query: "hip", categories: null });
  assert.ok(hips.some((t) => t.term === "Koshi · Goshi"));
  assert.ok(hips.some((t) => t.term === "Koshi-waza"));

  // by kanji (raw, case preserved)
  const neck = C.filterTerms(TERMS, { query: "首", categories: null });
  assert.ok(neck.some((t) => t.term === "Kubi"));

  // by note text
  const rendaku = C.filterTerms(TERMS, { query: "rendaku", categories: null });
  assert.ok(rendaku.some((t) => t.term === "Koshi · Goshi"));
});

test("filterTerms: category set restricts, empty set yields none", () => {
  const scoring = C.filterTerms(TERMS, { query: "", categories: new Set(["scoring"]) });
  assert.equal(scoring.length, 6);
  assert.ok(scoring.every((t) => t.category === "scoring"));

  const bodyAndScoring = C.filterTerms(TERMS, { query: "", categories: new Set(["body", "scoring"]) });
  assert.equal(bodyAndScoring.length, 21);

  assert.equal(C.filterTerms(TERMS, { query: "", categories: new Set() }).length, 0);

  // category + query compose
  const chokes = C.filterTerms(TERMS, { query: "choke", categories: new Set(["waza"]) });
  assert.ok(chokes.some((t) => t.term === "Shime-waza"));
});

/* ── ATJA kyu curriculum tags ─────────────────────────────────── */

test("atja: all 25 exam throws are tagged (both Seoi Nage cards share one row)", () => {
  const tagged = THROWS.filter((t) => t.atja);
  assert.equal(tagged.length, 26); // the form's "Ippon/Morote Seoi-nage" row tags both cards
  const perKyu = {};
  for (const t of tagged) {
    assert.ok(ATJA_KYU[t.atja.kyu], `unknown ATJA kyu on ${t.name}`);
    assert.ok(t.atja.english && t.atja.english.trim() === t.atja.english, `bad ATJA name on ${t.name}`);
    perKyu[t.atja.kyu] = (perKyu[t.atja.kyu] || 0) + 1;
  }
  assert.deepEqual(perKyu, { 1: 5, 2: 4, 3: 4, 4: 4, 5: 4, 6: 5 });
  const names = new Set(tagged.map((t) => t.atja.english));
  assert.equal(names.size, 25, "ATJA names are unique apart from the shared Seoi-nage row");
  // spot-check against the exam form
  const by = (n) => THROWS.find((t) => t.name === n);
  assert.deepEqual(by("Osoto Gari").atja, { kyu: 6, english: "Major Outside Reaping Throw" });
  assert.deepEqual(by("Tomoe Nage").atja, { kyu: 2, english: "Somersault Throw" });
  assert.deepEqual(by("Kata Guruma").atja, { kyu: 1, english: "Shoulder Wheel Throw" });
  assert.deepEqual(by("Kosoto Gake").atja, { kyu: 3, english: "Minor Outer Hook Throw" });
  assert.equal(by("Ippon Seoi Nage").atja.english, by("Seoi Nage").atja.english);
  assert.equal(by("Obi Otoshi").atja, undefined);
});

test("atjaLabel: ordinal kyu labels", () => {
  assert.equal(C.atjaLabel(1), "1st kyu");
  assert.equal(C.atjaLabel(2), "2nd kyu");
  assert.equal(C.atjaLabel(3), "3rd kyu");
  assert.equal(C.atjaLabel(6), "6th kyu");
});

test("filterThrows: finds a belt's ATJA throws by grade, colour, or ATJA name", () => {
  const all = null;
  const sixth = C.filterThrows(THROWS, { query: "6th kyu", belts: all });
  assert.deepEqual(sixth.map((t) => t.name).sort(),
    ["Hiza Guruma", "Ippon Seoi Nage", "O Goshi", "Osoto Gari", "Seoi Nage"]);
  const orange = C.filterThrows(THROWS, { query: "orange", belts: all });
  assert.equal(orange.length, 4);
  assert.ok(orange.every((t) => t.atja.kyu === 5));
  const somersault = C.filterThrows(THROWS, { query: "somersault", belts: all });
  assert.deepEqual(somersault.map((t) => t.name), ["Tomoe Nage"]);
  // the ATJA tag must not swamp ordinary searches
  const beltDrop = C.filterThrows(THROWS, { query: "belt", belts: all });
  assert.deepEqual(beltDrop.map((t) => t.name), ["Obi Otoshi"]);
});

test("mergeNewBelts: a new group joins an all-selected set, never a partial one", () => {
  const old = ["Yellow", "Orange", "Green", "Blue", "Brown", "Preserved"];
  const all = old.concat("Shinmeisho");
  assert.deepEqual(C.mergeNewBelts(old, old, all), all);
  assert.deepEqual(C.mergeNewBelts(["Yellow", "Green"], old, all), ["Yellow", "Green"]);
  assert.deepEqual(C.mergeNewBelts([], old, all), []);
  // already up to date: nothing changes
  assert.deepEqual(C.mergeNewBelts(["Yellow"], all, all), ["Yellow"]);
});
