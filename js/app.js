/* ═══════════════════════════════════════════════════════════════
   App layer — state, storage, rendering, wiring.
   Pure logic lives in js/core.js; data in js/data.js.
═══════════════════════════════════════════════════════════════ */
(function () {
  "use strict";

  var DATA = window.JUDO_DATA;
  var C = window.JudoCore;
  // every picture card: the 53 throws, then the chokes, arm locks and breakfalls
  var TECHS = DATA.TECHNIQUES;
  var BELT_ORDER = DATA.BELT_ORDER;
  var BELT_META = DATA.BELT_META;
  var ATJA_KYU = DATA.ATJA_KYU || {};
  var MODES = DATA.MODES;
  var TOTAL = TECHS.length;
  var TECH_BY_NAME = {};
  TECHS.forEach(function (t) { TECH_BY_NAME[t.name] = t; });

  // the two filters every card is organised by: technique category and kyu grade
  var CATEGORIES = DATA.CATEGORIES;
  var CAT_KEYS = CATEGORIES.map(function (c) { return c.key; });
  var CAT_BY_KEY = {};
  CATEGORIES.forEach(function (c) { CAT_BY_KEY[c.key] = c; });
  var KYU_GROUPS = DATA.KYU_GROUPS;
  var KYU_KEYS = KYU_GROUPS.map(function (g) { return g.kyu; });
  var KYU_BY_KEY = {};
  KYU_GROUPS.forEach(function (g) { KYU_BY_KEY[g.kyu] = g; });
  var kyuOf = C.kyuOf;

  function catOf(t) { return CAT_BY_KEY[t.cat] || CATEGORIES[0]; }

  /* "Dai Ikkyo · 1st group" for a throw, "Shime Waza · chokes" for the rest */
  function groupLine(t) {
    var b = t.belt && BELT_META[t.belt];
    return b ? t.group + " · " + b.sub : catOf(t).label + " · " + catOf(t).sub;
  }

  /* "throws" when a set is all throws, "chokes" when all chokes, …
     and "techniques" as soon as it mixes categories */
  function nounFor(list, n) {
    var one = list.length > 0 && list.every(function (t) { return t.cat === list[0].cat; });
    var c = one ? catOf(list[0]) : null;
    return n === 1 ? (c ? c.noun : "technique") : (c ? c.sub : "techniques");
  }

  function colorDot(color) {
    return '<span class="dot" style="background:' + esc(color) + '" aria-hidden="true"></span>';
  }

  /* "ATJA 6th kyu · Major Outside Reaping Throw" — the grade where the club's
     curriculum first tests a technique, plus ATJA's own English name for it. */
  function atjaHtml(t) {
    var k = t.atja && ATJA_KYU[t.atja.kyu];
    if (!k) return "";
    return colorDot(k.color) + "<span>ATJA " + esc(k.label) + " · " + esc(t.atja.english) + "</span>";
  }
  function atjaText(t) {
    var k = t.atja && ATJA_KYU[t.atja.kyu];
    return k ? "ATJA " + k.label + " (" + k.belt.toLowerCase() + " belt): " + t.atja.english : "";
  }

  /* ── Pictures ────────────────────────────────────────────────
     A throw carries one animated GIF (`img`); a choke, arm lock or
     breakfall carries still photos (`photos`, usually two). A card
     whose photos haven't been added yet has none — every screen
     falls back to text for it instead of showing a broken image. */
  function mediaOf(t) {
    if (!t) return [];
    return t.img ? [t.img] : (Array.isArray(t.photos) ? t.photos : []);
  }
  function hasMedia(t) { return mediaOf(t).length > 0; }
  function isGifSrc(src) { return /\.gif(\?|$)/i.test(src || ""); }

  /* the GIF keeps its .throw-gif class (the pause/freeze code looks for it);
     photos sit side by side in a .photo-set */
  function mediaHtml(t, alt) {
    if (t.img) return '<img class="throw-gif" src="' + esc(t.img) + '" alt="' + esc(alt) + '" />';
    var photos = mediaOf(t);
    if (!photos.length) return "";
    return '<span class="photo-set" data-n="' + photos.length + '">' +
      photos.map(function (src, i) {
        var a = photos.length > 1 ? alt + " (photo " + (i + 1) + " of " + photos.length + ")" : alt;
        return '<img class="throw-photo" src="' + esc(src) + '" alt="' + esc(a) + '" />';
      }).join("") + "</span>";
  }

  /* A pair of landscape photos is tiny side by side on a phone — once the
     photos have loaded, mark an all-landscape set so CSS can stack it there. */
  function tagPhotoShapes(root) {
    (root || document).querySelectorAll(".photo-set").forEach(function (set) {
      var imgs = Array.prototype.slice.call(set.querySelectorAll("img"));
      var check = function () {
        if (!imgs.length || !imgs.every(function (im) { return im.complete && im.naturalWidth; })) return;
        set.classList.toggle("wide", imgs.every(function (im) { return im.naturalWidth > im.naturalHeight; }));
      };
      imgs.forEach(function (im) { im.addEventListener("load", check); });
      check();
    });
  }

  /* the reference picture (Wikimedia Commons) with a small caption — shown on
     the back of the card and in the detail view, never in a quiz question */
  function refHtml(t) {
    if (!t.ref || !t.ref.src) return "";
    return '<span class="ref-figure"><img class="throw-photo ref-img" src="' + esc(t.ref.src) +
      '" alt="Reference picture of ' + esc(t.name) + '" />' +
      '<span class="ref-cap">Reference · ' + esc(t.ref.by) + " · " + esc(t.ref.license) + "</span></span>";
  }

  /* an image search for the technique's name, for a second look elsewhere */
  function lookupUrl(t) {
    return "https://www.google.com/search?tbm=isch&q=" + encodeURIComponent("judo " + t.name);
  }

  function preloadMedia(t) {
    if (!t || isTermCard(t)) return;
    mediaOf(t).concat(t.ref ? [t.ref.src] : []).forEach(function (src) { var pre = new Image(); pre.src = src; });
  }

  // General vocabulary (not techniques) — see the Terms section below.
  var TERMS = DATA.TERMS || [];
  var TERM_CATEGORIES = DATA.TERM_CATEGORIES || [];
  var TERM_CAT_BY_KEY = {};
  TERM_CATEGORIES.forEach(function (c) { TERM_CAT_BY_KEY[c.key] = c; });
  var TERM_BY_NAME = {};
  TERMS.forEach(function (t) { TERM_BY_NAME[t.term] = t; });

  // a quiz "card" is a technique or a term — this reads whichever name it has
  function nameOf(c) { return c && (c.name || c.term); }
  // terms are keyed by .term in their stats/srs stores
  function termKey(t) { return t.term; }
  // dispatch a detail modal by whichever dataset the name belongs to
  function openCardDetail(name) {
    if (TECH_BY_NAME[name]) openThrowDetail(name);
    else if (TERM_BY_NAME[name]) openTermDetail(name);
  }
  // the kind is a property of the CARD, so one quiz can mix techniques and terms
  function isTermCard(c) { return !!(c && c.term); }
  // history/label text for modes not in the throw MODES table
  var EXTRA_MODE_LABELS = {
    "term-name-to-english": "🈁 Terms · JP→EN",
    "term-english-to-name": "🈁 Terms · EN→JP",
    "term-mixed": "🈁 Terms · Mixed",
    "due-review": "🔁 Due review"
  };
  function modeLabel(mode) {
    return (MODES[mode] && MODES[mode].label) || EXTRA_MODE_LABELS[mode] || mode;
  }
  // what "Play Again" replays, and where a quiz hands the user back to
  var lastQuiz = { kind: "throws", termMode: null, names: [], replay: false };
  var quizReturnView = "home";
  var RETURN_LABEL = { home: "Home", terms: "Terms", library: "Library" };

  function $(id) { return document.getElementById(id); }
  var esc = C.escapeHtml;

  var reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  /* ═══════════ Storage ═══════════ */

  var KEY = {
    history: "judo_quiz_history_v1",
    throws: "judo_quiz_throws_v1",
    prefs: "judo_quiz_prefs_v1",
    srs: "judo_quiz_srs_v1",
    activity: "judo_quiz_activity_v1",
    termStats: "judo_terms_stats_v1",
    termSrs: "judo_terms_srs_v1",
    filtersSeen: "judo_quiz_filters_seen_v1"
  };

  var storage = {
    get: function (key, fallback) {
      try {
        var v = localStorage.getItem(key);
        if (v === null) return fallback;
        var parsed = JSON.parse(v);
        return parsed === null || parsed === undefined ? fallback : parsed;
      } catch (e) { return fallback; }
    },
    set: function (key, val) {
      try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { /* quota/private mode */ }
    },
    del: function (key) { try { localStorage.removeItem(key); } catch (e) {} }
  };

  // Sanitized accessors — corrupted or legacy localStorage must never crash a render.
  function getHistory() { return C.sanitizeHistory(storage.get(KEY.history, [])); }
  function getThrowStats() { return C.sanitizeThrowStats(storage.get(KEY.throws, {})); }
  function getSrs() { return C.sanitizeSrs(storage.get(KEY.srs, {})); }
  function getActivity() { return C.sanitizeActivity(storage.get(KEY.activity, {})); }
  // terms reuse the same sanitizers/schema as throws, in their own store
  function getTermStats() { return C.sanitizeThrowStats(storage.get(KEY.termStats, {})); }
  function getTermSrs() { return C.sanitizeSrs(storage.get(KEY.termSrs, {})); }

  /* every finished quiz or study mark counts toward the day streak */
  function recordActivity() {
    var act = getActivity();
    var today = C.ymd(Date.now());
    act[today] = (act[today] || 0) + 1;
    storage.set(KEY.activity, act);
  }

  /* ═══════════ State ═══════════ */

  var prefs = C.sanitizePrefs(storage.get(KEY.prefs, null), Object.keys(MODES), CAT_KEYS, KYU_KEYS);
  // a category or kyu group added since the user last saved their selection
  // joins it — unless they had deliberately narrowed it down
  var filtersSeen = storage.get(KEY.filtersSeen, null);
  if (filtersSeen && Array.isArray(filtersSeen.cats) && Array.isArray(filtersSeen.kyus)) {
    prefs.cats = C.mergeNewBelts(prefs.cats, filtersSeen.cats, CAT_KEYS);
    prefs.kyus = C.mergeNewBelts(prefs.kyus, filtersSeen.kyus, KYU_KEYS);
  }
  storage.set(KEY.filtersSeen, { cats: CAT_KEYS, kyus: KYU_KEYS });
  storage.del("judo_quiz_belts_seen_v1"); // from when the filter was the gokyo group

  var state = {
    view: "home",
    cats: new Set(prefs.cats), // technique categories ticked in the filter chips
    kyus: new Set(prefs.kyus), // kyu groups ticked in the filter chips
    mode: prefs.mode,
    length: prefs.length,
    autoNext: !!storage.get(KEY.prefs, {}).autoNext,
    quiz: null,
    study: {
      deck: [],
      index: 0,
      flipped: false,
      query: "",
      filter: "all",
      front: prefs.studyFront,
      shuffled: false,
      paused: reducedMotion.matches // reduced-motion users start with GIFs frozen
    },
    libraryQuery: "",
    libraryGroup: prefs.libraryGroup,
    terms: {
      deck: [],
      index: 0,
      flipped: false,
      query: "",
      selectedCats: new Set(TERM_CATEGORIES.map(function (c) { return c.key; })),
      layout: "cards",
      filter: "all",
      shuffled: false,
      order: null
    }
  };

  var timerHandle = null;
  var autoNextHandle = null;
  var pendingSWReload = false; // an SW update arrived mid-quiz; reload later
  var swDeferredReload = null;

  function savePrefs() {
    storage.set(KEY.prefs, {
      mode: state.mode,
      cats: Array.from(state.cats),
      kyus: Array.from(state.kyus),
      length: state.length,
      theme: currentThemePref,
      studyFront: state.study.front,
      libraryGroup: state.libraryGroup,
      autoNext: state.autoNext
    });
  }

  /* ═══════════ Theme ═══════════ */

  var currentThemePref = prefs.theme; // null = follow system

  function appliedTheme() {
    if (currentThemePref) return currentThemePref;
    return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  }

  function applyTheme() {
    var t = appliedTheme();
    document.documentElement.setAttribute("data-theme", t);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", t === "light" ? "#f3eee4" : "#0c0e13");
    var btn = $("themeBtn");
    btn.querySelector("span").textContent = t === "dark" ? "☀️" : "🌙";
    btn.setAttribute("aria-label", t === "dark" ? "Switch to light theme" : "Switch to dark theme");
  }

  function toggleTheme() {
    currentThemePref = appliedTheme() === "dark" ? "light" : "dark";
    applyTheme();
    savePrefs();
  }

  /* ═══════════ Toast ═══════════ */

  var toastHandle = null;
  function toast(msg) {
    var el = $("toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastHandle);
    toastHandle = setTimeout(function () { el.classList.remove("show"); }, 2400);
  }

  /* ═══════════ Modals (focus-trapped) ═══════════ */

  var modalReturnFocus = null;

  function focusables(panel) {
    return Array.prototype.filter.call(
      panel.querySelectorAll("button, [href], input, select, textarea, [tabindex]"),
      function (el) { return !el.disabled && el.tabIndex >= 0 && el.offsetParent !== null; }
    );
  }

  /* the page behind a dialog must be inert to keyboard/AT users */
  function updateInert() {
    var anyOpen = !$("modal").hidden || !$("confirmModal").hidden;
    document.querySelector(".app").inert = anyOpen;
  }

  function openModal(title, bodyHtml) {
    clearTimeout(autoNextHandle); // a dialog must freeze any pending auto-advance
    // when navigating within an already-open modal, keep the original opener
    if ($("modal").hidden) modalReturnFocus = document.activeElement;
    $("modalTitle").textContent = title;
    $("modalBody").innerHTML = bodyHtml;
    $("modal").hidden = false;
    updateInert();
    var f = focusables($("modal").querySelector(".modal-panel"));
    if (f.length) f[0].focus();
  }

  function closeModal() {
    if ($("modal").hidden) return;
    $("modal").hidden = true;
    $("modalBody").innerHTML = "";
    updateInert();
    if (modalReturnFocus && modalReturnFocus.focus) modalReturnFocus.focus();
    modalReturnFocus = null;
  }

  function trapTab(e, panel) {
    if (e.key !== "Tab") return;
    var f = focusables(panel);
    if (!f.length) { e.preventDefault(); return; }
    // focus escaped (or started outside) → pull it back into the dialog
    if (!panel.contains(document.activeElement)) {
      e.preventDefault();
      (e.shiftKey ? f[f.length - 1] : f[0]).focus();
      return;
    }
    var first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  /* Styled replacement for confirm() */
  var confirmResolve = null;
  var confirmReturnFocus = null;

  function showConfirm(opts) {
    return new Promise(function (resolve) {
      clearTimeout(autoNextHandle); // a dialog must freeze any pending auto-advance
      confirmResolve = resolve;
      confirmReturnFocus = document.activeElement;
      $("confirmTitle").textContent = opts.title || "Are you sure?";
      $("confirmMessage").textContent = opts.message || "";
      var ok = $("confirmOkBtn");
      ok.textContent = opts.okLabel || "Confirm";
      ok.className = "btn " + (opts.danger ? "danger" : "primary");
      $("confirmModal").hidden = false;
      updateInert();
      $("confirmCancelBtn").focus();
    });
  }

  function settleConfirm(val) {
    if (!confirmResolve) return;
    $("confirmModal").hidden = true;
    updateInert();
    var r = confirmResolve;
    confirmResolve = null;
    if (confirmReturnFocus && confirmReturnFocus.focus) confirmReturnFocus.focus();
    confirmReturnFocus = null;
    r(val);
  }

  /* ═══════════ View routing ═══════════ */

  var VIEWS = ["home", "study", "library", "terms", "quiz", "summary"];

  function setCurrentTab(id, on) {
    if (on) $(id).setAttribute("aria-current", "page");
    else $(id).removeAttribute("aria-current");
  }

  function showView(v) {
    // a deferred SW-update reload can now run safely (not mid-quiz/summary)
    if (pendingSWReload && (v === "home" || v === "study" || v === "library" || v === "terms") && swDeferredReload) {
      pendingSWReload = false;
      swDeferredReload();
      return;
    }
    state.view = v;
    VIEWS.forEach(function (name) { $(name + "View").hidden = name !== v; });
    // a quiz/summary belongs to the section it was launched from
    var tabFor = (v === "quiz" || v === "summary") ? quizReturnView : v;
    setCurrentTab("tabHome", tabFor === "home");
    setCurrentTab("tabStudy", tabFor === "study");
    setCurrentTab("tabLibrary", tabFor === "library");
    setCurrentTab("tabTerms", tabFor === "terms");
    window.scrollTo(0, 0);
    if (v === "home") refreshHome();
    if (v === "study") refreshStudy();
    if (v === "library") renderLibrary();
    if (v === "terms") refreshTerms(true); // keep the card the user was on
  }

  /* Leaving an in-progress quiz via nav should not be silent. */
  function requestView(v) {
    if (state.view === "quiz" && state.quiz && state.quiz.results.length > 0 && v !== "quiz") {
      showConfirm({
        title: "Leave the quiz?",
        message: "Your progress in this quiz won't be saved.",
        okLabel: "Leave quiz",
        danger: true
      }).then(function (yes) {
        if (yes) { abandonQuiz(); showView(v); }
      });
      return;
    }
    if (state.view === "quiz" && state.quiz) abandonQuiz();
    showView(v);
  }

  function abandonQuiz() {
    stopTimer();
    clearTimeout(autoNextHandle);
    quizImgToken += 1; // cancel pending image retries/watchdogs
    clearQuizImgTimers();
    state.quiz = null;
  }

  /* ═══════════ Filter chips (shared: home + study) ═══════════
     Two rows: the technique category and the kyu grade. A card is in
     the pool when its category AND its grade are both ticked. */

  function renderChipRow(hostIds, items, selected) {
    hostIds.forEach(function (hostId) {
      var host = $(hostId);
      host.innerHTML = "";
      items.forEach(function (item, idx) {
        var btn = document.createElement("button");
        btn.className = "chip";
        btn.setAttribute("aria-pressed", String(selected.has(item.key)));
        if (item.title) btn.title = item.title;
        btn.innerHTML = colorDot(item.color) + esc(item.label) +
          ' <span class="count">' + esc(item.detail) + "</span>";
        btn.addEventListener("click", function () {
          if (selected.has(item.key)) selected.delete(item.key);
          else selected.add(item.key);
          savePrefs();
          renderFilterChips();
          updateStartButton();
          if (state.view === "study") refreshStudy();
          // the re-render replaced this chip — put focus back on its successor
          var again = $(hostId).children[idx];
          if (again) again.focus();
        });
        host.appendChild(btn);
      });
    });
  }

  function renderFilterChips() {
    renderChipRow(["catChips", "studyCatChips"], CATEGORIES.map(function (c) {
      var n = TECHS.filter(function (t) { return t.cat === c.key; }).length;
      return { key: c.key, color: c.color, label: c.label, detail: c.sub + " · " + n };
    }), state.cats);
    renderChipRow(["kyuChips", "studyKyuChips"], KYU_GROUPS.map(function (g) {
      var n = TECHS.filter(function (t) { return kyuOf(t) === g.kyu; }).length;
      return {
        key: g.kyu, color: g.color, label: g.label,
        detail: g.kyu ? g.sub + " · " + n : String(n),
        title: g.kyu ? "" : "Throws that are not on the kyu exam"
      };
    }), state.kyus);
  }

  /* ═══════════ Mode cards ═══════════ */

  function renderModeCards() {
    var host = $("modeRow");
    host.innerHTML = "";
    var keys = Object.keys(MODES);

    function select(key) {
      state.mode = key;
      savePrefs();
      host.querySelectorAll(".mode-card").forEach(function (c) {
        var on = c.dataset.mode === key;
        c.setAttribute("aria-checked", String(on));
        c.tabIndex = on ? 0 : -1; // roving tabindex: one tab stop for the group
      });
    }

    keys.forEach(function (key) {
      var m = MODES[key];
      var btn = document.createElement("button");
      btn.className = "mode-card";
      btn.dataset.mode = key;
      // single-select group → radio semantics, not independent toggles
      btn.setAttribute("role", "radio");
      btn.setAttribute("aria-checked", String(state.mode === key));
      btn.tabIndex = state.mode === key ? 0 : -1;
      btn.innerHTML =
        '<span class="mode-icon" aria-hidden="true">' + m.icon + "</span>" +
        '<span class="mode-title">' + esc(m.title) + "</span>" +
        '<span class="mode-desc">' + esc(m.desc) + "</span>";
      btn.addEventListener("click", function () { select(key); });
      host.appendChild(btn);
    });

    // radios move selection with arrow keys (WAI-ARIA radiogroup pattern)
    host.addEventListener("keydown", function (e) {
      var dir = (e.key === "ArrowRight" || e.key === "ArrowDown") ? 1 :
                (e.key === "ArrowLeft" || e.key === "ArrowUp") ? -1 : 0;
      if (!dir) return;
      e.preventDefault();
      var next = keys[(keys.indexOf(state.mode) + dir + keys.length) % keys.length];
      select(next);
      var el = host.querySelector('[data-mode="' + next + '"]');
      if (el) el.focus();
    });
  }

  /* ═══════════ Home ═══════════ */

  function selectedPool() {
    return C.filterThrows(TECHS, { query: "", cats: state.cats, kyus: state.kyus });
  }

  function updateStartButton() {
    var pool = selectedPool();
    var btn = $("startBtn");
    var n = state.length === "all" ? pool.length : Math.min(parseInt(state.length, 10), pool.length);
    btn.disabled = pool.length === 0;
    btn.textContent = pool.length === 0 ? "Start Quiz" : "Start Quiz · " + n + " " + nounFor(pool, n);
    var hint = $("filterHint");
    hint.hidden = pool.length !== 0;
    hint.textContent =
      state.cats.size === 0 ? "Pick at least one technique type to start." :
      state.kyus.size === 0 ? "Pick at least one kyu grade to start." :
      "Nothing is in both of those — widen the technique type or the kyu grade.";
  }

  function refreshHome() {
    renderLifetimeStats();
    renderRecentTests();
    renderFocusList();
    updateStartButton();
  }

  function renderLifetimeStats() {
    var hist = getHistory();
    var ts = getThrowStats();
    var srs = getSrs();
    var agg = C.aggregateLifetime(hist);

    $("lt-tests").textContent = agg.tests;
    var dayStreak = C.computeDayStreak(getActivity(), Date.now());
    $("lt-tests-sub").textContent =
      dayStreak >= 2 ? "🔥 " + dayStreak + "-day study streak" :
      agg.tests === 0 ? "Get started above" :
      agg.tests === 1 ? "1 test completed" : agg.tests + " tests completed";
    $("lt-acc").textContent = agg.accuracy === null ? "—" : Math.round(agg.accuracy * 100) + "%";
    $("lt-acc-sub").textContent = agg.totalQuestions
      ? agg.totalCorrect + " / " + agg.totalQuestions + " correct"
      : "across all questions";
    $("lt-mastered").textContent = C.masteredCount(ts, TECHS) + " / " + TOTAL;

    // combined: techniques and terms each keep their own schedule, one tile sums them
    var now = Date.now();
    var throwsDue = C.countDue(TECHS, srs, now);
    var termsDue = C.countDue(TERMS, getTermSrs(), now, termKey);
    var due = throwsDue + termsDue;
    $("lt-due").textContent = due;
    $("lt-due-sub").textContent = C.fmtDueBreakdown(throwsDue, termsDue);
    var dueCard = $("dueCard");
    dueCard.classList.toggle("due-highlight", due > 0);
    var dueParts = [];
    if (throwsDue) dueParts.push(throwsDue + (throwsDue === 1 ? " technique" : " techniques"));
    if (termsDue) dueParts.push(termsDue + (termsDue === 1 ? " term" : " terms"));
    dueCard.setAttribute("aria-label", due
      ? "Due for review: " + dueParts.join(", ") + ". Start a drill."
      : "Due for review: nothing due, all caught up");
  }

  function countAllDue(now) {
    return C.countDue(TECHS, getSrs(), now) + C.countDue(TERMS, getTermSrs(), now, termKey);
  }

  /* One tap on the Due tile drills EVERYTHING that is due — techniques and
     terms together in one session, most overdue first. Each card renders
     by its own kind, so neither set can starve the other. */
  function drillDue() {
    var now = Date.now();
    var srs = getSrs();
    var tsrs = getTermSrs();
    var cards = [];
    TECHS.forEach(function (t) {
      var e = srs[t.name];
      if (e && C.srsIsDue(e, now)) cards.push({ card: t, due: e.due });
    });
    TERMS.forEach(function (t) {
      var e = tsrs[t.term];
      if (e && C.srsIsDue(e, now)) cards.push({ card: t, due: e.due });
    });
    if (!cards.length) { toast("Nothing due — all caught up"); return; }
    // shuffle first so cards that fell due at the same moment don't come out in data order
    cards = C.shuffle(cards).sort(function (a, b) { return a.due - b.due; });
    startQuiz({ deck: cards.map(function (x) { return x.card; }), kind: "due" });
  }

  function renderRecentTests() {
    var host = $("recentTests");
    var hist = getHistory();
    if (!hist.length) {
      host.innerHTML = '<div class="empty-note">No tests yet — start one above.</div>';
      return;
    }
    host.innerHTML = "";
    hist.slice(0, 5).forEach(function (h) { host.appendChild(historyRow(h, false)); });
  }

  function historyRow(h, absolute) {
    var acc = h.total ? Math.round((h.score / h.total) * 100) : 0;
    var cls = acc >= 80 ? "good" : acc >= 60 ? "mid" : "bad";
    var when = absolute ? new Date(h.completedAt).toLocaleString() : C.fmtRelative(h.completedAt);
    var row = document.createElement("button");
    row.className = "history-row";
    row.setAttribute("aria-label", acc + "%, " + h.score + " of " + h.total + ", " + when + " — view details");
    row.innerHTML =
      '<span class="history-score ' + cls + '">' + acc + "%</span>" +
      '<span class="history-meta"><span><b>' + h.score + " / " + h.total + "</b> · " +
      esc(modeLabel(h.mode)) + "</span>" +
      '<span class="when" style="display:block;">' + esc(when) + " · " + C.fmtDuration(h.durationMs) +
      (h.partial ? " · partial" : "") + "</span></span>" +
      '<span class="history-actions" aria-hidden="true">›</span>';
    row.addEventListener("click", function () { openHistoryDetail(h.id); });
    return row;
  }

  function renderFocusList() {
    var host = $("focusList");
    var rows = C.computeFocus(getThrowStats(), TECHS, 6);
    $("drillFocusBtn").hidden = rows.length === 0;
    if (!rows.length) {
      host.innerHTML = '<div class="empty-note">Take a few quizzes — your weakest techniques will appear here.</div>';
      return;
    }
    host.innerHTML = "";
    rows.forEach(function (r) {
      var pct = Math.round(r.acc * 100);
      var cls = pct < 50 ? "bad" : pct < 80 ? "mid" : "good";
      var row = document.createElement("button");
      row.className = "focus-row";
      row.setAttribute("aria-label", r.t.name + ", " + pct + "% accuracy — view details");
      row.innerHTML =
        "<span><span class=\"name\" style=\"display:block;\">" + esc(r.t.name) + "</span>" +
        '<span class="english">' + esc(r.t.english) + " · " + esc(r.t.group) + "</span></span>" +
        '<span class="acc-pill ' + cls + '">' + pct + '% <span class="muted small">(' + r.correct + "/" + r.seen + ")</span></span>";
      row.addEventListener("click", function () { openThrowDetail(r.t.name); });
      host.appendChild(row);
    });
    var drill = $("drillFocusBtn");
    drill.onclick = function () {
      startQuiz({ deck: C.shuffle(rows.map(function (r) { return r.t; })), mixed: true });
    };
  }

  /* ═══════════ Quiz ═══════════ */

  var QUESTION_MODES = ["image-to-name", "english-to-name", "name-to-english"];

  function questionModeFor(quiz, card) {
    if (isTermCard(card)) {
      // terms have no animation — only the two text directions
      if (quiz.termMode && quiz.termMode !== "mixed") return quiz.termMode;
      return Math.random() < 0.5 ? "name-to-english" : "english-to-name";
    }
    var mode;
    if (quiz.mode !== "smart" && !quiz.mixed) {
      mode = quiz.mode;
    } else {
      // mixed: favour visual recognition, sprinkle both text directions
      var r = Math.random();
      mode = r < 0.5 ? "image-to-name" : r < 0.75 ? "english-to-name" : "name-to-english";
    }
    // a card with no picture yet can't be asked visually — ask by meaning.
    // (Type It stays Type It: renderQuestion prompts with the meaning instead.)
    if (mode === "image-to-name" && !hasMedia(card)) mode = "english-to-name";
    return mode;
  }

  function startQuiz(opts) {
    opts = opts || {};
    var deck;
    if (Array.isArray(opts.deck) && opts.deck.length) {
      deck = opts.deck;
    } else {
      var pool = selectedPool();
      if (!pool.length) { toast("Pick a technique type and a kyu grade first"); return; }
      deck = state.mode === "smart"
        ? C.buildSmartDeck(pool, getSrs(), getThrowStats(), state.length, Date.now())
        : C.buildDeck(pool, state.length);
    }
    // "throws" and "terms" are single-kind quizzes; "due" is the combined
    // review drill whose deck holds both (each card renders by its own kind)
    var kind = opts.kind === "terms" || opts.kind === "due" ? opts.kind : "throws";
    var termMode = null, mode, mixed;
    if (kind === "terms") {
      termMode = opts.termMode || "name-to-english";
      mixed = termMode === "mixed";
      mode = "term-" + termMode; // history label only — direction comes from termMode
    } else if (kind === "due") {
      termMode = "mixed";
      mixed = true;
      mode = "due-review";
    } else {
      mixed = !!opts.mixed || state.mode === "smart";
      mode = opts.mixed ? "smart" : state.mode;
    }
    // replay: "Play Again" repeats this exact set (a Library section) instead
    // of drawing a fresh quiz from the Home setup
    lastQuiz = { kind: kind, termMode: termMode, names: deck.map(nameOf), replay: !!opts.replay };
    quizReturnView = RETURN_LABEL[opts.returnTo] ? opts.returnTo : "home";
    $("homeBtn").textContent = "← " + RETURN_LABEL[quizReturnView];
    $("backBtn").textContent = quizReturnView === "home" ? "Home" : "Back to " + RETURN_LABEL[quizReturnView];
    state.quiz = {
      id: C.uid(),
      kind: kind,
      termMode: termMode,
      mode: mode,
      mixed: mixed,
      deck: deck,
      qIndex: 0,
      score: 0,
      streak: 0,
      bestStreak: 0,
      startedAt: Date.now(),
      answered: false,
      currentCorrectIdx: -1,
      currentQMode: null,
      results: []
    };
    showView("quiz");
    $("qTotal").textContent = deck.length;
    $("autoNextChk").checked = state.autoNext;
    startTimer();
    renderQuestion();
  }

  function startTimer() {
    stopTimer();
    var tick = function () {
      if (!state.quiz) return;
      $("timer").textContent = C.fmtDuration(Date.now() - state.quiz.startedAt);
    };
    tick();
    timerHandle = setInterval(tick, 1000);
  }

  function stopTimer() {
    if (timerHandle) clearInterval(timerHandle);
    timerHandle = null;
  }

  function setProgress(fraction) {
    var pct = Math.round(fraction * 100);
    $("progressFill").style.width = pct + "%";
    $("progressBar").setAttribute("aria-valuenow", String(pct));
  }

  /* GIF pause/replay controls (WCAG 2.2.2: pause, stop, hide) */
  var gifPaused = false;
  var pauseCanvas = null;
  var userReplayed = false; // explicit replay overrides the reduced-motion auto-pause once

  function ensureMediaControls() {
    var wrap = $("imageWrap");
    if (wrap.querySelector(".media-controls")) return;
    var box = document.createElement("div");
    box.className = "media-controls";
    box.innerHTML =
      '<button type="button" class="btn small icon-btn" id="replayBtn" aria-label="Replay animation"><span aria-hidden="true">↻</span></button>' +
      '<button type="button" class="btn small icon-btn" id="pauseBtn" aria-label="Pause animation" aria-pressed="false"><span aria-hidden="true">⏸</span></button>';
    wrap.appendChild(box);
    $("replayBtn").addEventListener("click", function () {
      var img = $("throwImage");
      unpauseGif();
      userReplayed = true;
      // same-value src reassignment doesn't reliably restart a GIF everywhere;
      // a cache-busting query does, and the SW matches it with ignoreSearch
      var base = (img.getAttribute("src") || "").split("?")[0];
      if (base) img.src = base + "?r=" + Date.now();
    });
    $("pauseBtn").addEventListener("click", function () {
      if (gifPaused) unpauseGif(); else pauseGif();
    });
  }

  function pauseGif() {
    var img = $("throwImage");
    if (!img.naturalWidth || gifPaused) return;
    pauseCanvas = document.createElement("canvas");
    pauseCanvas.width = img.naturalWidth;
    pauseCanvas.height = img.naturalHeight;
    try {
      pauseCanvas.getContext("2d").drawImage(img, 0, 0);
    } catch (e) { pauseCanvas = null; return; }
    // .gif-frame shares the img's sizing rules in CSS, so the frozen
    // frame occupies exactly the same box as the animation it replaces
    pauseCanvas.className = "gif-frame" + (img.className ? " " + img.className : "");
    img.style.display = "none";
    img.insertAdjacentElement("afterend", pauseCanvas);
    gifPaused = true;
    var b = $("pauseBtn");
    if (b) {
      b.setAttribute("aria-pressed", "true");
      b.setAttribute("aria-label", "Play animation");
      b.querySelector("span").textContent = "▶";
    }
  }

  function unpauseGif() {
    if (pauseCanvas && pauseCanvas.parentNode) pauseCanvas.parentNode.removeChild(pauseCanvas);
    pauseCanvas = null;
    $("throwImage").style.display = "";
    gifPaused = false;
    var b = $("pauseBtn");
    if (b) {
      b.setAttribute("aria-pressed", "false");
      b.setAttribute("aria-label", "Pause animation");
      b.querySelector("span").textContent = "⏸";
    }
  }

  /* the corner badge on every picture: the kyu grade a technique is tested
     at, or — for throws the kyu exam doesn't ask for — its Kodokan group */
  /* the two labels every card carries: its category and its kyu belt */
  function labelsHtml(t) {
    return '<span class="card-labels">' +
      '<span class="belt-badge">' + colorDot(catOf(t).color) + esc(catOf(t).label) + "</span>" +
      '<span class="belt-badge">' + beltBadgeHtml(t) + "</span></span>";
  }

  /* the labelled block on the back of a card and in the detail view:
     Category / Group (throws) / Kyu belt / ATJA's own name */
  function factsHtml(t) {
    var g = KYU_BY_KEY[kyuOf(t)];
    var rows = [["Category", esc(catOf(t).label + " · " + catOf(t).sub)]];
    if (t.belt && BELT_META[t.belt]) rows.push(["Group", esc(t.group + " · " + BELT_META[t.belt].sub)]);
    rows.push(["Kyu belt", kyuOf(t) && g
      ? colorDot(g.color) + esc(g.label + " belt · " + g.sub)
      : "not on the kyu exam"]);
    if (t.atja && t.atja.english) rows.push(["ATJA name", esc(t.atja.english)]);
    return '<span class="card-facts">' + rows.map(function (r) {
      return '<span class="fact"><span class="fact-k">' + r[0] + '</span><span class="fact-v">' + r[1] + "</span></span>";
    }).join("") + "</span>";
  }

  function beltBadgeHtml(t) {
    var g = KYU_BY_KEY[kyuOf(t)];
    if (kyuOf(t) && g) return colorDot(g.color) + esc(g.label + " · " + g.sub);
    if (t.belt && BELT_META[t.belt]) {
      return '<span class="dot" data-belt="' + esc(t.belt) + '" aria-hidden="true"></span>' +
        esc(BELT_META[t.belt].label);
    }
    return colorDot(catOf(t).color) + esc(catOf(t).label);
  }

  /* ── Image resilience ──────────────────────────────────────────
     Mobile connections drop GIF fetches; a study card or quiz image
     must recover instead of dead-ending. Failed loads retry with
     backoff, a watchdog catches hung connections, and only after
     that do we show an error (with a manual retry).              */

  var IMG_RETRY_DELAYS = [700, 2200];
  var quizImgToken = 0; // invalidates pending retries/watchdogs on question change
  var quizImgTimers = [];

  function clearQuizImgTimers() {
    quizImgTimers.forEach(clearTimeout);
    quizImgTimers = [];
  }

  function loadQuizImage(src) {
    var token = ++quizImgToken;
    clearQuizImgTimers();
    var imageWrap = $("imageWrap");
    var img = $("throwImage");
    var attempt = 0;

    function fail() {
      if (token !== quizImgToken) return;
      imageWrap.classList.remove("loading");
      imageWrap.classList.add("error");
    }

    function tryLoad() {
      if (token !== quizImgToken) return;
      imageWrap.classList.remove("error");
      imageWrap.classList.add("loading");
      // hung connections never fire onerror — watch and retry
      quizImgTimers.push(setTimeout(function () {
        if (token === quizImgToken && imageWrap.classList.contains("loading")) retry();
      }, 12000));
      img.src = src; // same-value assignment re-runs the fetch per spec
    }

    function retry() {
      if (token !== quizImgToken) return;
      if (attempt >= IMG_RETRY_DELAYS.length) { fail(); return; }
      var delay = IMG_RETRY_DELAYS[attempt];
      attempt += 1;
      quizImgTimers.push(setTimeout(tryLoad, delay));
    }

    img.onload = function () {
      if (token !== quizImgToken) return;
      clearQuizImgTimers();
      imageWrap.classList.remove("loading");
      // WCAG: no autoplaying motion — but an explicit replay is a request for it
      if (reducedMotion.matches && !userReplayed) pauseGif();
      userReplayed = false;
    };
    img.onerror = function () {
      if (!img.getAttribute("src")) return; // ignore programmatic src clears
      retry();
    };
    tryLoad();

    // manual retry from the error state resets the backoff budget
    var retryBtn = $("imgRetryBtn");
    if (retryBtn) retryBtn.onclick = function () { attempt = 0; tryLoad(); };
  }

  /* WCAG 2.2.2 outside the quiz: every looping GIF needs a way to stop.
     Freezing = hide the img and insert a first-frame canvas beside it
     (drawImage of an animated img yields frame 1), so it can be undone. */
  function gifFrozen(img) {
    var next = img && img.nextElementSibling;
    return !!(next && next.tagName === "CANVAS" && next.classList.contains("gif-frame"));
  }

  function freezeGifElement(img) {
    if (!img || !img.isConnected || !img.naturalWidth || gifFrozen(img)) return;
    var c = document.createElement("canvas");
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    try { c.getContext("2d").drawImage(img, 0, 0); } catch (e) { return; }
    c.className = "gif-frame " + img.className;
    c.setAttribute("role", "img");
    if (img.alt) c.setAttribute("aria-label", img.alt);
    img.style.display = "none";
    img.insertAdjacentElement("afterend", c);
  }

  function unfreezeGifElement(img) {
    if (!img) return;
    if (gifFrozen(img)) img.nextElementSibling.remove();
    img.style.display = "";
  }

  /* freeze now if loaded, else as soon as it loads */
  function freezeGifWhenReady(img) {
    if (!img) return;
    if (img.complete && img.naturalWidth) freezeGifElement(img);
    else img.addEventListener("load", function () { freezeGifElement(img); }, { once: true });
  }

  function freezeGifIfReduced(img) {
    if (img && reducedMotion.matches) freezeGifWhenReady(img);
  }

  /* Retry-once-then-placeholder for images outside the quiz GIF flow
     (study card faces, the detail modal, and every still photo). */
  function attachImgRetry(img) {
    if (!img) return;
    var retried = false;
    img.addEventListener("error", function handler() {
      if (!img.getAttribute("src")) return;
      if (!retried) {
        retried = true;
        var src = img.getAttribute("src");
        setTimeout(function () {
          if (img.isConnected) img.src = src;
        }, 900);
        return;
      }
      var fallback = document.createElement("span");
      fallback.className = "img-fallback";
      fallback.textContent = "Picture couldn't load — check your connection";
      if (img.parentNode) img.parentNode.replaceChild(fallback, img);
    });
  }

  /* the quiz picture: a throw's GIF goes through the retry/watchdog loader;
     still photos replace it with a .photo-set (nothing to pause or replay) */
  function showQuizMedia(t) {
    var imageWrap = $("imageWrap");
    var img = $("throwImage");
    var old = imageWrap.querySelector(".photo-set");
    if (old) old.remove();
    var stills = !t.img;
    imageWrap.classList.toggle("stills", stills);
    img.hidden = stills;
    if (!stills) { loadQuizImage(t.img); return; }
    quizImgToken += 1; // cancel a pending GIF load from the previous question
    clearQuizImgTimers();
    imageWrap.classList.remove("loading", "error");
    img.removeAttribute("src");
    imageWrap.insertAdjacentHTML("beforeend",
      mediaHtml(t, "Photo of a judo technique — identify it from the answer options"));
    imageWrap.querySelectorAll(".photo-set img").forEach(attachImgRetry);
    tagPhotoShapes(imageWrap);
  }

  function renderQuestion() {
    var q = state.quiz;
    var t = q.deck[q.qIndex];
    q.currentQMode = questionModeFor(q, t);
    var isTerms = isTermCard(t);
    var nm = nameOf(t);
    var noun = isTerms ? "term" : catOf(t).noun;

    $("qIndex").textContent = q.qIndex + 1;
    $("score").textContent = q.score;
    updateStreakPill(q.streak);
    setProgress(q.qIndex / q.deck.length);

    $("beltBadge").innerHTML = isTerms ? termCatBadge(t) : labelsHtml(t);

    var imageWrap = $("imageWrap");
    var img = $("throwImage");
    // reset the answer-reveal alt from the previous question
    img.alt = "Animated demonstration of a judo throw — identify it from the answer options";
    var qMain = $("qMain");
    var hint = $("questionHint");
    var isVisual = q.currentQMode === "image-to-name";
    var isType = q.currentQMode === "type-answer";
    // Type It on a card whose photos aren't in yet has nothing to show
    var showMedia = (isVisual || isType) && !isTerms && hasMedia(t);

    unpauseGif();
    ensureMediaControls();
    $("quizView").querySelector(".quiz-card").classList.toggle("has-image", showMedia);

    // reset hints for the new question
    q.hintLevel = 0;
    $("hintLine").hidden = true;
    $("hintLine").textContent = "";
    $("hintBtn").disabled = false;

    var labelKey;
    if (showMedia) {
      qMain.textContent = "What " + noun + " is this?";
      hint.textContent = isType ? "Type the Japanese name — spelling is forgiving" : "Pick the correct Japanese name";
      imageWrap.style.display = "grid";
      showQuizMedia(t);
      labelKey = function (x) { return x.name; };
    } else if (isType) {
      qMain.textContent = 'Which ' + noun + ' means "' + t.english + '"?';
      hint.textContent = "Type the Japanese name — spelling is forgiving";
      imageWrap.style.display = "none";
      labelKey = function (x) { return x.name; };
    } else if (q.currentQMode === "english-to-name") {
      qMain.textContent = 'Which ' + noun + ' means "' + t.english + '"?';
      hint.textContent = isTerms ? "Pick the correct term" : "Pick the correct Japanese name";
      imageWrap.style.display = "none";
      labelKey = function (x) { return nameOf(x); };
    } else {
      qMain.textContent = 'What does "' + nm + '" mean?';
      hint.textContent = "Pick the correct English meaning";
      imageWrap.style.display = "none";
      labelKey = function (x) { return x.english; };
    }
    if (!showMedia) {
      // text question: a GIF watchdog from the previous visual question
      // must not fire a pointless retry against the hidden image
      quizImgToken += 1;
      clearQuizImgTimers();
      imageWrap.classList.remove("loading", "error");
      var stale = imageWrap.querySelector(".photo-set");
      if (stale) stale.remove(); // the previous question's photos
    }
    q.currentLabelKey = labelKey;

    var optsHost = $("options");
    var typeArea = $("typeArea");
    optsHost.innerHTML = "";

    if (isType) {
      optsHost.style.display = "none";
      typeArea.hidden = false;
      var input = $("typeInput");
      input.value = "";
      input.disabled = false;
      input.classList.remove("shake");
      $("typeSubmitBtn").disabled = false;
      $("typeGiveUpBtn").disabled = false;
      q.currentCorrectIdx = -1;
      input.focus({ preventScroll: true });
    } else {
      optsHost.style.display = "";
      typeArea.hidden = true;
      var distractors = isTerms
        ? C.pickTermDistractors(TERMS, t, 3, labelKey)
        : C.pickSmartDistractors(TECHS, t, 3, labelKey);
      var options = C.shuffle([t].concat(distractors));
      q.currentCorrectIdx = options.indexOf(t);
      options.forEach(function (item, i) {
        var b = document.createElement("button");
        b.className = "option";
        b.dataset.idx = i;
        b.innerHTML =
          '<span class="kbd" aria-hidden="true">' + (i + 1) + "</span>" +
          '<span class="opt-label">' + esc(labelKey(item)) + "</span>";
        b.addEventListener("click", function () { handleAnswer(i); });
        optsHost.appendChild(b);
      });
    }

    var fb = $("feedback");
    fb.className = "feedback";
    fb.innerHTML = "";
    $("nextBtn").disabled = true;
    q.answered = false;

    // announce the new question / move reading position (type mode focuses its input)
    if (!isType) $("questionText").focus({ preventScroll: true });

    // preload the next picture so slow connections don't stall the next question
    preloadMedia(q.deck[q.qIndex + 1]);
  }

  /* ── Hints ─────────────────────────────────────────────────
     Level 1 shows the name shape ("O____ G___"); level 2 reveals
     more letters, and in choice modes also greys out two wrong
     options. Hints are free — they're recorded, not penalized.  */

  function useHint() {
    var q = state.quiz;
    if (!q || q.answered || q.hintLevel >= 2) return;
    q.hintLevel += 1;
    var t = q.deck[q.qIndex];
    var answerText = q.currentQMode === "name-to-english" ? t.english : nameOf(t);
    var line = $("hintLine");
    line.hidden = false;
    line.textContent = "💡 " + C.maskName(answerText, q.hintLevel);

    if (q.hintLevel === 2 && q.currentQMode !== "type-answer") {
      // eliminate two wrong options
      var wrongs = Array.prototype.filter.call(
        $("options").querySelectorAll(".option"),
        function (b) { return parseInt(b.dataset.idx, 10) !== q.currentCorrectIdx && !b.classList.contains("eliminated"); }
      );
      C.shuffle(wrongs).slice(0, 2).forEach(function (b) {
        b.classList.add("eliminated");
        b.disabled = true;
      });
    }
    if (q.hintLevel >= 2) $("hintBtn").disabled = true;
    // clicking the hint button steals focus from the type input — give it back
    if (q.currentQMode === "type-answer" && !q.answered) {
      var ti = $("typeInput");
      if (!ti.disabled) ti.focus();
    }
  }

  function updateStreakPill(streak) {
    $("streak").textContent = streak;
    var hot = streak >= 3;
    $("streakPill").classList.toggle("streak-hot", hot);
    $("streakPill").firstChild.textContent = hot ? "Streak 🔥 " : "Streak ";
  }

  function handleAnswer(chosenIdx) {
    var q = state.quiz;
    if (!q || q.answered) return;
    var t = q.deck[q.qIndex];
    var correct = chosenIdx === q.currentCorrectIdx;

    var buttons = $("options").querySelectorAll(".option");
    buttons.forEach(function (b) {
      var i = parseInt(b.dataset.idx, 10);
      var name = (b.querySelector(".opt-label") || b).textContent.trim();
      b.disabled = true;
      if (i === q.currentCorrectIdx) {
        b.classList.add("correct");
        b.setAttribute("aria-label", name + " — correct answer");
      }
      if (i === chosenIdx && !correct) {
        b.classList.add("wrong");
        b.setAttribute("aria-label", name + " — your answer, incorrect");
      }
    });

    finalizeAnswer(t, correct, labelOf(buttons, chosenIdx));
  }

  function handleTypedAnswer(gaveUp) {
    var q = state.quiz;
    if (!q || q.answered) return;
    var t = q.deck[q.qIndex];
    var input = $("typeInput");
    var typed = input.value.trim();
    if (!gaveUp && !typed) {
      input.classList.remove("shake");
      void input.offsetWidth;
      input.classList.add("shake");
      return;
    }
    // any of the card's names counts (Juji Gatame for Ude Juji Gatame, …)
    var correct = !gaveUp && C.matchTechnique(typed, t, TECHS);
    input.disabled = true;
    $("typeSubmitBtn").disabled = true;
    $("typeGiveUpBtn").disabled = true;
    input.blur();
    finalizeAnswer(t, correct, gaveUp ? "(revealed)" : typed);
  }

  /* shared tail of both answer paths: scoring, SRS, feedback, focus */
  function finalizeAnswer(t, correct, chosenText) {
    var q = state.quiz;
    q.answered = true;
    $("hintBtn").disabled = true;

    if (correct) {
      q.score += 1;
      q.streak += 1;
      q.bestStreak = Math.max(q.bestStreak, q.streak);
      if (q.streak === 5 || q.streak === 10 || q.streak === 20) {
        toast("🔥 " + q.streak + " in a row!");
      }
    } else {
      q.streak = 0;
    }

    var isTerms = isTermCard(t);
    var nm = nameOf(t);
    var subLabel = isTerms
      ? (TERM_CAT_BY_KEY[t.category] ? TERM_CAT_BY_KEY[t.category].label : t.category)
      : groupLine(t);
    var thumbSrc = isTerms ? null : (mediaOf(t)[0] || null);

    q.results.push({
      name: nm,
      english: t.english,
      kanji: t.kanji,
      kind: isTerms ? "terms" : "throws",
      sub: subLabel,
      belt: isTerms ? null : (t.belt || null),
      img: thumbSrc,
      mode: q.currentQMode,
      correct: correct,
      chosen: chosenText,
      correctAnswer: q.currentLabelKey ? q.currentLabelKey(t) : nm,
      hints: q.hintLevel || 0,
      ts: Date.now()
    });

    // techniques and terms each feed their own spaced-repetition schedule + stats
    if (isTerms) {
      updateTermStats(nm, correct);
      updateTermSrs(nm, correct);
    } else {
      updateThrowStats(t.name, correct);
      updateSrs(t.name, correct);
    }

    var fb = $("feedback");
    var isVisualish = q.currentQMode === "image-to-name" || q.currentQMode === "type-answer";
    // a thumbnail only when the picture isn't already on screen (terms have none)
    var showThumb = !!thumbSrc && !isVisualish;
    var kanjiSpan = t.kanji ? ' <span lang="ja">' + esc(t.kanji) + "</span>" : "";
    fb.className = "feedback show " + (correct ? "ok" : "no");
    fb.innerHTML =
      '<span class="feedback-inner">' +
      (showThumb ? '<img class="fb-thumb" src="' + esc(thumbSrc) + '" alt="Picture of ' + esc(nm) + '" onerror="this.style.display=\'none\'" />' : "") +
      "<span>" +
      (correct
        ? "✔ Correct! <b>" + esc(nm) + "</b>" + kanjiSpan + " — <i>" + esc(t.english) + "</i>"
        : "✖ The answer is <b>" + esc(nm) + "</b>" + kanjiSpan + " — <i>" + esc(t.english) + "</i>") +
      '<span class="fb-detail" style="display:block;">' + esc(subLabel) +
      (q.hintLevel ? " · 💡 hint used" : "") + "</span>" +
      "</span>" +
      "</span>";
    if (isGifSrc(thumbSrc)) freezeGifIfReduced(fb.querySelector(".fb-thumb"));

    // after answering, the alt text may reveal the technique (visual modes only)
    if (!isTerms) {
      $("throwImage").alt = "Animation of " + nm;
      $("imageWrap").querySelectorAll(".photo-set img").forEach(function (im, i, all) {
        im.alt = "Photo of " + nm + (all.length > 1 ? " (" + (i + 1) + " of " + all.length + ")" : "");
      });
    }

    $("score").textContent = q.score;
    updateStreakPill(q.streak);
    setProgress((q.qIndex + 1) / q.deck.length);

    // on small screens the feedback can sit below the fold
    if (window.innerHeight < 800 || window.innerWidth < 700) {
      fb.scrollIntoView({ block: "nearest", behavior: reducedMotion.matches ? "auto" : "smooth" });
    }

    var nextBtn = $("nextBtn");
    nextBtn.disabled = false;
    if (state.autoNext && correct) {
      autoNextHandle = setTimeout(function () {
        // never advance behind an open dialog
        if (state.quiz === q && q.answered && $("modal").hidden && $("confirmModal").hidden) nextQuestion();
      }, 1100);
    } else {
      nextBtn.focus();
    }
  }

  function labelOf(buttons, idx) {
    var b = buttons[idx];
    if (!b) return "";
    var l = b.querySelector(".opt-label");
    return l ? l.textContent : "";
  }

  function updateThrowStats(name, correct) {
    var ts = getThrowStats();
    if (!ts[name]) ts[name] = { seen: 0, correct: 0, lastSeen: 0 };
    ts[name].seen += 1;
    if (correct) ts[name].correct += 1;
    ts[name].lastSeen = Date.now();
    storage.set(KEY.throws, ts);
  }

  function updateSrs(name, correct, flag) {
    var srs = getSrs();
    var next = C.srsOnAnswer(srs[name], correct, Date.now());
    next.flag = flag !== undefined ? flag : (srs[name] ? srs[name].flag : null);
    srs[name] = next;
    storage.set(KEY.srs, srs);
    return next;
  }

  // the term equivalents — same Leitner logic, keyed by t.term in their own store
  function updateTermStats(name, correct) {
    var ts = getTermStats();
    if (!ts[name]) ts[name] = { seen: 0, correct: 0, lastSeen: 0 };
    ts[name].seen += 1;
    if (correct) ts[name].correct += 1;
    ts[name].lastSeen = Date.now();
    storage.set(KEY.termStats, ts);
  }

  function updateTermSrs(name, correct, flag) {
    var srs = getTermSrs();
    var next = C.srsOnAnswer(srs[name], correct, Date.now());
    next.flag = flag !== undefined ? flag : (srs[name] ? srs[name].flag : null);
    srs[name] = next;
    storage.set(KEY.termSrs, srs);
    return next;
  }

  function nextQuestion() {
    var q = state.quiz;
    if (!q || !q.answered) return;
    clearTimeout(autoNextHandle);
    q.qIndex += 1;
    if (q.qIndex >= q.deck.length) { finishQuiz(false); return; }
    renderQuestion();
  }

  function finishQuiz(partial) {
    var q = state.quiz;
    if (!q) return;
    stopTimer();
    clearTimeout(autoNextHandle);
    quizImgToken += 1; // cancel pending image retries/watchdogs
    clearQuizImgTimers();
    var completedAt = Date.now();
    var totalAnswered = q.results.length;

    var entry = {
      id: q.id,
      completedAt: completedAt,
      durationMs: completedAt - q.startedAt,
      mode: q.mode,
      kind: q.kind,                 // in-memory only (sanitizeHistory drops it) — used by the summary's Retry
      termMode: q.termMode,         // ditto
      mixed: q.mixed,               // ditto — so Retry keeps a mixed drill mixed
      total: partial ? totalAnswered : q.deck.length,
      score: q.score,
      bestStreak: q.bestStreak,
      partial: !!partial && totalAnswered < q.deck.length,
      results: q.results.slice()
    };
    if (entry.total > 0) {
      var hist = getHistory();
      hist.unshift(entry);
      storage.set(KEY.history, hist.slice(0, 200));
      recordActivity();
    }
    state.quiz = null;
    renderSummary(entry);
    showView("summary");
    // move reading position so "Quiz complete!" is announced
    var st = $("summaryTitle");
    if (st) st.focus({ preventScroll: true });
  }

  function endNow() {
    if (!state.quiz) return;
    if (state.quiz.results.length === 0) {
      showConfirm({
        title: "End the quiz?",
        message: "You haven't answered anything yet — nothing will be saved.",
        okLabel: "End quiz"
      }).then(function (yes) {
        if (!yes) return;
        abandonQuiz();
        showView(quizReturnView);
      });
      return;
    }
    showConfirm({
      title: "End the quiz now?",
      message: "It will be saved to history as a partial test.",
      okLabel: "End & save"
    }).then(function (yes) { if (yes) finishQuiz(true); });
  }

  /* ═══════════ Summary ═══════════ */

  function renderSummary(entry) {
    var total = entry.total;
    var score = entry.score;
    var pct = total ? Math.round((score / total) * 100) : 0;

    var msg = "Good effort — keep drilling!";
    if (total === 0) msg = "Quiz ended early.";
    else if (pct === 100) msg = "Flawless! 一本 — Ippon!";
    else if (pct >= 85) msg = "Excellent — strong recall.";
    else if (pct >= 70) msg = "Solid work.";
    else if (pct >= 50) msg = "Getting there — another round will help.";
    $("summaryLine").textContent = msg + (entry.partial ? " (ended early)" : "");

    // count-up animation for the big score
    var scoreEl = $("finalScore");
    if (reducedMotion.matches || score === 0) {
      scoreEl.textContent = score + " / " + total;
    } else {
      var start = null;
      var dur = 650;
      var step = function (ts) {
        if (!start) start = ts;
        var p = Math.min(1, (ts - start) / dur);
        scoreEl.textContent = Math.round(score * p) + " / " + total;
        if (p < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }

    $("m-acc").textContent = total ? pct + "%" : "—";
    $("m-time").textContent = C.fmtDuration(entry.durationMs);
    $("m-streak").textContent = entry.bestStreak || 0;
    $("m-avg").textContent = total ? C.fmtDuration(entry.durationMs / total) : "—";

    var wrong = entry.results.filter(function (r) { return !r.correct; });
    var wrongPanel = $("wrongPanel");
    var wrongList = $("wrongList");
    wrongPanel.hidden = wrong.length === 0;
    // a due drill can hold both techniques and terms
    var wh = $("wrongHint");
    var wrongTerms = wrong.filter(function (r) { return r.kind === "terms"; }).length;
    if (wh) wh.textContent =
      wrongTerms === 0 ? "Tap a row to see the technique again." :
      wrongTerms === wrong.length ? "Tap a row for the term's details." :
      "Tap a row for details.";
    wrongList.innerHTML = "";
    wrong.forEach(function (r) {
      var row = document.createElement("button");
      row.className = "wrong-row";
      row.setAttribute("aria-label", r.name + " — view details");
      // techniques show their picture; terms (and cards without one yet) show a kanji chip instead
      var thumb = r.img
        ? '<img class="thumb" src="' + esc(r.img) + '" alt="" loading="lazy" ' +
          "onerror=\"this.outerHTML='<span class=&quot;thumb-placeholder&quot;>no image</span>'\" />"
        : '<span class="thumb-placeholder term-thumb" lang="ja">' + esc(r.kanji || r.name) + "</span>";
      var subLabel = r.sub || (BELT_META[r.belt] ? BELT_META[r.belt].label : (r.belt || ""));
      row.innerHTML =
        thumb +
        "<span><span class=\"name\" style=\"display:block;\">" + esc(r.name) +
        ' <span class="muted small">— ' + esc(r.english) + "</span></span>" +
        '<span class="muted small" style="display:block;">' + esc(subLabel) + "</span>" +
        '<span class="what-i-said">You said <b>' + esc(r.chosen) + "</b> · correct: <b>" + esc(r.correctAnswer) + "</b></span></span>";
      row.addEventListener("click", function () { openCardDetail(r.name); });
      wrongList.appendChild(row);
    });
    // a long wrong-list is a wall of looping GIFs — honor reduced motion here too
    wrongList.querySelectorAll("img.thumb").forEach(function (im) {
      if (isGifSrc(im.getAttribute("src"))) freezeGifIfReduced(im);
    });

    $("retryWrongBtn").hidden = wrong.length === 0;
    $("retryWrongBtn").dataset.names = JSON.stringify(wrong.map(function (r) { return r.name; }));
    $("retryWrongBtn").dataset.kind = entry.kind || "throws";
    $("retryWrongBtn").dataset.termmode = entry.termMode || "";
    $("retryWrongBtn").dataset.mixed = entry.mixed ? "1" : "";

    // after a due drill, "again" means whatever is STILL due — and nothing when it's all cleared
    var again = $("restartBtn");
    if (entry.kind === "due") {
      var left = countAllDue(Date.now());
      again.hidden = left === 0;
      again.textContent = "Drill what’s still due (" + left + ")";
    } else {
      again.hidden = false;
      again.textContent = "Play Again";
    }

    if (pct === 100 && total > 0) fireConfetti();
  }

  function retryWrongOnly() {
    var btn = $("retryWrongBtn");
    var names;
    try { names = JSON.parse(btn.dataset.names || "[]"); } catch (e) { names = []; }
    // a missed card is a technique or a term — look each name up in both sets
    var pool = names.map(function (n) { return TECH_BY_NAME[n] || TERM_BY_NAME[n]; }).filter(Boolean);
    if (!pool.length) return;
    var kind = btn.dataset.kind || "throws";
    if (kind === "throws") {
      startQuiz({ deck: C.shuffle(pool), mixed: btn.dataset.mixed === "1", returnTo: quizReturnView, replay: lastQuiz.replay });
    } else {
      startQuiz({
        deck: C.shuffle(pool),
        kind: kind,
        termMode: btn.dataset.termmode || "name-to-english",
        returnTo: quizReturnView
      });
    }
  }

  /* ═══════════ Confetti (tiny, dependency-free) ═══════════ */

  function fireConfetti() {
    if (reducedMotion.matches) return;
    var canvas = $("confettiCanvas");
    canvas.hidden = false;
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    var ctx = canvas.getContext("2d");
    var colors = ["#e5484d", "#f5c518", "#3b82f6", "#22c55e", "#f97316", "#ffffff"];
    var parts = [];
    for (var i = 0; i < 140; i++) {
      parts.push({
        x: canvas.width / 2 + (Math.random() - 0.5) * canvas.width * 0.4,
        y: canvas.height * 0.3,
        vx: (Math.random() - 0.5) * 11,
        vy: -(Math.random() * 9 + 3),
        s: Math.random() * 7 + 4,
        c: colors[Math.floor(Math.random() * colors.length)],
        r: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.25
      });
    }
    var start = Date.now();
    (function frame() {
      var elapsed = Date.now() - start;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      parts.forEach(function (p) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.28;
        p.r += p.vr;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.r);
        ctx.fillStyle = p.c;
        ctx.globalAlpha = Math.max(0, 1 - elapsed / 2000);
        ctx.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * 0.6);
        ctx.restore();
      });
      if (elapsed < 2000) requestAnimationFrame(frame);
      else { ctx.clearRect(0, 0, canvas.width, canvas.height); canvas.hidden = true; }
    })();
  }

  /* ═══════════ Study (flashcards) ═══════════ */

  function computeStudyDeck() {
    var deck = C.filterThrows(TECHS, { query: state.study.query, cats: state.cats, kyus: state.kyus });
    var srs = getSrs();
    var stats = getThrowStats();
    var now = Date.now();
    var f = state.study.filter;
    if (f === "due") deck = deck.filter(function (t) { return srs[t.name] && C.srsIsDue(srs[t.name], now); });
    else if (f === "review") deck = deck.filter(function (t) { return srs[t.name] && srs[t.name].flag === "review"; });
    else if (f === "unseen") deck = deck.filter(function (t) { return !srs[t.name] && !stats[t.name]; });
    // belt by belt: yellow first, the throws beyond the kyu exam last
    // (sort is stable, so each grade keeps throws → chokes → locks → falls)
    return deck.slice().sort(function (a, b) {
      return KYU_KEYS.indexOf(kyuOf(a)) - KYU_KEYS.indexOf(kyuOf(b));
    });
  }

  function refreshStudy(keepIndex) {
    cancelPendingMark(); // filter/search changes supersede a pending sweep-advance
    var s = state.study;
    var current = keepIndex && s.deck.length ? s.deck[s.index] : null;
    var deck = computeStudyDeck();
    // apply the stable shuffled order (a fresh shuffle per keystroke would
    // yank the current card out from under the user)
    if (s.shuffled && s.order) {
      deck = deck.slice().sort(function (a, b) { return s.order[a.name] - s.order[b.name]; });
    }
    s.deck = deck;
    s.index = 0;
    if (current) {
      var at = deck.indexOf(current);
      if (at >= 0) s.index = at;
    }
    s.flipped = false;
    renderStudyCard();
  }

  function studyStatsPills(t) {
    var stats = getThrowStats()[t.name];
    var srs = getSrs()[t.name];
    var bits = [];
    if (stats && stats.seen) bits.push('<span class="pill">Accuracy <b>' + Math.round((stats.correct / stats.seen) * 100) + "%</b></span>");
    if (srs) bits.push('<span class="pill">Box <b>' + srs.box + "/5</b></span>");
    if (srs && srs.flag === "known") bits.push('<span class="pill">✓ known</span>');
    if (srs && srs.flag === "review") bits.push('<span class="pill">↻ review</span>');
    return bits.join("");
  }

  function renderStudyCard() {
    var s = state.study;
    var card = $("flashcard");
    var empty = $("studyEmpty");
    var deck = s.deck;

    $("studyFill").style.width = deck.length ? ((s.index + 1) / deck.length) * 100 + "%" : "0%";

    if (!deck.length) {
      card.hidden = true;
      empty.hidden = false;
      $("studyCounts").textContent = "0 cards";
      $("lookupLink").hidden = true;
      return;
    }
    card.hidden = false;
    empty.hidden = true;

    var t = deck[s.index];
    var count = (s.index + 1) + " / " + deck.length;
    var front = $("cardFront");
    var back = $("cardBack");

    var gif = !!t.img;
    var frontInner;
    if (s.front === "visual" && hasMedia(t)) {
      frontInner = mediaHtml(t, gif
        ? "Animated demonstration of a judo throw — flip the card for the name"
        : "Photo of a judo technique — flip the card for the name");
    } else if (s.front === "visual") {
      // photos not added yet — prompt with the meaning so the card still works
      frontInner = '<span class="front-word">' + esc(t.english) +
        '<span class="photo-soon">photos coming soon</span></span>';
    } else if (s.front === "name") {
      frontInner = '<span class="front-word">' + esc(t.name) +
        '<span class="kanji-sub" lang="ja">' + esc(t.kanji) + "</span></span>";
    } else {
      frontInner = '<span class="front-word">' + esc(t.english) + "</span>";
    }
    var touchy = window.matchMedia("(pointer: coarse)").matches;
    front.innerHTML =
      labelsHtml(t) +
      '<span class="card-count">' + count + "</span>" +
      frontInner +
      '<span class="face-hint">' + (touchy ? "tap to flip · swipe for next" : "tap / space to flip") + "</span>";

    back.innerHTML =
      labelsHtml(t) +
      '<span class="card-count">' + count + "</span>" +
      (s.front !== "visual" ? mediaHtml(t, (gif ? "Animation of " : "Photo of ") + t.name) : "") +
      '<span class="back-name">' + esc(t.name) + "</span>" +
      '<span class="back-kanji" lang="ja">' + esc(t.kanji) + "</span>" +
      '<span class="back-english">' + esc(t.english) + "</span>" +
      factsHtml(t) +
      (t.note ? '<span class="term-note">' + esc(t.note) + "</span>" : "") +
      refHtml(t) +
      '<span class="back-stats">' + studyStatsPills(t) + "</span>";

    card.classList.toggle("flipped", s.flipped);
    card.setAttribute("aria-label", cardLabel(t, s, count));
    announceStudy(cardLabel(t, s, count));

    card.querySelectorAll("img.throw-photo").forEach(attachImgRetry);
    tagPhotoShapes(card);
    attachImgRetry(front.querySelector("img.throw-gif"));    card.classList.toggle("flipped", s.flipped);
    card.setAttribute("aria-label", cardLabel(t, s, count));
    announceStudy(cardLabel(t, s, count));

    attachImgRetry(front.querySelector("img.throw-gif"));
    attachImgRetry(back.querySelector("img.throw-gif"));
    applyStudyGifState();

    var srs = getSrs()[t.name];
    $("knowBtn").setAttribute("aria-pressed", String(!!(srs && srs.flag === "known")));
    $("reviewBtn").setAttribute("aria-pressed", String(!!(srs && srs.flag === "review")));

    updateStudyCounts();

    // "more pictures" opens an image search for the card on screen
    var look = $("lookupLink");
    look.href = lookupUrl(t);
    look.hidden = false;

    preloadMedia(deck[s.index + 1]);
  }

  function updateStudyCounts() {
    var srs = getSrs();
    var known = 0, review = 0;
    state.study.deck.forEach(function (t) {
      var e = srs[t.name];
      if (e && e.flag === "known") known++;
      if (e && e.flag === "review") review++;
    });
    $("studyCounts").textContent =
      state.study.deck.length + " cards · " + known + " known · " + review + " to review";
  }

  /* the accessible name must describe the VISIBLE face, not a generic label */
  function cardLabel(t, s, count) {
    if (s.flipped) {
      return t.name + ", " + t.kanji + ", " + t.english + ". " + groupLine(t) +
        (t.atja ? ". " + atjaText(t) : "") + (t.note ? ". " + t.note : "") + " — press to flip back";
    }
    var front =
      s.front === "name" ? t.name + ", " + t.kanji :
      s.front === "english" || !hasMedia(t) ? t.english :
      t.img ? "animation of a throw" : "photos of a " + catOf(t).noun;
    return "Card " + count + ": " + front + " — press to flip";
  }

  /* aria-label changes on an already-focused element aren't re-announced —
     mirror card state into a polite live region so flips/moves are heard */
  function announceStudy(text) {
    var live = $("studyLive");
    if (live) live.textContent = text;
  }

  /* study pause toggle (and the reduced-motion default) — freezes whatever
     GIFs the current card carries; a fresh render animates again unless paused */
  function applyStudyGifState() {
    var card = $("flashcard");
    var imgs = card.querySelectorAll("img.throw-gif");
    imgs.forEach(state.study.paused ? freezeGifWhenReady : unfreezeGifElement);
    var b = $("studyPauseBtn");
    b.setAttribute("aria-pressed", String(state.study.paused));
    b.setAttribute("aria-label", state.study.paused ? "Play animations" : "Pause animations");
    b.querySelector("span").textContent = state.study.paused ? "▶" : "⏸";
  }

  function flipCard() {
    var s = state.study;
    if (!s.deck.length) return;
    s.flipped = !s.flipped;
    // toggle without re-rendering faces so the GIF doesn't restart mid-flip
    var card = $("flashcard");
    var t = s.deck[s.index];
    var label = cardLabel(t, s, (s.index + 1) + " / " + s.deck.length);
    card.classList.toggle("flipped", s.flipped);
    card.setAttribute("aria-label", label);
    announceStudy(label);
  }

  /* jump between cards without animating the un-flip */
  function resetFlipInstant() {
    var card = $("flashcard");
    card.style.transition = "none";
    card.classList.remove("flipped");
    void card.offsetWidth; // reflow so the removal isn't animated
    card.style.transition = "";
  }

  function studyNav(dir) {
    var s = state.study;
    if (!s.deck.length) return;
    cancelPendingMark(); // user navigation supersedes a pending sweep-advance
    s.index = (s.index + dir + s.deck.length) % s.deck.length;
    s.flipped = false;
    resetFlipInstant();
    var card = $("flashcard");
    card.classList.remove("slide-left", "slide-right");
    void card.offsetWidth;
    card.classList.add(dir > 0 ? "slide-left" : "slide-right");
    renderStudyCard();
  }

  var markAnimHandle = null;

  /* stop a pending sweep without advancing (for when the user
     navigates themselves during the animation window) */
  function cancelPendingMark() {
    if (!markAnimHandle) return false;
    clearTimeout(markAnimHandle);
    markAnimHandle = null;
    $("flashcard").classList.remove("mark-known", "mark-review");
    return true;
  }

  /* a second mark during the sweep animation must not be dropped —
     finish the pending advance instantly, then mark the next card */
  function completePendingMark() {
    if (cancelPendingMark()) studyNav(1);
  }

  function markCard(flag) {
    var s = state.study;
    if (!s.deck.length) return;
    completePendingMark();
    var t = s.deck[s.index];
    var entry = updateSrs(t.name, flag === "known", flag);
    recordActivity();
    var days = C.LEITNER_INTERVALS_DAYS[entry.box - 1];
    toast(flag === "known"
      ? t.name + " → box " + entry.box + " · next review in " + (days === 0 ? "today" : days + "d")
      : t.name + " marked for review");
    // the card sweeps out toward the verdict before the next one arrives
    var card = $("flashcard");
    var cls = flag === "known" ? "mark-known" : "mark-review";
    if (reducedMotion.matches) { studyNav(1); return; }
    card.classList.add(cls);
    markAnimHandle = setTimeout(function () {
      markAnimHandle = null;
      card.classList.remove(cls);
      studyNav(1);
    }, 280);
  }

  /* ═══════════ Library ═══════════
     Every card, grouped three ways: by the kyu grade it is tested at
     (the default — "what do I need for my next belt?"), by technique
     category, or by the Kodokan gokyo group. Each section can be
     quizzed on its own. */

  function librarySections(by) {
    var catSection = function (c) {
      return { label: c.label, sub: c.sub, dot: colorDot(c.color), has: function (t) { return t.cat === c.key; } };
    };
    if (by === "cat") return CATEGORIES.map(catSection);
    if (by === "gokyo") {
      return BELT_ORDER.map(function (belt) {
        return {
          label: BELT_META[belt].label, sub: BELT_META[belt].sub,
          dot: '<span class="dot" data-belt="' + esc(belt) + '" aria-hidden="true"></span>',
          has: function (t) { return t.belt === belt; }
        };
      }).concat(CATEGORIES.filter(function (c) { return c.key !== "nage"; }).map(catSection));
    }
    return KYU_GROUPS.map(function (g) {
      return { label: g.label, sub: g.sub, dot: colorDot(g.color), has: function (t) { return kyuOf(t) === g.kyu; } };
    });
  }

  function libraryTile(t, by, stats, srs, now) {
    var s = stats[t.name];
    var e = srs[t.name];
    var badges = "";
    if (s && s.seen) {
      var pct = Math.round((s.correct / s.seen) * 100);
      var cls = pct < 50 ? "bad" : pct < 80 ? "mid" : "good";
      badges += '<span class="acc-pill ' + cls + '">' + pct + "%</span>";
    }
    if (e && C.srsIsDue(e, now)) badges += '<span class="pill">due</span>';
    // the section heading already says one thing about the card — the tile adds the other
    var g = KYU_BY_KEY[kyuOf(t)];
    var tag = by === "kyu"
      ? (t.cat !== "nage" ? catOf(t).noun : "")
      : (kyuOf(t) && g ? g.label + " · " + g.sub : "");
    var tile = document.createElement("button");
    tile.className = "throw-tile";
    tile.setAttribute("aria-label", t.name + ", " + t.english + (tag ? ", " + tag : "") + " — view details");
    tile.innerHTML =
      "<span><span class=\"t-name\">" + esc(t.name) +
      '<span class="t-kanji" lang="ja">' + esc(t.kanji) + "</span></span>" +
      '<span class="t-english" style="display:block;">' + esc(t.english) + "</span>" +
      (tag ? '<span class="t-tag">' + (by !== "kyu" && g ? colorDot(g.color) : "") + esc(tag) + "</span>" : "") +
      "</span>" +
      '<span class="t-badges">' + badges + "</span>";
    tile.addEventListener("click", function () { openThrowDetail(t.name); });
    return tile;
  }

  /* quiz exactly the cards a Library section is showing, in the Home quiz mode */
  function quizSection(items) {
    var deck = state.mode === "smart"
      ? C.buildSmartDeck(C.shuffle(items), getSrs(), getThrowStats(), "all", Date.now())
      : C.buildDeck(items, "all");
    startQuiz({ deck: deck, returnTo: "library", replay: true });
  }

  function renderLibrary() {
    var host = $("libraryGroups");
    var q = state.libraryQuery;
    var by = state.libraryGroup;
    var matches = C.filterThrows(TECHS, { query: q });
    $("libraryCount").textContent = matches.length + " of " + TOTAL + " techniques";
    host.innerHTML = "";
    var stats = getThrowStats();
    var srs = getSrs();
    var now = Date.now();

    librarySections(by).forEach(function (sec) {
      var items = matches.filter(sec.has);
      if (!items.length) return;
      var section = document.createElement("section");
      section.setAttribute("aria-label", sec.label + ", " + sec.sub);
      var grid = document.createElement("div");
      grid.className = "library-grid";
      items.forEach(function (t) { grid.appendChild(libraryTile(t, by, stats, srs, now)); });

      var all = TECHS.filter(sec.has);
      var mastered = C.masteredCount(stats, all);
      var pctMastered = all.length ? Math.round((mastered / all.length) * 100) : 0;
      var head = document.createElement("div");
      head.className = "library-group-head";
      head.innerHTML =
        '<h2 class="library-group-title">' + sec.dot +
        esc(sec.label) + ' <span class="sub">' + esc(sec.sub) + " · " + items.length + " " + nounFor(items, items.length) + "</span>" +
        '<span class="mastery-wrap" title="' + mastered + " of " + all.length + ' mastered">' +
        '<span class="mastery-bar" aria-hidden="true"><span style="width:' + pctMastered + '%"></span></span>' +
        '<span class="sub">' + mastered + "/" + all.length + "</span></span></h2>";
      var quizBtn = document.createElement("button");
      quizBtn.className = "btn ghost small";
      quizBtn.textContent = "▶ Quiz these";
      quizBtn.setAttribute("aria-label", "Quiz the " + items.length + " " + nounFor(items, items.length) +
        " in " + sec.label + ", " + sec.sub);
      quizBtn.addEventListener("click", function () { quizSection(items); });
      head.appendChild(quizBtn);
      section.appendChild(head);
      section.appendChild(grid);
      host.appendChild(section);
    });

    if (!matches.length) {
      host.innerHTML = '<div class="empty-note card panel">No techniques match "' + esc(q) + '".</div>';
    }
  }

  /* ═══════════ Terms (vocabulary flashcards + glossary) ═══════════
     General judo language, not techniques: no images, no kyu grades.
     A lightweight flip-card deck plus a grouped glossary, filterable
     by category and searchable. Pure logic lives in core.filterTerms. */

  function termCatBadge(term) {
    var cat = TERM_CAT_BY_KEY[term.category];
    var color = cat ? cat.color : "#888";
    var label = cat ? cat.label : term.category;
    return '<span class="belt-badge"><span class="dot" style="background:' + esc(color) +
      ';" aria-hidden="true"></span>' + esc(label) + "</span>";
  }

  function renderTermCatChips() {
    var host = $("termCatChips");
    host.innerHTML = "";
    TERM_CATEGORIES.forEach(function (c) {
      var count = TERMS.filter(function (t) { return t.category === c.key; }).length;
      var btn = document.createElement("button");
      btn.className = "chip";
      btn.setAttribute("aria-pressed", String(state.terms.selectedCats.has(c.key)));
      btn.innerHTML =
        '<span class="dot" style="background:' + esc(c.color) + ';" aria-hidden="true"></span>' +
        esc(c.label) + ' <span class="count">(' + count + ")</span>";
      btn.addEventListener("click", function () {
        var sel = state.terms.selectedCats;
        if (sel.has(c.key)) sel.delete(c.key); else sel.add(c.key);
        renderTermCatChips();
        refreshTerms();
        // the re-render replaced this chip — put focus back on its successor
        var again = host.children[TERM_CATEGORIES.indexOf(c)];
        if (again) again.focus();
      });
      host.appendChild(btn);
    });
  }

  function computeTermDeck() {
    // an empty category set yields no terms (mirrors belt chips in Study)
    var deck = C.filterTerms(TERMS, { query: state.terms.query, categories: state.terms.selectedCats });
    var srs = getTermSrs();
    var stats = getTermStats();
    var now = Date.now();
    var f = state.terms.filter;
    if (f === "due") deck = deck.filter(function (t) { return srs[t.term] && C.srsIsDue(srs[t.term], now); });
    else if (f === "review") deck = deck.filter(function (t) { return srs[t.term] && srs[t.term].flag === "review"; });
    else if (f === "unseen") deck = deck.filter(function (t) { return !srs[t.term] && !stats[t.term]; });
    return deck;
  }

  function termStatsPills(t) {
    var stats = getTermStats()[t.term];
    var srs = getTermSrs()[t.term];
    var bits = [];
    if (stats && stats.seen) bits.push('<span class="pill">Accuracy <b>' + Math.round((stats.correct / stats.seen) * 100) + "%</b></span>");
    if (srs) bits.push('<span class="pill">Box <b>' + srs.box + "/5</b></span>");
    if (srs && srs.flag === "known") bits.push('<span class="pill">✓ known</span>');
    if (srs && srs.flag === "review") bits.push('<span class="pill">↻ review</span>');
    return bits.join("");
  }

  function updateTermCounts() {
    var srs = getTermSrs();
    var now = Date.now();
    var known = 0, review = 0, due = 0;
    state.terms.deck.forEach(function (t) {
      var e = srs[t.term];
      if (e && e.flag === "known") known++;
      if (e && e.flag === "review") review++;
      if (e && C.srsIsDue(e, now)) due++;
    });
    var n = state.terms.deck.length;
    var txt = n + (n === 1 ? " term · " : " terms · ") + known + " known · " + review + " to review" +
      (due ? " · " + due + " due" : "");
    // it's a live region — only write when it changes, or every card flip re-announces it
    var pill = $("termCounts");
    if (pill.textContent !== txt) pill.textContent = txt;
  }

  function indexOfTerm(deck, term) {
    for (var i = 0; i < deck.length; i++) if (deck[i].term === term.term) return i;
    return -1;
  }

  function applyTermLayout() {
    var cards = state.terms.layout === "cards";
    $("termCardsWrap").hidden = !cards;
    $("termGlossary").hidden = cards;
  }

  function refreshTerms(keepIndex) {
    cancelPendingTermMark(); // filter/search changes supersede a pending sweep-advance
    var t = state.terms;
    var current = keepIndex && t.deck.length ? t.deck[t.index] : null;
    var deck = computeTermDeck();
    if (t.shuffled && t.order) {
      deck = deck.slice().sort(function (a, b) { return t.order[a.term] - t.order[b.term]; });
    }
    t.deck = deck;
    t.index = 0;
    if (current) {
      var at = indexOfTerm(deck, current);
      if (at >= 0) t.index = at;
    }
    t.flipped = false;
    applyTermLayout();
    renderTermCard();
    renderTermGlossary();
    // the glossary has no card to announce — report the result count instead
    if (t.layout !== "cards") {
      announceTerm(deck.length
        ? deck.length + (deck.length === 1 ? " term" : " terms") + " shown"
        : "No terms match your filters");
    }
  }

  function termCardLabel(term, t, count) {
    if (t.flipped) {
      return term.term + (term.kanji ? ", " + term.kanji : "") + ". " + term.english + ". " +
        (term.note || "") + " — press to flip back";
    }
    return "Card " + count + ": " + term.term + (term.kanji ? ", " + term.kanji : "") +
      " — press to flip for the meaning";
  }

  function announceTerm(text) {
    var live = $("termLive");
    if (live) live.textContent = text;
  }

  function renderTermCard() {
    var t = state.terms;
    var card = $("termCard");
    var empty = $("termEmpty");
    var deck = t.deck;

    $("termFill").style.width = deck.length ? ((t.index + 1) / deck.length) * 100 + "%" : "0%";

    if (!deck.length) {
      card.hidden = true;
      empty.hidden = false;
      $("termCounts").textContent = "0 terms";
      return;
    }
    card.hidden = false;
    empty.hidden = true;

    var term = deck[t.index];
    var cat = TERM_CAT_BY_KEY[term.category] || { label: term.category };
    var count = (t.index + 1) + " / " + deck.length;
    var touchy = window.matchMedia("(pointer: coarse)").matches;

    $("termFront").innerHTML =
      termCatBadge(term) +
      '<span class="card-count">' + count + "</span>" +
      '<span class="front-word">' + esc(term.term) +
      (term.kanji ? '<span class="kanji-sub" lang="ja">' + esc(term.kanji) + "</span>" : "") +
      "</span>" +
      '<span class="face-hint">' + (touchy ? "tap to flip · swipe for next" : "tap / space to flip") + "</span>";

    $("termBack").innerHTML =
      '<span class="card-count">' + count + "</span>" +
      '<span class="back-name">' + esc(term.term) + "</span>" +
      (term.kanji ? '<span class="back-kanji" lang="ja">' + esc(term.kanji) + "</span>" : "") +
      '<span class="back-english">' + esc(term.english) + "</span>" +
      (term.note ? '<span class="term-note">' + esc(term.note) + "</span>" : "") +
      '<span class="back-group">' + esc(cat.label) + "</span>" +
      '<span class="back-stats">' + termStatsPills(term) + "</span>";

    card.classList.toggle("flipped", t.flipped);
    card.setAttribute("aria-label", termCardLabel(term, t, count));
    announceTerm(termCardLabel(term, t, count));

    var srs = getTermSrs()[term.term];
    $("termKnowBtn").setAttribute("aria-pressed", String(!!(srs && srs.flag === "known")));
    $("termReviewBtn").setAttribute("aria-pressed", String(!!(srs && srs.flag === "review")));

    updateTermCounts();
  }

  /* ── Term study marks (spaced repetition) ──────────────────── */

  var termMarkHandle = null;

  function cancelPendingTermMark() {
    if (!termMarkHandle) return false;
    clearTimeout(termMarkHandle);
    termMarkHandle = null;
    $("termCard").classList.remove("mark-known", "mark-review");
    return true;
  }

  function completePendingTermMark() {
    if (cancelPendingTermMark()) termNav(1);
  }

  function markTermCard(flag) {
    var s = state.terms;
    if (!s.deck.length) return;
    completePendingTermMark();
    var term = s.deck[s.index];
    var entry = updateTermSrs(term.term, flag === "known", flag);
    recordActivity();
    var days = C.LEITNER_INTERVALS_DAYS[entry.box - 1];
    toast(flag === "known"
      ? term.term + " → box " + entry.box + " · next review in " + (days === 0 ? "today" : days + "d")
      : term.term + " marked for review");
    var card = $("termCard");
    var cls = flag === "known" ? "mark-known" : "mark-review";
    if (reducedMotion.matches) { termNav(1); return; }
    card.classList.add(cls);
    termMarkHandle = setTimeout(function () {
      termMarkHandle = null;
      card.classList.remove(cls);
      termNav(1);
    }, 280);
  }

  function termFlip() {
    var t = state.terms;
    if (!t.deck.length) return;
    t.flipped = !t.flipped;
    var card = $("termCard");
    var term = t.deck[t.index];
    var label = termCardLabel(term, t, (t.index + 1) + " / " + t.deck.length);
    card.classList.toggle("flipped", t.flipped);
    card.setAttribute("aria-label", label);
    announceTerm(label);
  }

  function resetTermFlipInstant() {
    var card = $("termCard");
    card.style.transition = "none";
    card.classList.remove("flipped");
    void card.offsetWidth; // reflow so the un-flip isn't animated
    card.style.transition = "";
  }

  function termNav(dir) {
    var t = state.terms;
    if (!t.deck.length) return;
    cancelPendingTermMark(); // user navigation supersedes a pending sweep-advance
    t.index = (t.index + dir + t.deck.length) % t.deck.length;
    t.flipped = false;
    resetTermFlipInstant();
    var card = $("termCard");
    card.classList.remove("slide-left", "slide-right");
    void card.offsetWidth;
    card.classList.add(dir > 0 ? "slide-left" : "slide-right");
    renderTermCard();
  }

  function shuffleTerms() {
    var t = state.terms;
    if (!t.deck.length) return;
    cancelPendingTermMark();
    t.shuffled = true;
    t.order = {};
    C.shuffle(TERMS).forEach(function (term, i) { t.order[term.term] = i; });
    t.deck = t.deck.slice().sort(function (a, b) { return t.order[a.term] - t.order[b.term]; });
    t.index = 0;
    t.flipped = false;
    resetTermFlipInstant();
    renderTermCard();
    toast("Terms shuffled");
  }

  /* due → unseen → weakest first (spaced repetition), keyed by t.term.
     Shuffled first so ties don't come out in glossary order every time. */
  function smartTermDeck(pool) {
    return C.buildSmartDeck(C.shuffle(pool), getTermSrs(), getTermStats(), "all", Date.now(), undefined, termKey);
  }

  /* Quiz the currently filtered terms. Questions come from the selected
     categories/search/filter; wrong-answer options are drawn from ALL
     terms, so even a 2-term deck still yields four choices. */
  function startTermQuiz(mode) {
    // quiz exactly the deck on screen — recomputing it could drop cards the
    // user just marked (e.g. under the "Not yet studied" filter)
    var pool = state.terms.deck.slice();
    if (!pool.length) { toast("No terms to quiz — widen the categories, search, or filter"); return; }
    startQuiz({ deck: smartTermDeck(pool), kind: "terms", termMode: mode, returnTo: "terms" });
  }

  function renderTermGlossary() {
    var host = $("termGlossary");
    host.innerHTML = "";
    var matches = computeTermDeck();
    var stats = getTermStats();
    var srs = getTermSrs();
    var now = Date.now();
    TERM_CATEGORIES.forEach(function (c) {
      if (!state.terms.selectedCats.has(c.key)) return;
      var items = matches.filter(function (t) { return t.category === c.key; });
      if (!items.length) return;
      var section = document.createElement("section");
      section.setAttribute("aria-label", c.label);
      var grid = document.createElement("div");
      grid.className = "library-grid";
      items.forEach(function (term) {
        var s = stats[term.term];
        var e = srs[term.term];
        var badges = "";
        if (s && s.seen) {
          var pct = Math.round((s.correct / s.seen) * 100);
          var cls = pct < 50 ? "bad" : pct < 80 ? "mid" : "good";
          badges += '<span class="acc-pill ' + cls + '">' + pct + "%</span>";
        }
        if (e && C.srsIsDue(e, now)) badges += '<span class="pill">due</span>';
        var tile = document.createElement("button");
        tile.className = "throw-tile term-tile";
        tile.setAttribute("aria-label", term.term + ", " + term.english + " — view details");
        tile.innerHTML =
          "<span><span class=\"t-name\">" + esc(term.term) +
          (term.kanji ? '<span class="t-kanji" lang="ja">' + esc(term.kanji) + "</span>" : "") + "</span>" +
          '<span class="t-english" style="display:block;">' + esc(term.english) + "</span></span>" +
          '<span class="t-badges">' + badges + "</span>"; // the section heading already carries the category colour
        tile.addEventListener("click", function () { openTermDetail(term.term); });
        grid.appendChild(tile);
      });
      section.innerHTML =
        '<h2 class="library-group-title"><span class="cat-dot" style="background:' + esc(c.color) +
        ';" aria-hidden="true"></span>' + esc(c.label) +
        ' <span class="sub">' + esc(c.sub) + " · " + items.length + (items.length === 1 ? " term" : " terms") + "</span></h2>";
      section.appendChild(grid);
      host.appendChild(section);
    });
    if (!matches.length) {
      host.innerHTML = '<div class="empty-note card panel">No terms match your filters.</div>';
    }
  }

  function openTermDetail(name) {
    var term = TERM_BY_NAME[name];
    if (!term) return;
    var cat = TERM_CAT_BY_KEY[term.category] || { label: term.category, color: "#888", sub: "" };
    var s = getTermStats()[name];
    var e = getTermSrs()[name];
    var acc = s && s.seen ? Math.round((s.correct / s.seen) * 100) + "%" : "—";
    var seen = s ? s.seen : 0;
    var srsTxt = e
      ? "Box " + e.box + "/5" + (C.srsIsDue(e, Date.now()) ? " · due now" : "")
      : "not scheduled";
    openModal(term.term, (
      '<div class="term-detail">' +
      '<span class="belt-badge term-detail-cat"><span class="dot" style="background:' + esc(cat.color) +
      ';" aria-hidden="true"></span>' + esc(cat.label) + "</span>" +
      '<div class="d-name">' + esc(term.term) + "</div>" +
      (term.kanji ? '<div class="d-kanji" lang="ja">' + esc(term.kanji) + "</div>" : "") +
      '<div class="d-english">' + esc(term.english) + "</div>" +
      (term.note ? '<p class="term-detail-note">' + esc(term.note) + "</p>" : "") +
      (cat.sub ? '<div class="muted small term-detail-sub">' + esc(cat.label) + " · " + esc(cat.sub) + "</div>" : "") +
      '<div class="detail-stats" style="margin-top:14px;">' +
      '<div class="metric"><span>Accuracy</span><b>' + acc + "</b></div>" +
      '<div class="metric"><span>Times Seen</span><b>' + seen + "</b></div>" +
      '<div class="metric"><span>Spaced Repetition</span><b>' + esc(srsTxt) + "</b></div>" +
      "</div>" +
      "</div>"
    ));
  }

  /* ═══════════ Technique detail modal ═══════════ */

  function openThrowDetail(name) {
    var t = TECH_BY_NAME[name];
    if (!t) return;
    var s = getThrowStats()[name];
    var e = getSrs()[name];
    var acc = s && s.seen ? Math.round((s.correct / s.seen) * 100) + "%" : "—";
    var seen = s ? s.seen : 0;
    var srsTxt = e
      ? "Box " + e.box + "/5" + (C.srsIsDue(e, Date.now()) ? " · due now" : "")
      : "not scheduled";
    var gif = !!t.img;
    var media = mediaHtml(t, (gif ? "Animation of " : "Photo of ") + t.name) ||
      '<span class="photo-soon-box"><span lang="ja">' + esc(t.kanji) + "</span>photos coming soon</span>";
    openModal(t.name, (
      '<div class="detail-hero' + (gif ? "" : " stills") + '">' + labelsHtml(t) +
      (gif ? '<div class="media-controls"><button type="button" class="btn small icon-btn" id="detailPauseBtn" aria-pressed="false" aria-label="Pause animation"><span aria-hidden="true">⏸</span></button></div>' : "") +
      media + "</div>" +
      '<div class="detail-names">' +
      '<div class="d-name">' + esc(t.name) + "</div>" +
      '<div class="d-kanji" lang="ja">' + esc(t.kanji) + "</div>" +
      '<div class="d-english">' + esc(t.english) + "</div>" +
      factsHtml(t) +
      (t.note ? '<p class="d-note">' + esc(t.note) + "</p>" : "") +
      (t.ref ? '<div class="d-ref">' + refHtml(t) +
        '<a href="' + esc(t.ref.url) + '" target="_blank" rel="noopener">Source: Wikimedia Commons ↗</a></div>' : "") +
      '<a class="d-lookup" href="' + esc(lookupUrl(t)) + '" target="_blank" rel="noopener">🔎 More pictures of ' + esc(t.name) + " ↗</a>" +
      "</div>" +
      '<div class="detail-stats">' +
      '<div class="metric"><span>Accuracy</span><b>' + acc + "</b></div>" +
      '<div class="metric"><span>Times Seen</span><b>' + seen + "</b></div>" +
      '<div class="metric"><span>Spaced Repetition</span><b>' + esc(srsTxt) + "</b></div>" +
      "</div>"
    ));
    document.querySelectorAll(".detail-hero img").forEach(attachImgRetry);
    tagPhotoShapes($("modalBody"));
    if (!gif) return; // still photos: nothing to pause
    var heroImg = document.querySelector(".detail-hero img.throw-gif");
    var heroPaused = reducedMotion.matches;
    var applyHero = function () {
      if (heroPaused) freezeGifWhenReady(heroImg); else unfreezeGifElement(heroImg);
      var b = $("detailPauseBtn");
      b.setAttribute("aria-pressed", String(heroPaused));
      b.setAttribute("aria-label", heroPaused ? "Play animation" : "Pause animation");
      b.querySelector("span").textContent = heroPaused ? "▶" : "⏸";
    };
    applyHero();
    $("detailPauseBtn").addEventListener("click", function () {
      heroPaused = !heroPaused;
      applyHero();
    });
  }

  /* ═══════════ History modal ═══════════ */

  function openHistoryList() {
    var hist = getHistory();
    var html;
    if (!hist.length) {
      html = '<div class="empty-note">No tests yet.</div>';
    } else {
      html = '<div id="histRows"></div>';
    }
    html +=
      '<div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;margin-top:14px;border-top:1px solid var(--border);padding-top:12px;">' +
      '<button class="btn ghost small" id="exportBtn">⬇ Export data</button>' +
      '<button class="btn ghost small" id="importBtn">⬆ Import data</button>' +
      '<input type="file" id="importFile" accept="application/json,.json" class="visually-hidden" aria-hidden="true" tabindex="-1" />' +
      '<button class="btn danger small" id="eraseAllBtn">🗑 Erase all data</button>' +
      "</div>";
    openModal("Test History (" + hist.length + ")", html);
    var rowsHost = $("histRows");
    if (rowsHost) hist.forEach(function (h) { rowsHost.appendChild(historyRow(h, true)); });
    $("exportBtn").addEventListener("click", exportData);
    $("importBtn").addEventListener("click", function () { $("importFile").click(); });
    $("importFile").addEventListener("change", importData);
    $("eraseAllBtn").addEventListener("click", function () {
      showConfirm({
        title: "Erase all data?",
        message: "All stats, history, spaced-repetition progress, and mini-game progress will be permanently deleted.",
        okLabel: "Erase everything",
        danger: true
      }).then(function (yes) {
        if (!yes) return;
        Object.keys(KEY).forEach(function (k) { storage.del(KEY[k]); });
        // the Ippon Toss mini-game keeps its own store — a full erase must take it too
        try { localStorage.removeItem("judoGame.ipponToss.v1"); } catch (e) { /* fine */ }
        state.cats = new Set(CAT_KEYS);
        state.kyus = new Set(KYU_KEYS);
        state.mode = "image-to-name";
        state.length = "10";
        state.autoNext = false;
        $("lengthSelect").value = "10";
        renderFilterChips();
        renderModeCards();
        closeModal();
        showView("home");
        toast("All data erased");
      });
    });
  }

  function openHistoryDetail(id) {
    var hist = getHistory();
    var h = null;
    for (var i = 0; i < hist.length; i++) if (hist[i].id === id) { h = hist[i]; break; }
    if (!h) { openHistoryList(); return; }

    var acc = h.total ? Math.round((h.score / h.total) * 100) : 0;
    var html =
      '<div class="history-detail-meta">' +
      '<div class="metric"><span>Score</span><b>' + h.score + "/" + h.total + " (" + acc + "%)</b></div>" +
      '<div class="metric"><span>Mode</span><b>' + esc(modeLabel(h.mode)) + "</b></div>" +
      '<div class="metric"><span>Time</span><b>' + C.fmtDuration(h.durationMs) + "</b></div>" +
      '<div class="metric"><span>Best Streak</span><b>' + (h.bestStreak || 0) + "</b></div>" +
      "</div><div id=\"qaList\"></div>" +
      '<div style="display:flex;gap:8px;justify-content:space-between;margin-top:12px;">' +
      '<button class="btn ghost" id="backToListBtn">← All tests</button>' +
      '<button class="btn danger" id="deleteEntryBtn">Delete</button>' +
      "</div>";
    openModal("Test · " + new Date(h.completedAt).toLocaleString(), html);

    var qaList = $("qaList");
    h.results.forEach(function (r) {
      var row = document.createElement("div");
      row.className = "qa-row";
      row.innerHTML =
        '<span class="ind ' + (r.correct ? "ok" : "no") + '" aria-hidden="true">' + (r.correct ? "✓" : "✗") + "</span>" +
        "<span><span class=\"qa-name\">" + esc(r.name) +
        ' <span class="muted small">· ' + esc(r.english || "") + "</span></span>" +
        '<span class="qa-sub" style="display:block;">' +
        (r.correct ? "correct" : "you said “" + esc(r.chosen || "") + "”") +
        (r.hints ? " · 💡×" + r.hints : "") + "</span></span>" +
        '<span class="qa-pill">' + esc(modeLabel(r.mode || "")) + "</span>";
      qaList.appendChild(row);
    });

    $("backToListBtn").addEventListener("click", openHistoryList);
    $("deleteEntryBtn").addEventListener("click", function () {
      showConfirm({
        title: "Delete this test?",
        message: "This removes the entry from history. Per-technique stats are kept.",
        okLabel: "Delete",
        danger: true
      }).then(function (yes) {
        if (!yes) return;
        var next = getHistory().filter(function (x) { return x.id !== id; });
        storage.set(KEY.history, next);
        if (state.view === "home") refreshHome();
        openHistoryList();
      });
    });
  }

  /* ═══════════ Export / import ═══════════ */

  /* Chokes, arm locks and breakfalls used to be glossary terms: carry any
     progress on them over to the picture cards that replaced them. */
  function migrateMovedTerms() {
    var stats = C.migrateMovedTerms(getTermStats(), getThrowStats(), DATA.MOVED_TERMS);
    if (stats.changed) {
      storage.set(KEY.termStats, stats.terms);
      storage.set(KEY.throws, stats.techniques);
    }
    var srs = C.migrateMovedTerms(getTermSrs(), getSrs(), DATA.MOVED_TERMS);
    if (srs.changed) {
      storage.set(KEY.termSrs, srs.terms);
      storage.set(KEY.srs, srs.techniques);
    }
  }

  function exportData() {
    var payload = {
      app: "judo-throw-flashcards",
      version: 3,
      exportedAt: new Date().toISOString(),
      history: getHistory(),
      throws: getThrowStats(),
      srs: getSrs(),
      termStats: getTermStats(),
      termSrs: getTermSrs(),
      activity: getActivity(),
      prefs: storage.get(KEY.prefs, {})
    };
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "judo-flashcards-backup.json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
    toast("Backup downloaded");
  }

  function importData(e) {
    var file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      var data;
      try { data = JSON.parse(reader.result); } catch (err) { toast("Not a valid backup file"); return; }
      if (!data || data.app !== "judo-throw-flashcards") { toast("Not a judo-flashcards backup"); return; }
      var hist = C.sanitizeHistory(data.history);
      var ts = C.sanitizeThrowStats(data.throws);
      var srs = C.sanitizeSrs(data.srs);
      storage.set(KEY.history, hist);
      storage.set(KEY.throws, ts);
      storage.set(KEY.srs, srs);
      // term stats/srs reuse the throw sanitizers (same schema). Older (v2)
      // backups predate terms — importing one must not wipe term progress
      if (data.termStats !== undefined) storage.set(KEY.termStats, C.sanitizeThrowStats(data.termStats));
      if (data.termSrs !== undefined) storage.set(KEY.termSrs, C.sanitizeSrs(data.termSrs));
      storage.set(KEY.activity, C.sanitizeActivity(data.activity));
      // an older backup may still hold chokes/locks/breakfalls as term progress
      migrateMovedTerms();
      // exports include prefs — restore them too, then reflect them in the UI
      if (data.prefs) {
        var sp = C.sanitizePrefs(data.prefs, Object.keys(MODES), CAT_KEYS, KYU_KEYS);
        sp.autoNext = !!data.prefs.autoNext; // sanitizePrefs doesn't carry this one
        storage.set(KEY.prefs, sp);
        state.mode = sp.mode;
        state.cats = new Set(sp.cats);
        state.kyus = new Set(sp.kyus);
        state.length = sp.length;
        state.autoNext = sp.autoNext;
        state.study.front = sp.studyFront;
        state.libraryGroup = sp.libraryGroup;
        currentThemePref = sp.theme;
        $("lengthSelect").value = sp.length;
        $("studyFront").value = sp.studyFront;
        $("libraryGroup").value = sp.libraryGroup;
        applyTheme();
        renderFilterChips();
        renderModeCards();
      }
      closeModal();
      showView("home");
      toast("Imported " + hist.length + " tests");
    };
    reader.onerror = function () { toast("Could not read the file"); };
    reader.readAsText(file);
  }

  /* ═══════════ Help modal ═══════════ */

  function openHelp() {
    var rows = [
      ["Anywhere", ""],
      ["?", "Show this help"],
      ["T", "Toggle dark / light theme"],
      ["Esc", "Close dialog"],
      ["Quiz", ""],
      ["1–4", "Pick an answer"],
      ["H", "Get a hint (twice for 50/50)"],
      ["Enter / Space", "Next question"],
      ["Study", ""],
      ["← →", "Previous / next card"],
      ["Space or F", "Flip the card"],
      ["K", "Mark “I know this”"],
      ["R", "Mark “needs review”"],
      ["S", "Shuffle the deck"],
      ["Terms", ""],
      ["← →", "Previous / next term"],
      ["Space or F", "Flip the term card"],
      ["K", "Mark “I know this”"],
      ["R", "Mark “needs review”"],
      ["S", "Shuffle the terms"]
    ];
    var html = '<div class="shortcut-grid">';
    rows.forEach(function (r) {
      if (!r[1]) {
        html += '<div class="setup-title" style="grid-column:1/-1;margin-top:8px;">' + esc(r[0]) + "</div>";
      } else {
        html += '<div class="shortcut-row"><span>' + esc(r[1]) + '</span><span class="keys">' +
          r[0].split(" / ").map(function (k) { return "<kbd>" + esc(k) + "</kbd>"; }).join(" ") +
          "</span></div>";
      }
    });
    html += "</div>";
    openModal("Keyboard Shortcuts", html);
  }

  /* ═══════════ Keyboard ═══════════ */

  function onKeyDown(e) {
    // confirm dialog takes priority
    if (!$("confirmModal").hidden) {
      if (e.key === "Escape") { e.preventDefault(); settleConfirm(false); }
      trapTab(e, $("confirmModal").querySelector(".modal-panel"));
      return;
    }
    if (!$("modal").hidden) {
      if (e.key === "Escape") { e.preventDefault(); closeModal(); }
      trapTab(e, $("modal").querySelector(".modal-panel"));
      return;
    }

    // never swallow browser/OS accelerators (Cmd+R, Ctrl+F, Alt+Left, …)
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    var tag = (e.target.tagName || "").toLowerCase();
    if (tag === "input" || tag === "select" || tag === "textarea") return;

    // during a Type-It question, printable keys belong to the answer — route
    // them to the input instead of firing single-letter shortcuts (T/H/?)
    var tq = state.quiz;
    if (state.view === "quiz" && tq && tq.currentQMode === "type-answer" && e.key.length === 1 && e.key !== " ") {
      if (!tq.answered) {
        var ti = $("typeInput");
        if (!ti.disabled && document.activeElement !== ti) ti.focus();
        return; // the keystroke lands in the freshly-focused input
      }
      return; // answered: swallow stray typing during the auto-advance window
    }

    if (e.key === "?") { e.preventDefault(); openHelp(); return; }
    if (e.key === "t" || e.key === "T") { toggleTheme(); return; }

    if (state.view === "quiz") {
      if (["1", "2", "3", "4"].indexOf(e.key) !== -1) {
        var i = parseInt(e.key, 10) - 1;
        var btns = $("options").querySelectorAll(".option");
        if (btns[i] && !btns[i].disabled) btns[i].click();
        return;
      }
      if (e.key === "h" || e.key === "H") { useHint(); return; }
      if (e.key === "Enter" || e.key === " ") {
        var nb = $("nextBtn");
        // don't steal Enter/Space from another focused control (End now, Home…)
        var ae = document.activeElement;
        if (ae && ae !== document.body && ae !== nb && (ae.tagName === "BUTTON" || ae.tagName === "A" || ae.tagName === "INPUT")) return;
        if (!nb.disabled) { e.preventDefault(); nb.click(); }
      }
      return;
    }

    if (state.view === "study") {
      switch (e.key) {
        case "ArrowRight": e.preventDefault(); studyNav(1); break;
        case "ArrowLeft": e.preventDefault(); studyNav(-1); break;
        case " ": {
          // Space belongs to whichever button has focus (Next, Shuffle, …)
          var el = document.activeElement;
          if (el && el !== document.body && el.tagName === "BUTTON" && el.id !== "flashcard") return;
          e.preventDefault();
          if (!e.repeat) flipCard();
          break;
        }
        // F always flips, wherever focus is
        case "f": case "F": e.preventDefault(); if (!e.repeat) flipCard(); break;
        // one-shot actions ignore key auto-repeat — a held K must not mark a run of cards
        case "k": case "K": if (!e.repeat) markCard("known"); break;
        case "r": case "R": if (!e.repeat) markCard("review"); break;
        case "s": case "S": if (!e.repeat) shuffleStudy(); break;
      }
    }

    // card shortcuts only while the flashcards are showing — in the Glossary
    // layout the card is hidden, and K/R must never mark a card nobody can see
    if (state.view === "terms" && state.terms.layout === "cards") {
      switch (e.key) {
        case "ArrowRight": e.preventDefault(); termNav(1); break;
        case "ArrowLeft": e.preventDefault(); termNav(-1); break;
        case " ": {
          var te = document.activeElement;
          if (te && te !== document.body && te.tagName === "BUTTON" && te.id !== "termCard") return;
          e.preventDefault();
          if (!e.repeat) termFlip();
          break;
        }
        case "f": case "F": e.preventDefault(); if (!e.repeat) termFlip(); break;
        case "k": case "K": if (!e.repeat) markTermCard("known"); break;
        case "r": case "R": if (!e.repeat) markTermCard("review"); break;
        case "s": case "S": if (!e.repeat) shuffleTerms(); break;
      }
    }
  }

  function shuffleStudy() {
    cancelPendingMark();
    var s = state.study;
    s.shuffled = true;
    // record a stable order over ALL cards so later filter changes keep it
    s.order = {};
    C.shuffle(TECHS).forEach(function (t, i) { s.order[t.name] = i; });
    s.deck = s.deck.slice().sort(function (a, b) { return s.order[a.name] - s.order[b.name]; });
    s.index = 0;
    s.flipped = false;
    resetFlipInstant();
    renderStudyCard();
    toast("Deck shuffled");
  }

  /* ═══════════ Swipe (study) ═══════════ */

  function wireSwipe(stageId, nav) {
    var stage = $(stageId);
    if (!stage) return;
    var startX = 0, startY = 0, tracking = false;
    stage.addEventListener("touchstart", function (e) {
      if (e.touches.length !== 1) return;
      tracking = true;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
    }, { passive: true });
    stage.addEventListener("touchend", function (e) {
      if (!tracking) return;
      tracking = false;
      var dx = e.changedTouches[0].clientX - startX;
      var dy = e.changedTouches[0].clientY - startY;
      if (Math.abs(dx) > 50 && Math.abs(dy) < 70) nav(dx < 0 ? 1 : -1);
    }, { passive: true });
  }

  /* ═══════════ Wiring ═══════════ */

  function wire() {
    $("brandBtn").addEventListener("click", function () { requestView("home"); });
    $("tabHome").addEventListener("click", function () { requestView("home"); });
    $("tabStudy").addEventListener("click", function () { requestView("study"); });
    $("tabLibrary").addEventListener("click", function () { requestView("library"); });
    $("tabTerms").addEventListener("click", function () { requestView("terms"); });

    $("themeBtn").addEventListener("click", toggleTheme);
    $("helpBtn").addEventListener("click", openHelp);
    $("historyBtn").addEventListener("click", openHistoryList);
    $("viewAllHistoryBtn").addEventListener("click", openHistoryList);

    $("startBtn").addEventListener("click", function () { startQuiz(); });
    $("dueCard").addEventListener("click", drillDue);
    $("selectAllBtn").addEventListener("click", function () {
      state.cats = new Set(CAT_KEYS);
      state.kyus = new Set(KYU_KEYS);
      renderFilterChips(); savePrefs(); updateStartButton();
    });
    $("clearBtn").addEventListener("click", function () {
      state.cats = new Set();
      state.kyus = new Set();
      renderFilterChips(); savePrefs(); updateStartButton();
    });
    $("lengthSelect").addEventListener("change", function (e) {
      state.length = e.target.value;
      savePrefs();
      updateStartButton();
    });

    $("homeBtn").addEventListener("click", function () { requestView(quizReturnView); });
    $("nextBtn").addEventListener("click", nextQuestion);
    $("quitBtn").addEventListener("click", endNow);
    $("hintBtn").addEventListener("click", useHint);
    $("typeSubmitBtn").addEventListener("click", function () { handleTypedAnswer(false); });
    $("typeGiveUpBtn").addEventListener("click", function () { handleTypedAnswer(true); });
    $("typeInput").addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); handleTypedAnswer(false); }
    });
    $("typeInput").addEventListener("input", function () {
      this.classList.remove("shake"); // typing clears the empty-submit warning
    });
    $("autoNextChk").addEventListener("change", function (e) {
      state.autoNext = e.target.checked;
      if (!state.autoNext) clearTimeout(autoNextHandle); // unticking cancels a pending advance
      savePrefs();
    });

    $("restartBtn").addEventListener("click", function () {
      // "again" replays what the user just did: a due drill re-drills what is
      // still due, a terms quiz replays the SAME terms (never the Terms tab's
      // current filters, which may have changed or be empty), a Library
      // section replays that section, and a Home quiz draws a fresh one from
      // the Home setup as it always has
      if (lastQuiz.kind === "due") { drillDue(); return; }
      if (lastQuiz.replay) {
        var same = lastQuiz.names.map(function (n) { return TECH_BY_NAME[n]; }).filter(Boolean);
        if (same.length) { startQuiz({ deck: C.shuffle(same), returnTo: quizReturnView, replay: true }); return; }
      }
      if (lastQuiz.kind === "terms") {
        var pool = lastQuiz.names.map(function (n) { return TERM_BY_NAME[n]; }).filter(Boolean);
        startQuiz({
          deck: smartTermDeck(pool.length ? pool : TERMS),
          kind: "terms",
          termMode: lastQuiz.termMode || "name-to-english",
          returnTo: quizReturnView
        });
        return;
      }
      startQuiz();
    });
    $("retryWrongBtn").addEventListener("click", retryWrongOnly);
    $("backBtn").addEventListener("click", function () { showView(quizReturnView); });

    // study
    $("flashcard").addEventListener("click", flipCard);
    $("flipBtn").addEventListener("click", flipCard);
    $("prevCardBtn").addEventListener("click", function () { studyNav(-1); });
    $("nextCardBtn").addEventListener("click", function () { studyNav(1); });
    $("shuffleBtn").addEventListener("click", shuffleStudy);
    $("knowBtn").addEventListener("click", function () { markCard("known"); });
    $("reviewBtn").addEventListener("click", function () { markCard("review"); });
    $("studyPauseBtn").addEventListener("click", function () {
      state.study.paused = !state.study.paused;
      applyStudyGifState();
    });
    $("studySearch").addEventListener("input", function (e) {
      state.study.query = e.target.value;
      refreshStudy();
    });
    $("studyFilter").addEventListener("change", function (e) {
      state.study.filter = e.target.value;
      refreshStudy();
    });
    $("studyFront").addEventListener("change", function (e) {
      state.study.front = e.target.value;
      savePrefs();
      refreshStudy(true);
    });
    wireSwipe("studyStage", studyNav);

    // terms
    $("termCard").addEventListener("click", termFlip);
    $("termFlipBtn").addEventListener("click", termFlip);
    $("termPrevBtn").addEventListener("click", function () { termNav(-1); });
    $("termNextBtn").addEventListener("click", function () { termNav(1); });
    $("termShuffleBtn").addEventListener("click", shuffleTerms);
    $("termKnowBtn").addEventListener("click", function () { markTermCard("known"); });
    $("termReviewBtn").addEventListener("click", function () { markTermCard("review"); });
    $("termQuizBtn").addEventListener("click", function () { startTermQuiz($("termQuizMode").value); });
    $("termSearch").addEventListener("input", function (e) {
      state.terms.query = e.target.value;
      refreshTerms();
    });
    $("termFilter").addEventListener("change", function (e) {
      state.terms.filter = e.target.value;
      refreshTerms();
    });
    $("termLayout").addEventListener("change", function (e) {
      state.terms.layout = e.target.value;
      refreshTerms(true); // re-render both layouts so badges/filters are never stale
    });
    wireSwipe("termStage", termNav);

    // library
    $("librarySearch").addEventListener("input", function (e) {
      state.libraryQuery = e.target.value;
      renderLibrary();
    });
    $("libraryGroup").addEventListener("change", function (e) {
      state.libraryGroup = e.target.value;
      savePrefs();
      renderLibrary();
    });

    // modals
    $("modal").addEventListener("click", function (e) {
      if (e.target.closest("[data-close]")) closeModal();
    });
    $("confirmCancelBtn").addEventListener("click", function () { settleConfirm(false); });
    $("confirmOkBtn").addEventListener("click", function () { settleConfirm(true); });
    $("confirmBackdrop").addEventListener("click", function () { settleConfirm(false); });

    document.addEventListener("keydown", onKeyDown);

    reducedMotion.addEventListener && reducedMotion.addEventListener("change", function () {
      if (state.view === "quiz" && reducedMotion.matches) pauseGif();
    });
  }

  /* ═══════════ Service worker (offline) ═══════════ */

  function registerSW() {
    if (!("serviceWorker" in navigator)) return;
    var ok = location.protocol === "https:" ||
      location.hostname === "localhost" || location.hostname === "127.0.0.1";
    if (!ok) return; // e.g. file:// — the app still works, just without SW caching

    // When an updated worker takes over (skipWaiting + claim), the running
    // page may reference assets from a deleted cache. Reload once so the
    // whole app comes from the new version. hadController=false means this
    // is the very first install — no reload needed. Never reload out from
    // under an in-progress quiz — defer until the user leaves it.
    var hadController = !!navigator.serviceWorker.controller;
    var refreshed = false;
    var doReload = function () {
      if (refreshed) return;
      refreshed = true;
      location.reload();
    };
    navigator.serviceWorker.addEventListener("controllerchange", function () {
      if (!hadController || refreshed) return;
      if (state.quiz && state.quiz.results.length > 0) { pendingSWReload = true; return; }
      doReload();
    });
    swDeferredReload = doReload;
    navigator.serviceWorker.register("sw.js", { updateViaCache: "none" })
      .catch(function () { /* offline-first is best-effort */ });
  }

  /* ═══════════ Init ═══════════ */

  function init() {
    applyTheme();
    migrateMovedTerms();
    $("lengthSelect").value = state.length;
    $("libraryGroup").value = state.libraryGroup;
    renderFilterChips();
    renderModeCards();
    renderTermCatChips();
    wire();
    showView("home");
    registerSW();
  }

  init();
})();
