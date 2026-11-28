(function () {
  'use strict';

  var LS = 'ironlog:';
  var DUMBBELLS = [0, 1, 2, 2.5, 3, 4, 5, 7.5, 10, 12.5, 15, 17.5, 20, 22.5, 25];
  var PLATES = [2.5, 5, 7.5, 10, 15, 20, 25];
  var LOAD_LABELS = { kg: 'Weight (kg)', dumbbell: 'DB (kg each)', plates: 'kg / side', stack: 'Stack #' };
  var MUSCLE_GROUPS = {
    Chest: ['chest', 'pecs'], Back: ['back', 'lats', 'traps'], Shoulders: ['shoulders', 'delts', 'deltoids'],
    Biceps: ['biceps'], Triceps: ['triceps'], Legs: ['legs', 'quads', 'hamstrings', 'glutes', 'calves', 'adductors', 'abductors'],
    Quads: ['quads'], Hamstrings: ['hamstrings'], Glutes: ['glutes', 'abductors'], Calves: ['calves'],
    Core: ['core', 'abs', 'obliques', 'abdominals'], Forearms: ['forearms']
  };
  var $ = function (sel) { return document.querySelector(sel); };

  var PLATE_STACK_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12h1.2M20.8 12H22" stroke="currentColor" stroke-width="1.6"/><rect x="6" y="9.5" width="3" height="5" rx="0.6" fill="currentColor"/><rect x="15" y="9.5" width="3" height="5" rx="0.6" fill="currentColor"/><path d="M9 12h6" stroke="currentColor" stroke-width="1.6"/></svg>';
  var EMPTY_PLATE_SVG = '<svg class="plate-mark" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="14" class="pm-body"></circle><circle cx="16" cy="16" r="14" class="pm-rim" fill="none"></circle><circle cx="16" cy="16" r="5.5" class="pm-brass" fill="none"></circle><circle cx="16" cy="16" r="3" class="pm-hole"></circle></svg>';
  var CHECK_SVG = '<svg viewBox="0 0 24 24"><path d="M5 13l4 4L19 7" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  var state = {
    exercises: [],
    templates: [],
    sessions: [],
    activeSessionId: null,
    settings: { unit: 'kg', weightStep: 2.5 },
    ui: { currentView: 'log', historyTab: 'sessions', exercisesTab: 'exercises' }
  };

  var elapsedTickHandle = null;
  var restState = null;
  var audioCtx = null;
  var draftTemplate = null;
  var isNewTemplate = false;
  var exerciseFormDraft = null;
  var exerciseFormEditingId = null;
  var exerciseFormOnSavedExtra = null;
  var pickerOnPick = null;
  var pickerOnBack = null;
  var pickerQuery = '';
  var pickerMuscle = '';
  var libraryQuery = '';
  var libraryMuscle = '';

  // ---------- utils ----------

  function uid(prefix) { return prefix + '_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36); }
  function safeParse(str, fallback) { if (str == null) return fallback; try { return JSON.parse(str); } catch (e) { return fallback; } }
  function escapeHtml(str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function clamp0(n) { return n < 0 ? 0 : n; }
  function formatMMSS(total) {
    total = Math.max(0, Math.round(total));
    var m = Math.floor(total / 60), s = total % 60;
    return m + ':' + String(s).padStart(2, '0');
  }
  function formatElapsed(ms) {
    var total = Math.max(0, Math.floor(ms / 1000));
    var h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = total % 60;
    if (h > 0) return h + ':' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
    return m + ':' + String(s).padStart(2, '0');
  }
  function formatDate(ms) {
    return new Date(ms).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  }
  function formatVolume(v) { return Math.round(v).toLocaleString(); }
  function weightUnitLabel() { return 'kg'; }
  function unitLabel() { return weightUnitLabel(); }
  function dateStamp() { return new Date().toISOString().slice(0, 10); }
  function shiftWeightToKg(weight) { return Math.round(weight * 0.45359237 * 100) / 100; }

  function emptyStateHtml(title, sub) {
    return '<div class="empty-state">' + EMPTY_PLATE_SVG + '<p style="font-weight:600;color:var(--text-dim)">' + escapeHtml(title) + '</p><p>' + escapeHtml(sub) + '</p></div>';
  }

  function getExercise(id) { return state.exercises.find(function (e) { return e.id === id; }); }
  function getTemplate(id) { return state.templates.find(function (t) { return t.id === id; }); }
  function getActiveSession() { return state.sessions.find(function (s) { return s.id === state.activeSessionId && !s.finishedAt; }) || null; }

  function loadMode(entry) {
    return Object.hasOwn(LOAD_LABELS, entry.loadMode) ? entry.loadMode : 'kg';
  }

  function defaultLoadMode(exercise) {
    if (!exercise) return 'kg';
    if (Object.hasOwn(LOAD_LABELS, exercise.loadMode)) return exercise.loadMode;
    if (exercise.equipment === 'dumbbell') return 'dumbbell';
    // Keep existing kilogram logs as the default until the user chooses another mode.
    if (getSetHistory(exercise.id, 'kg').last.length) return 'kg';
    if (exercise.equipment === 'plates') return 'plates';
    return /lat pulldown/i.test(exercise.name) ? 'stack' : 'kg';
  }

  function historyUnit(mode) { return mode === 'dumbbell' ? 'kg' : mode; }
  function formatLoad(weight, mode) {
    if (mode === 'stack') return '#' + weight;
    return weight + (mode === 'plates' ? ' kg/side' : ' kg');
  }

  function getSetHistory(exerciseId, mode) {
    var sessions = state.sessions.filter(function (s) { return s.finishedAt; }).sort(function (a, b) { return b.startedAt - a.startedAt; });
    var last = null;
    var best = [];
    sessions.forEach(function (session) {
      var entry = session.entries.find(function (e) { return e.exerciseId === exerciseId && historyUnit(loadMode(e)) === historyUnit(mode) && e.sets.some(function (set) { return set.done && set.reps > 0; }); });
      if (!entry) return;
      if (!last) last = entry.sets.map(function (set) { return set.done && set.reps > 0 ? set : null; });
      entry.sets.forEach(function (set, index) {
        if (!set.done || set.reps < 1) return;
        var record = best[index];
        if (!record || set.weight > record.weight || (set.weight === record.weight && set.reps > record.reps)) {
          best[index] = set;
        }
      });
    });
    return { last: last || [], best: best };
  }

  function makeSet(previous) {
    return { weight: previous ? previous.weight : 0, reps: previous ? previous.reps : 0, done: false };
  }

  function estimateTemplateMinutes(t) {
    return Math.max(5, Math.round(t.exercises.reduce(function (sum, e) { return sum + e.targetSets * ((e.restSec == null ? 90 : e.restSec) + 35); }, 0) / 60));
  }

  // ---------- persistence ----------

  function persistExercises() { localStorage.setItem(LS + 'exercises', JSON.stringify(state.exercises)); }
  function persistTemplates() { localStorage.setItem(LS + 'templates', JSON.stringify(state.templates)); }
  function persistSessions() { localStorage.setItem(LS + 'sessions', JSON.stringify(state.sessions)); }
  function persistUiState() { localStorage.setItem(LS + 'activeSessionId', JSON.stringify(state.activeSessionId)); }
  function persistSettings() { localStorage.setItem(LS + 'settings', JSON.stringify(state.settings)); }

  function loadState() {
    var savedSettings = safeParse(localStorage.getItem(LS + 'settings'), null);
    var savedExercises = safeParse(localStorage.getItem(LS + 'exercises'), null);
    var savedTemplates = safeParse(localStorage.getItem(LS + 'templates'), null);
    state.sessions = safeParse(localStorage.getItem(LS + 'sessions'), []) || [];
    state.activeSessionId = safeParse(localStorage.getItem(LS + 'activeSessionId'), null);
    state.settings = savedSettings || { unit: 'kg', weightStep: 2.5 };
    state.settings.unit = 'kg';
    state.settings.weightStep = 2.5;
    persistSettings();

    if (savedExercises === null && savedTemplates === null) {
      var seed = buildSeedData();
      state.exercises = seed.exercises;
      state.templates = seed.templates;
      persistExercises();
      persistTemplates();
    } else {
      state.exercises = savedExercises || [];
      state.templates = savedTemplates || [];
    }
    if (!state.settings.catalogVersion) installCatalog();
  }

  function installCatalog() {
    var byName = new Map(state.exercises.map(function (exercise) { return [exercise.name.trim().toLowerCase(), exercise]; }));
    EXERCISE_CATALOG.forEach(function (row, index) {
      var key = row[0].toLowerCase();
      var exercise = byName.get(key) || getExercise('catalog-ex-' + (index + 1));
      if (!exercise) {
        exercise = { id: 'catalog-ex-' + (index + 1), name: row[0], muscles: [row[1]] };
        state.exercises.push(exercise);
      }
      byName.set(key, exercise);
      exercise.group = row[1];
      exercise.equipment = row[2];
      exercise.searchTerms = row[3] || '';
    });
    ROUTINE_CATALOG.forEach(function (routine, index) {
      var id = 'catalog-workout-' + (index + 1);
      if (state.templates.some(function (t) { return t.id === id || t.name.trim().toLowerCase() === routine[0].toLowerCase(); })) return;
      var entries = routine[1].map(function (row) {
        var ex = byName.get(row[0].toLowerCase());
        return { exerciseId: ex.id, name: ex.name, muscles: ex.muscles.slice(), targetSets: row[1], repMin: row[2], repMax: row[3], restSec: row[4] };
      });
      state.templates.push({ id: id, name: routine[0], exercises: entries });
    });
    persistExercises();
    persistTemplates();
    state.settings.catalogVersion = 1;
    persistSettings();
  }

  function buildSeedData() {
    var exercises = [];
    function ex(name, muscles) { var e = { id: uid('ex'), name: name, muscles: muscles }; exercises.push(e); return e; }

    var pendlayRow = ex('Pendlay Row', ['Lats', 'Rear Delts', 'Upper Back', 'Biceps']);
    var smithSquat = ex('Smith Machine Back Squat', ['Adductors', 'Glutes', 'Quads', 'Lower Back']);
    var latRaise = ex('Single Arm Cable Lateral Raise', ['Side Delts', 'Front Delts', 'Upper Traps']);
    var sideBend = ex('Dumbbell Side Bend', ['Obliques']);
    var cgbp = ex('Close Grip Bench Press', ['Chest', 'Triceps', 'Front Delts']);
    var pulldownUnder = ex('Underhand Close Grip Cable Lat Pulldown', ['Biceps', 'Lats', 'Forearms', 'Rear Delts']);
    var dbRow = ex('Single Arm Elbow-In Dumbbell Row', ['Lats', 'Rear Delts', 'Upper Back', 'Biceps']);
    var legExt = ex('Leg Extension', ['Quads']);
    var machineRow = ex('Neutral Grip Pin-Loaded Machine Row', ['Lats', 'Rear Delts', 'Upper Back', 'Biceps']);
    var pulldownWide = ex('Wide Grip Cable Lat Pulldown', ['Biceps', 'Lats', 'Forearms', 'Upper Back']);
    var yRaise = ex('Chest-Supported Dumbbell Y-Raise', ['Rear Delts', 'Side Delts']);
    var sumoDL = ex('Sumo Deadlift', ['Adductors', 'Glutes', 'Forearms', 'Hamstrings']);
    var pushPress = ex('Barbell Push Press', ['Front Delts', 'Serratus', 'Side Delts']);
    var hamCurl = ex('Seated Hamstring Curl', ['Hamstrings', 'Calves']);
    var frontRaise = ex('Cable Front Raise', ['Front Delts']);
    var machinePress = ex('Machine Chest Press', ['Front Delts', 'Chest', 'Triceps']);
    var vbarPushdown = ex('Cable V-Bar Triceps Pushdown', ['Triceps']);
    var ropeExt = ex('Cable Rope Overhead Triceps Extension', ['Triceps']);
    var legPress = ex('45° Leg Press', ['Quads', 'Glutes']);
    var shoulderPress = ex('Neutral Grip Pin-Loaded Machine Shoulder Press', ['Front Delts', 'Serratus', 'Side Delts']);
    var ezCurl = ex('EZ Bar Biceps Curl', ['Biceps']);
    var hammerCurl = ex('Incline Hammer Curl', ['Biceps']);
    var preacherCurl = ex('Single Arm Dumbbell Preacher Curl', ['Biceps']);

    function tpl(sets, repMin, repMax, restSec) {
      return function (e) {
        return { exerciseId: e.id, name: e.name, muscles: e.muscles.slice(), targetSets: sets, repMin: repMin, repMax: repMax, restSec: restSec };
      };
    }

    var templates = [
      { id: uid('tpl'), name: 'Workout A', exercises: [
        tpl(4, 11, 13, 120)(pendlayRow),
        tpl(4, 4, 6, 180)(smithSquat),
        tpl(4, 9, 11, 120)(latRaise),
        tpl(3, 12, 15, 120)(sideBend)
      ] },
      { id: uid('tpl'), name: 'Workout B', exercises: [
        tpl(4, 4, 6, 180)(cgbp),
        tpl(4, 11, 13, 120)(pulldownUnder),
        tpl(4, 9, 11, 120)(dbRow),
        tpl(3, 12, 15, 120)(legExt)
      ] },
      { id: uid('tpl'), name: 'Workout C', exercises: [
        tpl(3, 7, 9, 120)(machineRow),
        tpl(3, 9, 11, 120)(pulldownWide),
        tpl(3, 9, 11, 120)(dbRow),
        tpl(3, 9, 11, 120)(yRaise)
      ] },
      { id: uid('tpl'), name: 'Workout D', exercises: [
        tpl(3, 12, 14, 120)(sumoDL),
        tpl(4, 4, 6, 180)(pushPress),
        tpl(4, 9, 11, 120)(hamCurl),
        tpl(3, 9, 11, 120)(frontRaise)
      ] },
      { id: uid('tpl'), name: 'Workout E', exercises: [
        tpl(4, 17, 19, 180)(machinePress),
        tpl(4, 9, 11, 120)(vbarPushdown),
        tpl(4, 9, 11, 120)(ropeExt),
        tpl(3, 12, 15, 120)(legPress)
      ] },
      { id: uid('tpl'), name: 'Workout F', exercises: [
        tpl(4, 10, 12, 180)(shoulderPress),
        tpl(4, 9, 11, 120)(ezCurl),
        tpl(4, 9, 11, 120)(hammerCurl),
        tpl(3, 9, 11, 120)(preacherCurl)
      ] }
    ];

    return { exercises: exercises, templates: templates };
  }

  // ---------- view routing ----------

  function showView(name) {
    state.ui.currentView = name;
    document.querySelectorAll('.view').forEach(function (v) { v.classList.toggle('active', v.dataset.view === name); });
    document.querySelectorAll('.tab-btn').forEach(function (button) {
      var active = button.dataset.target === name;
      button.classList.toggle('active', active);
      if (active) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });
    stopElapsedTicker();
    if (name === 'log') renderLog();
    else if (name === 'history') renderHistory();
    else if (name === 'exercises') renderExercises();
  }

  // ---------- Log tab ----------

  function renderLog() {
    var root = $('#view-log');
    var session = getActiveSession();
    if (!session) {
      root.innerHTML = renderStartScreen();
    } else {
      root.innerHTML = renderActiveSessionView(session);
      startElapsedTicker(session);
      if (restState) renderRestBanner();
    }
  }

  function renderTemplateCard(t, action) {
    var names = t.exercises.map(function (e) { return e.name; }).join(' · ');
    var est = estimateTemplateMinutes(t);
    return '<button class="template-card" data-action="' + action + '" data-id="' + escapeHtml(t.id) + '">' +
      '<span class="template-icon">' + PLATE_STACK_SVG + '</span>' +
      '<span class="template-content"><span class="template-card-name">' + escapeHtml(t.name) + '</span>' +
      '<span class="template-card-meta">' + t.exercises.length + ' exercises · ~' + est + ' min</span>' +
      '<span class="template-card-exlist">' + escapeHtml(names) + '</span></span>' +
      '<span class="template-arrow" aria-hidden="true">' + (action === 'start-template' ? '▶' : '›') + '</span></button>';
  }

  function renderStartScreen() {
    var saved = state.templates.filter(function (t) { return !t.id.startsWith('catalog-workout-'); });
    var builtIn = state.templates.filter(function (t) { return t.id.startsWith('catalog-workout-'); });
    function renderCards(templates) {
      return '<div class="routine-list">' + templates.map(function (t) { return renderTemplateCard(t, 'start-template'); }).join('') + '</div>';
    }
    return '<div class="workout-start"><h1>Train today</h1><p>Start a session or follow a saved routine.</p>' +
      '<div class="workout-start-actions"><button class="btn btn-primary" data-action="start-empty">Start Workout</button>' +
      '<button class="btn btn-secondary" data-action="add-template">+ New Routine</button></div></div>' +
      (saved.length ? '<div class="routine-heading"><h2 class="section-title">Your routines</h2>' +
        (builtIn.length ? '<button data-action="browse-routines">Browse routines ↓</button>' : '') + '</div>' + renderCards(saved) : '') +
      (builtIn.length ? '<details class="routine-disclosure" id="ready-routines"><summary>' +
        '<span>Ready-to-train routines</span><span class="routine-count">' + builtIn.length +
        '</span><span class="chevron" aria-hidden="true"></span></summary>' + renderCards(builtIn) + '</details>' : '');
  }

  function targetLine(entry) {
    var parts = [];
    if (entry.repMin != null && entry.repMax != null) parts.push(entry.repMin + '–' + entry.repMax + ' reps');
    if (entry.restSec) parts.push('Rest ' + formatMMSS(entry.restSec));
    return parts.join(' · ');
  }
  function renderSetRow(exIdx, set, si, history, mode) {
    var last = history.last[si];
    var best = history.best[si];
    var reference = '<span class="reference-last">Last <strong>' + (last ? formatLoad(last.weight, mode) + ' × ' + last.reps : '—') + '</strong></span>';
    if (best) reference += '<span class="reference-best">Best <strong>' + formatLoad(best.weight, mode) + ' × ' + best.reps + '</strong></span>';
    var decimal = mode === 'stack' ? 'numeric' : 'decimal';
    var weightInput = mode === 'dumbbell' ? renderDumbbellInput(exIdx, si, set.weight) :
      '<input type="number" inputmode="' + decimal + '" aria-label="' + LOAD_LABELS[mode] + ', set ' + (si + 1) +
      '" data-role="num-input" data-field="weight" data-ex-idx="' + exIdx + '" data-set-idx="' + si +
      '" value="' + (set.weight || '') + '" placeholder="0">';
    return '<div class="set-row' + (set.done ? ' done' : '') + '" id="set-row-' + exIdx + '-' + si + '">' +
      '<button class="set-idx" aria-label="Remove set ' + (si + 1) + '" data-action="remove-set" data-ex-idx="' + exIdx + '" data-set-idx="' + si + '">' + (si + 1) + '</button>' +
      '<div class="stepper">' +
        '<button aria-label="Decrease load" data-action="dec" data-field="weight" data-ex-idx="' + exIdx + '" data-set-idx="' + si + '">−</button>' +
        weightInput +
        '<button aria-label="Increase load" data-action="inc" data-field="weight" data-ex-idx="' + exIdx + '" data-set-idx="' + si + '">+</button>' +
      '</div>' +
      '<div class="stepper">' +
        '<button aria-label="Decrease reps" data-action="dec" data-field="reps" data-ex-idx="' + exIdx + '" data-set-idx="' + si + '">−</button>' +
        '<input type="number" inputmode="numeric" aria-label="Reps, set ' + (si + 1) + '" data-role="num-input" data-field="reps" data-ex-idx="' + exIdx + '" data-set-idx="' + si + '" value="' + (set.reps || '') + '" placeholder="0">' +
        '<button aria-label="Increase reps" data-action="inc" data-field="reps" data-ex-idx="' + exIdx + '" data-set-idx="' + si + '">+</button>' +
      '</div>' +
      '<button class="set-check" aria-label="Complete set ' + (si + 1) + '" aria-pressed="' + set.done + '" data-action="toggle-done" data-ex-idx="' + exIdx + '" data-set-idx="' + si + '">' + CHECK_SVG + '</button>' +
      '<div class="set-reference">' + reference +
        (mode === 'plates' ? '<button class="plate-picker" data-action="pick-plate" data-ex-idx="' + exIdx + '" data-set-idx="' + si + '">Plates</button>' : '') + '</div>' +
    '</div>';
  }

  function renderDumbbellInput(exIdx, si, weight) {
    var options = DUMBBELLS.includes(weight) ? DUMBBELLS : [weight].concat(DUMBBELLS);
    return '<select aria-label="Dumbbell kg each, set ' + (si + 1) + '" data-db-weight data-ex-idx="' + exIdx +
      '" data-set-idx="' + si + '">' + options.map(function (value) {
        return '<option value="' + value + '"' + (value === weight ? ' selected' : '') + '>' + value + '</option>';
      }).join('') + '</select>';
  }

  var LOAD_NAMES = { kg: 'Kilograms', dumbbell: 'Dumbbells', plates: 'Plates per side', stack: 'Stack numbers' };

  function renderModeOptions(mode) {
    var labels = LOAD_NAMES;
    return Object.keys(labels).map(function (key) {
      return '<option value="' + key + '"' + (key === mode ? ' selected' : '') + '>' + labels[key] + '</option>';
    }).join('');
  }

  function renderExerciseCard(entry, exIdx) {
    var mode = loadMode(entry);
    var history = getSetHistory(entry.exerciseId, mode);
    var rows = entry.sets.map(function (s, si) { return renderSetRow(exIdx, s, si, history, mode); }).join('');
    var tLine = targetLine(entry);
    var chips = (entry.muscles && entry.muscles.length) ? ('<div class="chip-row">' + entry.muscles.map(function (m) { return '<span class="chip">' + escapeHtml(m) + '</span>'; }).join('') + '</div>') : '';
    return '<div class="exercise-card" data-exercise-card data-ex-idx="' + exIdx + '">' +
      '<div class="exercise-card-head">' +
        '<div>' +
          '<div class="exercise-card-name">' + escapeHtml(entry.name) + '</div>' +
          (tLine ? '<div class="exercise-card-target">' + tLine + '</div>' : '') +
          chips +
        '</div>' +
        '<button class="icon-btn" data-action="remove-exercise" data-ex-idx="' + exIdx + '" aria-label="Remove exercise" style="font-size:20px">×</button>' +
      '</div>' +
      '<div class="load-controls"><button class="load-trigger" data-action="choose-load" data-ex-idx="' + exIdx +
        '" aria-haspopup="dialog" aria-label="Load for ' + escapeHtml(entry.name) + ', ' + LOAD_NAMES[mode] + '">' +
        '<span class="load-caption">Load</span><span>' + LOAD_NAMES[mode] + '</span><span class="chevron" aria-hidden="true"></span></button>' +
        (mode === 'plates' ? '<small>Added plates per side, excluding bar or sled</small>' : '') + '</div>' +
      '<div class="set-table"><div class="set-table-head" aria-hidden="true"><span>Set</span><span>' + LOAD_LABELS[mode] + '</span><span>Reps</span><span>Done</span></div>' + rows + '</div>' +
      '<div class="exercise-card-actions"><button data-action="add-set" data-ex-idx="' + exIdx + '">+ Add Set</button></div>' +
    '</div>';
  }

  function renderActiveSessionView(session) {
    return '<div class="session-header">' +
        '<div>' +
          '<h1 class="session-header-name">' + escapeHtml(session.templateName || 'Workout') + '</h1>' +
          '<div class="session-meta"><span class="session-header-timer" id="session-timer">0:00</span>' +
          '<span id="session-progress">' + sessionProgress(session) + '</span></div>' +
        '</div>' +
        '<div style="display:flex;gap:8px">' +
          '<button class="btn btn-secondary btn-sm" data-action="cancel-session">Discard</button>' +
          '<button class="btn btn-primary btn-sm" data-action="finish-session">Finish</button>' +
        '</div>' +
      '</div>' +
      '<div id="session-exercises">' + renderSessionExercises(session) + '</div>' +
      '<button class="add-exercise-btn" data-action="add-exercise">+ Add Exercise</button>' +
      '<div id="rest-banner-slot"></div>';
  }

  function sessionProgress(session) {
    var total = 0;
    var completed = 0;
    session.entries.forEach(function (entry) {
      total += entry.sets.length;
      completed += entry.sets.filter(function (set) { return set.done; }).length;
    });
    return total ? completed + ' / ' + total + ' sets' : '';
  }

  function renderSessionExercises(session) {
    return session.entries.length ? session.entries.map(renderExerciseCard).join('') :
      emptyStateHtml('Add your first exercise', 'Choose from the library or create an exercise.');
  }

  function updateSessionProgress(session) {
    var progress = $('#session-progress');
    if (progress) progress.textContent = sessionProgress(session);
  }

  function refreshSessionExercises() {
    var session = getActiveSession();
    var el = document.getElementById('session-exercises');
    if (el && session) {
      el.innerHTML = renderSessionExercises(session);
      updateSessionProgress(session);
    }
  }
  function refreshExerciseCard(exIdx) {
    var session = getActiveSession();
    var el = document.querySelector('[data-exercise-card][data-ex-idx="' + exIdx + '"]');
    if (el && session && session.entries[exIdx]) {
      el.outerHTML = renderExerciseCard(session.entries[exIdx], exIdx);
      updateSessionProgress(session);
    }
  }

  function startElapsedTicker(session) {
    stopElapsedTicker();
    tickElapsed(session);
    elapsedTickHandle = setInterval(function () { tickElapsed(session); }, 1000);
  }
  function tickElapsed(session) {
    var el = document.getElementById('session-timer');
    if (el) el.textContent = formatElapsed(Date.now() - session.startedAt);
  }
  function stopElapsedTicker() {
    if (elapsedTickHandle) clearInterval(elapsedTickHandle);
    elapsedTickHandle = null;
  }

  // ---------- rest timer ----------

  function primeAudio() {
    if (!audioCtx) {
      try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {}
    }
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  }
  function beepOnce(delay) {
    setTimeout(function () {
      primeAudio();
      if (!audioCtx) return;
      try {
        var o = audioCtx.createOscillator(), g = audioCtx.createGain();
        o.type = 'sine'; o.frequency.value = 880;
        o.connect(g); g.connect(audioCtx.destination);
        var t = audioCtx.currentTime;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.5, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
        o.start(t); o.stop(t + 0.36);
      } catch (e) {}
    }, delay);
  }
  function beep() {
    beepOnce(0); beepOnce(380); beepOnce(760);
    if ('vibrate' in navigator) { try { navigator.vibrate([150, 80, 150, 80, 150]); } catch (e) {} }
  }

  function startRest(seconds) {
    seconds = seconds || 90;
    clearRest(false);
    restState = { endAt: Date.now() + seconds * 1000, total: seconds, handle: null };
    renderRestBanner();
    restState.handle = setInterval(tickRest, 250);
    primeAudio();
  }
  function tickRest() {
    if (!restState) return;
    var remain = Math.max(0, Math.round((restState.endAt - Date.now()) / 1000));
    var slot = document.getElementById('rest-banner-slot');
    var timeEl = slot && slot.querySelector('.rest-banner-time');
    if (timeEl) timeEl.textContent = formatMMSS(remain);
    if (remain <= 0) { clearRest(true); beep(); }
  }
  function renderRestBanner() {
    var slot = document.getElementById('rest-banner-slot');
    if (!slot || !restState) return;
    slot.innerHTML = '<div class="rest-banner"><div><div class="rest-banner-label">Resting</div><div class="rest-banner-time mono">' +
      formatMMSS(Math.max(0, Math.round((restState.endAt - Date.now()) / 1000))) + '</div></div><button data-action="skip-rest">Skip</button></div>';
  }
  function clearRest(done) {
    if (restState && restState.handle) clearInterval(restState.handle);
    var wasActive = !!restState;
    restState = null;
    var slot = document.getElementById('rest-banner-slot');
    if (!slot) return;
    if (done && wasActive) {
      slot.innerHTML = '<div class="rest-banner" style="background:var(--brass);color:var(--bg)"><div><div class="rest-banner-label" style="color:var(--bg);opacity:.7">Rest complete</div><div class="rest-banner-time mono">Go!</div></div></div>';
      setTimeout(function () { var s = document.getElementById('rest-banner-slot'); if (s && !restState) s.innerHTML = ''; }, 2500);
    } else {
      slot.innerHTML = '';
    }
  }

  // ---------- Log actions ----------

  function startSessionFromTemplate(tplId) {
    var t = getTemplate(tplId);
    if (!t) return;
    var entries = t.exercises.map(function (te) {
      var mode = defaultLoadMode(getExercise(te.exerciseId));
      var prevSets = getSetHistory(te.exerciseId, mode).last;
      var sets = [];
      for (var i = 0; i < te.targetSets; i++) {
        sets.push(makeSet(prevSets[i]));
      }
      return { exerciseId: te.exerciseId, name: te.name, muscles: te.muscles || [], repMin: te.repMin, repMax: te.repMax, restSec: te.restSec, loadMode: mode, sets: sets };
    });
    var session = { id: uid('ses'), templateId: t.id, templateName: t.name, startedAt: Date.now(), finishedAt: null, entries: entries };
    state.sessions.push(session);
    state.activeSessionId = session.id;
    persistSessions(); persistUiState();
    showView('log');
  }
  function startEmptySession() {
    var session = { id: uid('ses'), templateId: null, templateName: null, startedAt: Date.now(), finishedAt: null, entries: [] };
    state.sessions.push(session);
    state.activeSessionId = session.id;
    persistSessions(); persistUiState();
    showView('log');
    openSessionExercisePicker();
  }
  function openSessionExercisePicker() {
    openExercisePickerSheet(addExerciseToSession, closeSheet);
  }
  function addExerciseToSession(ex) {
    var session = getActiveSession();
    if (!session) return;
    var mode = defaultLoadMode(ex);
    var prevSets = getSetHistory(ex.id, mode).last;
    var sets = [];
    for (var i = 0; i < 3; i++) {
      sets.push(makeSet(prevSets[i]));
    }
    session.entries.push({
      exerciseId: ex.id, name: ex.name, muscles: (ex.muscles || []).slice(),
      repMin: null, repMax: null, restSec: null, loadMode: mode,
      sets: sets
    });
    persistSessions();
    refreshSessionExercises();
  }
  function addSet(exIdx) {
    var session = getActiveSession();
    var entry = session.entries[exIdx];
    var previous = getSetHistory(entry.exerciseId, loadMode(entry)).last[entry.sets.length];
    entry.sets.push(makeSet(previous));
    persistSessions();
    refreshExerciseCard(exIdx);
  }
  function openLoadPicker(exIdx) {
    var mode = loadMode(getActiveSession().entries[exIdx]);
    var descriptions = {
      kg: 'Enter the weight in kilograms',
      dumbbell: 'Choose a weight per dumbbell',
      plates: 'Record added plate weight per side',
      stack: 'Use the number printed on the machine'
    };
    openSheet('<div class="sheet-handle"></div><div class="sheet-title">Load type</div>' +
      '<div class="load-options">' + Object.keys(LOAD_NAMES).map(function (key) {
        return '<button class="list-row load-option" data-action="set-load" data-ex-idx="' + exIdx + '" data-mode="' + key +
          '" aria-pressed="' + (key === mode) + '"><span class="list-row-main"><span class="list-row-title">' +
          LOAD_NAMES[key] + '</span><span class="list-row-sub">' + descriptions[key] + '</span></span>' +
          (key === mode ? CHECK_SVG : '') + '</button>';
      }).join('') + '</div><button class="btn btn-secondary btn-block" data-action="close-sheet">Cancel</button>');
  }

  function changeLoadMode(exIdx, mode) {
    var entry = getActiveSession().entries[exIdx];
    if (entry.sets.some(function (set) { return set.done; })) {
      toast('Choose the load mode before completing sets');
      refreshExerciseCard(exIdx);
      return;
    }
    if (historyUnit(loadMode(entry)) !== historyUnit(mode)) {
      var previous = getSetHistory(entry.exerciseId, mode).last;
      entry.sets.forEach(function (set, index) { set.weight = previous[index] ? previous[index].weight : 0; });
    }
    entry.loadMode = mode;
    var exercise = getExercise(entry.exerciseId);
    if (exercise) {
      exercise.loadMode = mode;
      persistExercises();
    }
    persistSessions();
    refreshExerciseCard(exIdx);
  }

  function openPlatePicker(exIdx, setIdx) {
    var set = getActiveSession().entries[exIdx].sets[setIdx];
    openSheet('<div class="sheet-handle"></div><div class="sheet-title">Plates per side</div>' +
      '<p class="plate-total">Current load per side <strong>' + set.weight + ' kg</strong></p>' +
      '<div class="plate-grid">' + PLATES.map(function (plate) {
        var target = ' data-ex-idx="' + exIdx + '" data-set-idx="' + setIdx + '"';
        return '<span>' + plate + ' kg</span>' +
          '<button class="btn btn-secondary" aria-label="Remove ' + plate + ' kg per side" data-action="adjust-plate" data-delta="' + -plate + '"' + target + '>−</button>' +
          '<button class="btn btn-secondary" aria-label="Add ' + plate + ' kg per side" data-action="adjust-plate" data-delta="' + plate + '"' + target + '>+</button>';
      }).join('') + '</div><button class="btn btn-primary" data-action="close-sheet">Done</button>');
  }

  function stepValue(exIdx, setIdx, field, delta) {
    var entry = getActiveSession().entries[exIdx];
    var set = entry.sets[setIdx];
    var mode = loadMode(entry);
    var value = set[field] || 0;
    if (field === 'weight' && mode === 'dumbbell') {
      var options = delta > 0 ? DUMBBELLS : DUMBBELLS.slice().reverse();
      value = options.find(function (weight) { return delta > 0 ? weight > value : weight < value; }) ?? value;
    } else {
      var step = field === 'reps' || mode === 'stack' ? 1 : state.settings.weightStep;
      value = clamp0(value + delta * step);
    }
    set[field] = value;
    persistSessions();
    var selector = mode === 'dumbbell' && field === 'weight' ? 'select[data-db-weight]' : 'input[data-field="' + field + '"]';
    var input = document.querySelector('#set-row-' + exIdx + '-' + setIdx + ' ' + selector);
    if (input) input.value = input.matches('select') ? value : (value || '');
  }
  function toggleDone(exIdx, setIdx) {
    var session = getActiveSession();
    var entry = session.entries[exIdx];
    var set = entry.sets[setIdx];
    if (!set.done && set.reps < 1) { toast('Enter reps before completing the set'); return; }
    set.done = !set.done;
    persistSessions();
    var row = document.getElementById('set-row-' + exIdx + '-' + setIdx);
    if (row) {
      row.classList.toggle('done', set.done);
      row.querySelector('.set-check').setAttribute('aria-pressed', set.done);
    }
    updateSessionProgress(session);
    if (set.done && entry.restSec !== 0) startRest(entry.restSec || 90);
  }

  function confirmFinishSession() {
    var session = getActiveSession();
    var anyDone = session.entries.some(function (e) { return e.sets.some(function (s) { return s.done; }); });
    var msg = anyDone ? 'Finish and save this workout?' : 'No sets are marked done yet. Finish anyway?';
    openDialog('Finish Workout', msg, [
      { label: 'Keep Going', style: 'secondary' },
      { label: 'Finish', style: 'primary', onClick: doFinishSession }
    ]);
  }
  function doFinishSession() {
    var session = getActiveSession();
    session.finishedAt = Date.now();
    state.activeSessionId = null;
    persistSessions(); persistUiState();
    stopElapsedTicker(); clearRest(false);
    showView('log');
    toast('Workout saved');
  }
  function confirmCancelSession() {
    openDialog('Discard Workout?', "This deletes everything logged in this session. This can't be undone.", [
      { label: 'Keep Editing', style: 'secondary' },
      { label: 'Discard', style: 'danger', onClick: doCancelSession }
    ]);
  }
  function doCancelSession() {
    state.sessions = state.sessions.filter(function (s) { return s.id !== state.activeSessionId; });
    state.activeSessionId = null;
    persistSessions(); persistUiState();
    stopElapsedTicker(); clearRest(false);
    showView('log');
    toast('Workout discarded');
  }
  function confirmRemoveExercise(exIdx) {
    var session = getActiveSession();
    var entry = session.entries[exIdx];
    openDialog('Remove exercise?', 'Remove "' + entry.name + '" and its logged sets from this session?', [
      { label: 'Cancel', style: 'secondary' },
      { label: 'Remove', style: 'danger', onClick: function () {
        session.entries.splice(exIdx, 1);
        persistSessions();
        refreshSessionExercises();
      } }
    ]);
  }
  function confirmRemoveSet(exIdx, setIdx) {
    var session = getActiveSession();
    var entry = session.entries[exIdx];
    if (entry.sets.length <= 1) { toast('An exercise needs at least one set'); return; }
    openDialog('Remove set?', 'Remove set ' + (setIdx + 1) + '?', [
      { label: 'Cancel', style: 'secondary' },
      { label: 'Remove', style: 'danger', onClick: function () {
        entry.sets.splice(setIdx, 1);
        persistSessions();
        refreshExerciseCard(exIdx);
      } }
    ]);
  }

  // ---------- History tab ----------

  function renderHistory() {
    var root = $('#view-history');
    var tab = state.ui.historyTab;
    root.innerHTML =
      '<div class="segmented">' +
        '<button data-action="history-tab" data-tab="sessions" class="' + (tab === 'sessions' ? 'active' : '') + '">Sessions</button>' +
        '<button data-action="history-tab" data-tab="exercises" class="' + (tab === 'exercises' ? 'active' : '') + '">Exercises</button>' +
      '</div>' +
      '<div id="history-body">' + (tab === 'sessions' ? renderSessionsList() : renderExerciseHistoryPicker()) + '</div>';
  }

  function computeVolume(session) {
    return session.entries.reduce(function (sum, e) {
      if (loadMode(e) === 'stack') return sum;
      var multiplier = loadMode(e) === 'plates' ? 2 : 1;
      return sum + multiplier * e.sets.filter(function (s) { return s.done; }).reduce(function (a, s) { return a + s.weight * s.reps; }, 0);
    }, 0);
  }

  function renderSessionsList() {
    var list = state.sessions.filter(function (s) { return s.finishedAt; }).sort(function (a, b) { return b.startedAt - a.startedAt; });
    if (!list.length) return emptyStateHtml('No sessions yet', 'Finished workouts will show up here.');
    var rows = list.map(function (s) {
      return '<button class="list-row session-summary-row" data-action="open-session" data-id="' + escapeHtml(s.id) + '">' +
        '<div class="list-row-main">' +
          '<div class="list-row-title">' + escapeHtml(s.templateName || 'Custom Session') + '</div>' +
          '<div class="list-row-sub">' + formatDate(s.startedAt) + ' · ' + s.entries.length + ' exercises</div>' +
        '</div>' +
        '<div class="volume-badge">' + PLATE_STACK_SVG + formatVolume(computeVolume(s)) + ' kg logged' + '</div>' +
      '</button>';
    }).join('');
    return '<div class="card" style="padding:2px 10px">' + rows + '</div>';
  }

  function openSessionDetail(id) {
    var s = state.sessions.find(function (x) { return x.id === id; });
    if (!s) return;
    var body = s.entries.map(function (e) {
      var setLines = e.sets.map(function (st, i) {
        return '<div class="detail-set-row' + (st.done ? '' : ' skipped') + '">' +
          '<span>Set ' + (i + 1) + '</span><span>' + formatLoad(st.weight, loadMode(e)) + ' × ' + st.reps + (st.done ? '' : ' (skipped)') + '</span></div>';
      }).join('');
      var chips = (e.muscles && e.muscles.length) ? ('<div class="chip-row" style="margin-bottom:6px">' + e.muscles.map(function (m) { return '<span class="chip">' + escapeHtml(m) + '</span>'; }).join('') + '</div>') : '';
      return '<div class="card"><div class="list-row-title" style="margin-bottom:2px">' + escapeHtml(e.name) + '</div>' + chips + setLines + '</div>';
    }).join('');
    var html = '<div class="sheet-handle"></div>' +
      '<div class="sheet-title">' + escapeHtml(s.templateName || 'Custom Session') + '</div>' +
      '<div class="volume-badge" style="margin-bottom:14px">' + PLATE_STACK_SVG + formatVolume(computeVolume(s)) + ' kg logged · ' + formatDate(s.startedAt) + '</div>' +
      body +
      '<button class="btn btn-secondary btn-block" data-action="delete-session" data-id="' + escapeHtml(s.id) + '" style="margin-top:12px;color:var(--red)">Delete Session</button>';
    openSheet(html);
  }

  function confirmDeleteSession(id) {
    openDialog('Delete session?', 'This permanently deletes this logged workout.', [
      { label: 'Cancel', style: 'secondary' },
      { label: 'Delete', style: 'danger', onClick: function () {
        state.sessions = state.sessions.filter(function (s) { return s.id !== id; });
        persistSessions();
        closeSheet();
        renderHistory();
        toast('Session deleted');
      } }
    ]);
  }

  function getExercisesWithHistory() {
    var ids = [];
    state.sessions.filter(function (s) { return s.finishedAt; }).forEach(function (s) {
      s.entries.forEach(function (e) {
        if (e.sets.some(function (st) { return st.done; }) && ids.indexOf(e.exerciseId) === -1) ids.push(e.exerciseId);
      });
    });
    return ids.map(function (id) {
      var live = getExercise(id);
      if (live) return live;
      for (var i = 0; i < state.sessions.length; i++) {
        var e = state.sessions[i].entries.find(function (x) { return x.exerciseId === id; });
        if (e) return { id: id, name: e.name, muscles: e.muscles || [] };
      }
      return { id: id, name: 'Unknown Exercise', muscles: [] };
    }).sort(function (a, b) { return a.name.localeCompare(b.name); });
  }

  function renderExerciseHistoryPicker() {
    var list = getExercisesWithHistory();
    if (!list.length) return emptyStateHtml('No exercise history yet', 'Finish a workout to see progress here.');
    var rows = list.map(function (e) {
      var chips = e.muscles.length ? ('<div class="chip-row">' + e.muscles.slice(0, 3).map(function (m) { return '<span class="chip">' + escapeHtml(m) + '</span>'; }).join('') + '</div>') : '';
      return '<button class="list-row" data-action="open-exercise-history" data-id="' + escapeHtml(e.id) + '">' +
        '<div class="list-row-main"><div class="list-row-title">' + escapeHtml(e.name) + '</div>' + chips + '</div>' +
        '<span class="list-row-chevron">›</span></button>';
    }).join('');
    return '<div class="card" style="padding:2px 10px">' + rows + '</div>';
  }

  function buildSparkline(points) {
    var weights = points.map(function (p) { return p.weight; });
    var minW = Math.min.apply(null, weights), maxW = Math.max.apply(null, weights);
    if (minW === maxW) { minW = Math.max(0, minW - 5); maxW += 5; }
    var W = 300, H = 90, pad = 8;
    var coords = points.map(function (p, i) {
      var x = points.length > 1 ? pad + i * (W - 2 * pad) / (points.length - 1) : W / 2;
      var y = H - pad - ((p.weight - minW) / (maxW - minW)) * (H - 2 * pad);
      return [x, y];
    });
    var line = coords.map(function (c) { return c[0] + ',' + c[1]; }).join(' ');
    var dots = coords.map(function (c) { return '<circle cx="' + c[0] + '" cy="' + c[1] + '" r="3" fill="var(--brass)"/>'; }).join('');
    return '<div style="display:flex;justify-content:space-between;font-family:var(--mono);font-size:11px;color:var(--text-faint);margin-bottom:2px">' +
      '<span>' + Math.round(maxW) + ' ' + unitLabel() + '</span><span>' + Math.round(minW) + ' ' + unitLabel() + '</span></div>' +
      '<svg class="sparkline" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none"><polyline points="' + line + '" fill="none" stroke="var(--brass)" stroke-width="2"/>' + dots + '</svg>';
  }

  function openExerciseHistorySheet(id) {
    var points = [];
    state.sessions.filter(function (s) { return s.finishedAt; }).sort(function (a, b) { return a.startedAt - b.startedAt; }).forEach(function (s) {
      var e = s.entries.find(function (x) { return x.exerciseId === id; });
      if (!e) return;
      var done = e.sets.filter(function (st) { return st.done && st.reps > 0; });
      if (!done.length) return;
      var top = done.reduce(function (best, cur) { return (cur.weight > best.weight || (cur.weight === best.weight && cur.reps > best.reps)) ? cur : best; });
      points.push({ date: s.startedAt, weight: top.weight, sets: e.sets, mode: loadMode(e) });
    });
    var liveEx = getExercise(id);
    var displayName = liveEx ? liveEx.name : 'Exercise';
    if (!liveEx) {
      for (var i = 0; i < state.sessions.length; i++) {
        var e = state.sessions[i].entries.find(function (x) { return x.exerciseId === id; });
        if (e) { displayName = e.name; break; }
      }
    }
    var rowsHtml = points.slice().reverse().map(function (p) {
      var sets = p.sets.map(function (set, index) {
        if (!set.done || set.reps < 1) return '';
        return '<div class="detail-set-row"><span>Set ' + (index + 1) + '</span><span>' +
          formatLoad(set.weight, p.mode) + ' × ' + set.reps + '</span></div>';
      }).join('');
      return '<div class="list-row"><div class="list-row-main"><div class="list-row-title">' +
        formatDate(p.date) + '</div>' + sets + '</div></div>';
    }).join('');
    var html = '<div class="sheet-handle"></div>' +
      '<div class="sheet-title">' + escapeHtml(displayName) + '</div>' +
      (points.length > 1 && points.every(function (p) { return historyUnit(p.mode) === 'kg'; }) ? buildSparkline(points) : '') +
      (rowsHtml ? '<div class="card" style="padding:2px 10px;margin-top:10px">' + rowsHtml + '</div>' :
        emptyStateHtml('No completed sets', 'Finish a workout to see your sets here.'));
    openSheet(html);
  }

  // ---------- Exercises tab ----------

  function renderExercises() {
    var root = $('#view-exercises');
    var tab = state.ui.exercisesTab;
    root.innerHTML =
      '<div class="segmented">' +
        '<button data-action="exercises-tab" data-tab="exercises" class="' + (tab === 'exercises' ? 'active' : '') + '">Exercises</button>' +
        '<button data-action="exercises-tab" data-tab="workouts" class="' + (tab === 'workouts' ? 'active' : '') + '">Workouts</button>' +
      '</div>' +
      (tab === 'exercises' ? renderExerciseLibrary() : renderTemplatesLibrary());
  }

  function renderExerciseLibrary() {
    return '<button class="btn btn-secondary btn-block" data-action="add-exercise-lib">+ Add Exercise</button>' +
      renderExerciseFilters('library', libraryQuery, libraryMuscle) +
      '<div id="library-exercise-list">' + renderExerciseResults(libraryQuery, libraryMuscle, 'edit-exercise') + '</div>';
  }

  function renderTemplatesLibrary() {
    var list = state.templates;
    var body = list.length
      ? list.map(function (t) { return renderTemplateCard(t, 'edit-template'); }).join('')
      : emptyStateHtml('No workouts yet', 'Create a workout template to speed up logging.');
    return body + '<button class="btn btn-secondary btn-block" data-action="add-template" style="margin-top:4px">+ New Workout</button>';
  }

  function openExerciseForm(existingId, onSavedExtra, initialName, onBack) {
    exerciseFormEditingId = existingId || null;
    var existing = existingId ? getExercise(existingId) : null;
    exerciseFormDraft = { name: existing ? existing.name : (initialName || ''), musclesText: existing ? existing.muscles.join(', ') : '', loadMode: defaultLoadMode(existing) };
    exerciseFormOnSavedExtra = onSavedExtra || null;
    var html = '<div class="sheet-handle"></div>' +
      '<div class="sheet-title">' + (existing ? 'Edit Exercise' : 'New Exercise') + '</div>' +
      '<div class="field"><label>Name</label><input type="text" id="exf-name" value="' + escapeHtml(exerciseFormDraft.name) + '" placeholder="e.g. Barbell Bench Press"></div>' +
      '<div class="field"><label>Muscles (comma separated)</label><input type="text" id="exf-muscles" value="' + escapeHtml(exerciseFormDraft.musclesText) + '" placeholder="Chest, Triceps, Front Delts"></div>' +
      '<div class="field"><label for="exf-load">Default load</label><select id="exf-load">' + renderModeOptions(exerciseFormDraft.loadMode) + '</select></div>' +
      '<div class="sheet-actions">' +
        (existing ? '<button class="btn btn-secondary" data-action="delete-exercise" data-id="' + escapeHtml(existing.id) + '">Delete</button>' : '') +
        '<button class="btn btn-primary" data-action="exercise-form-save">Save</button>' +
      '</div>';
    openSheet(html);
    if (onBack) {
      var back = document.createElement('button');
      back.className = 'btn btn-secondary';
      back.textContent = 'Back';
      back.addEventListener('click', onBack);
      $('.sheet-actions').prepend(back);
    }
    document.getElementById('exf-name').addEventListener('input', function (e) { exerciseFormDraft.name = e.target.value; });
    document.getElementById('exf-load').addEventListener('change', function (e) { exerciseFormDraft.loadMode = e.target.value; });
    document.getElementById('exf-muscles').addEventListener('input', function (e) { exerciseFormDraft.musclesText = e.target.value; });
  }
  function saveExerciseFormDraft() {
    var name = exerciseFormDraft.name.trim();
    if (!name) { toast('Enter a name'); return; }
    var muscles = exerciseFormDraft.musclesText.split(',').map(function (s) { return s.trim(); }).filter(Boolean);
    var exObj;
    if (exerciseFormEditingId) {
      exObj = getExercise(exerciseFormEditingId);
      exObj.name = name; exObj.muscles = muscles;
    } else {
      exObj = { id: uid('ex'), name: name, muscles: muscles };
      state.exercises.push(exObj);
    }
    exObj.loadMode = exerciseFormDraft.loadMode;
    persistExercises();
    closeSheet();
    renderExercises();
    toast('Exercise saved');
    if (exerciseFormOnSavedExtra) exerciseFormOnSavedExtra(exObj);
  }
  function confirmDeleteExercise(id) {
    var exObj = getExercise(id);
    if (!exObj) return;
    openDialog('Delete exercise?', 'Remove "' + exObj.name + '" from your library? Past logs are unaffected.', [
      { label: 'Cancel', style: 'secondary' },
      { label: 'Delete', style: 'danger', onClick: function () {
        state.exercises = state.exercises.filter(function (e) { return e.id !== id; });
        persistExercises();
        closeSheet();
        renderExercises();
        toast('Exercise deleted');
      } }
    ]);
  }

  function openTemplateEditor(existingId) {
    isNewTemplate = !existingId;
    var existing = existingId ? getTemplate(existingId) : null;
    draftTemplate = existing ? JSON.parse(JSON.stringify(existing)) : { id: null, name: '', exercises: [] };
    renderTemplateEditorSheet();
  }
  function renderTplExRow(e, i) {
    return '<div class="tpl-ex-row">' +
      '<div class="tpl-ex-row-head"><div class="tpl-ex-row-name">' + escapeHtml(e.name) + '</div>' +
      '<button class="tpl-ex-remove" data-action="tpl-remove-exercise" data-idx="' + i + '">Remove</button></div>' +
      '<div class="tpl-ex-row-controls">' +
        '<div class="field"><label>Sets</label><input type="number" data-tpl-field="targetSets" data-idx="' + i + '" value="' + e.targetSets + '"></div>' +
        '<div class="field"><label>Rep min</label><input type="number" data-tpl-field="repMin" data-idx="' + i + '" value="' + e.repMin + '"></div>' +
        '<div class="field"><label>Rep max</label><input type="number" data-tpl-field="repMax" data-idx="' + i + '" value="' + e.repMax + '"></div>' +
        '<div class="field"><label>Rest (sec)</label><input type="number" data-tpl-field="restSec" data-idx="' + i + '" value="' + e.restSec + '"></div>' +
      '</div></div>';
  }
  function renderTemplateEditorSheet() {
    var html = '<div class="sheet-handle"></div>' +
      '<div class="sheet-title">' + (isNewTemplate ? 'New Workout' : 'Edit Workout') + '</div>' +
      '<div class="field"><label>Name</label><input type="text" id="tpl-name" value="' + escapeHtml(draftTemplate.name) + '" placeholder="Workout A"></div>' +
      '<div id="tpl-ex-list">' + (draftTemplate.exercises.length ? draftTemplate.exercises.map(renderTplExRow).join('') : '<p style="color:var(--text-faint);font-size:13px">No exercises yet.</p>') + '</div>' +
      '<button class="btn btn-secondary btn-block" data-action="tpl-add-exercise" style="margin:10px 0">+ Add Exercise</button>' +
      '<div class="sheet-actions">' +
        '<button class="btn btn-secondary" data-action="close-sheet">Cancel</button>' +
        (!isNewTemplate ? '<button class="btn btn-secondary" data-action="tpl-delete">Delete</button>' : '') +
        '<button class="btn btn-primary" data-action="tpl-save">Save</button>' +
      '</div>';
    openSheet(html);
    document.getElementById('tpl-name').addEventListener('input', function (e) { draftTemplate.name = e.target.value; });
  }
  function saveDraftTemplate() {
    var name = draftTemplate.name.trim();
    if (!name) { toast('Enter a workout name'); return; }
    if (!draftTemplate.exercises.length) { toast('Add at least one exercise'); return; }
    if (draftTemplate.exercises.some(function (e) {
      return e.targetSets < 1 || e.targetSets > 100 || e.repMin < 1 || e.repMax < e.repMin;
    })) { toast('Use 1–100 sets and a valid rep range'); return; }
    draftTemplate.name = name;
    if (draftTemplate.id) {
      var idx = state.templates.findIndex(function (t) { return t.id === draftTemplate.id; });
      if (idx >= 0) state.templates[idx] = draftTemplate;
    } else {
      draftTemplate.id = uid('tpl');
      state.templates.push(draftTemplate);
    }
    persistTemplates();
    closeSheet();
    showView(state.ui.currentView);
    toast('Workout saved');
  }
  function confirmDeleteTemplate(id) {
    var t = getTemplate(id);
    if (!t) return;
    openDialog('Delete workout?', 'Delete "' + t.name + '"? This won\'t affect past logged sessions.', [
      { label: 'Cancel', style: 'secondary' },
      { label: 'Delete', style: 'danger', onClick: function () {
        state.templates = state.templates.filter(function (x) { return x.id !== id; });
        persistTemplates();
        closeSheet();
        showView(state.ui.currentView);
        toast('Workout deleted');
      } }
    ]);
  }

  // ---------- exercise picker (shared by session + template editor) ----------

  function renderExerciseFilters(context, query, muscle) {
    return '<div class="field exercise-search"><input type="search" data-exercise-search="' + context +
      '" aria-label="Search exercises" placeholder="Search by exercise or muscle" value="' + escapeHtml(query) + '"></div>' +
      '<div class="muscle-filters" aria-label="Muscle groups">' + [''].concat(Object.keys(MUSCLE_GROUPS)).map(function (group) {
        return '<button data-action="filter-muscle" data-context="' + context + '" data-muscle="' + group +
          '" aria-pressed="' + (group === muscle) + '">' + (group || 'All') + '</button>';
      }).join('') + '</div>';
  }

  function renderExerciseResults(query, muscle, action) {
    var words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
    var terms = MUSCLE_GROUPS[muscle] || [];
    var list = state.exercises.filter(function (e) {
      var tags = [e.group || ''].concat(e.muscles).join(' ').toLowerCase();
      var searchable = [e.name, tags, e.searchTerms, e.equipment].join(' ').toLowerCase();
      return (!muscle || terms.some(function (term) { return tags.includes(term); })) &&
        words.every(function (word) { return searchable.includes(word); });
    }).sort(function (a, b) { return a.name.localeCompare(b.name); });
    if (!list.length) return emptyStateHtml('No exercises match', 'Try a different search or muscle group.');
    return '<div class="card exercise-results' + (action === 'pick-exercise' ? ' picker-results' : '') + '">' + list.map(function (e) {
      var tags = Array.from(new Set([e.group].concat(e.muscles).filter(Boolean)));
      var chips = tags.map(function (tag) { return '<span class="chip">' + escapeHtml(tag) + '</span>'; }).join('');
      return '<button class="list-row" data-action="' + action + '" data-id="' + escapeHtml(e.id) + '">' +
        '<div class="list-row-main"><div class="list-row-title">' + escapeHtml(e.name) + '</div>' +
        (chips ? '<div class="chip-row">' + chips + '</div>' : '') + '</div>' +
        '<span class="list-row-chevron" aria-hidden="true">›</span></button>';
    }).join('') + '</div>';
  }

  function updateExerciseResults(context) {
    if (context === 'picker') {
      $('#ex-picker-list').innerHTML = renderExerciseResults(pickerQuery, pickerMuscle, 'pick-exercise');
    } else {
      $('#library-exercise-list').innerHTML = renderExerciseResults(libraryQuery, libraryMuscle, 'edit-exercise');
    }
  }

  function openExercisePickerSheet(onPick, onBack, query, muscle) {
    pickerOnPick = onPick;
    pickerOnBack = onBack;
    pickerQuery = query || '';
    pickerMuscle = muscle || '';
    openSheet('<div class="sheet-handle"></div><div class="sheet-title">Add Exercise</div>' +
      renderExerciseFilters('picker', pickerQuery, pickerMuscle) +
      '<div id="ex-picker-list">' + renderExerciseResults(pickerQuery, pickerMuscle, 'pick-exercise') + '</div>' +
      '<div class="sheet-actions"><button class="btn btn-secondary" data-action="picker-back">Back</button>' +
      '<button class="btn btn-primary" data-action="picker-create-new">+ New Exercise</button></div>');
  }

  // ---------- modals / toast ----------

  function openSheet(innerHtml) {
    var root = document.getElementById('modal-root');
    root.innerHTML = '<div class="modal-backdrop"><div class="sheet" data-sheet-content>' + innerHtml + '</div></div>';
    var backdrop = root.querySelector('.modal-backdrop');
    backdrop.addEventListener('click', function (e) { if (e.target === backdrop) closeSheet(); });
  }
  function closeSheet() { document.getElementById('modal-root').innerHTML = ''; }

  function openDialog(title, message, actions) {
    var wrap = document.createElement('div');
    wrap.className = 'dialog-backdrop';
    wrap.innerHTML = '<div class="dialog"><h3 style="font-size:17px;font-weight:700;margin:0">' + escapeHtml(title) + '</h3>' +
      '<p>' + escapeHtml(message) + '</p>' +
      '<div class="sheet-actions">' + actions.map(function (a, i) { return '<button class="btn btn-' + (a.style || 'secondary') + '" data-dlg-idx="' + i + '">' + escapeHtml(a.label) + '</button>'; }).join('') + '</div></div>';
    document.body.appendChild(wrap);
    wrap.querySelectorAll('[data-dlg-idx]').forEach(function (btn, i) {
      btn.addEventListener('click', function () {
        wrap.remove();
        if (actions[i].onClick) actions[i].onClick();
      });
    });
    wrap.addEventListener('click', function (e) { if (e.target === wrap) wrap.remove(); });
  }

  function toast(msg) {
    var el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    document.getElementById('toast-root').appendChild(el);
    setTimeout(function () { el.remove(); }, 2200);
  }

  // ---------- settings / backup ----------

  function openSettingsSheet() {
    var html = '<div class="sheet-handle"></div>' +
      '<div class="sheet-title">Backup &amp; Settings</div>' +
      '<p style="color:var(--text-dim);font-size:13px;margin-bottom:16px">Your data lives only on this device. Export a backup now and then, especially before switching phones.</p>' +
      '<button class="btn btn-secondary btn-block" data-action="export-data" style="margin-bottom:10px">Export Backup (JSON)</button>' +
      '<button class="btn btn-secondary btn-block" data-action="import-data" style="margin-bottom:10px">Import Backup</button>' +
      '<input type="file" id="import-file-input" accept="application/json" style="display:none">' +
      '<button class="btn btn-ghost btn-block" data-action="clear-all-data" style="margin-top:6px;color:var(--red)">Clear All Data</button>' +
      '<p style="color:var(--text-faint);font-size:11px;margin-top:18px;text-align:center">Iron Log · works fully offline</p>';
    openSheet(html);
  }
  function exportData() {
    var data = { exportedAt: Date.now(), version: 3, catalogVersion: state.settings.catalogVersion, unit: state.settings.unit, exercises: state.exercises, templates: state.templates, sessions: state.sessions };
    var blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = 'iron-log-backup-' + dateStamp() + '.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    toast('Backup downloaded');
  }
  function isValidBackup(data) {
    if (!data || !Array.isArray(data.exercises) || !Array.isArray(data.templates) || !Array.isArray(data.sessions)) return false;
    function named(item) {
      return item && typeof item.id === 'string' && typeof item.name === 'string';
    }
    function entry(item) {
      return item && typeof item.exerciseId === 'string' && typeof item.name === 'string' &&
        (item.muscles == null || Array.isArray(item.muscles));
    }
    return data.exercises.every(function (e) { return named(e) && Array.isArray(e.muscles); }) &&
      data.templates.every(function (t) {
        return named(t) && Array.isArray(t.exercises) && t.exercises.every(function (e) {
          return entry(e) && Number.isInteger(e.targetSets) && e.targetSets >= 0 && e.targetSets <= 100 &&
            [e.repMin, e.repMax, e.restSec].every(function (value) { return value == null || Number.isFinite(value); });
        });
      }) &&
      data.sessions.every(function (s) {
        return s && typeof s.id === 'string' && Number.isFinite(s.startedAt) && Array.isArray(s.entries) &&
          s.entries.every(function (e) {
            return entry(e) && Array.isArray(e.sets) && e.sets.every(function (set) {
              return set && Number.isFinite(set.weight) && Number.isFinite(set.reps);
            });
          });
      });
  }
  function handleImportFile(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      var data;
      try { data = JSON.parse(reader.result); } catch (e) { toast("That file isn't valid JSON"); return; }
      if (!isValidBackup(data)) {
        toast("That doesn't look like an Iron Log backup"); return;
      }
      openDialog('Import Backup?', "This replaces all current data on this device with the backup file. This can't be undone.", [
        { label: 'Cancel', style: 'secondary' },
        { label: 'Import', style: 'danger', onClick: function () {
          if (data.unit === 'lb' || data.unit === 'lbs') {
            data.sessions.forEach(function (session) {
              session.entries.forEach(function (entry) {
                entry.sets.forEach(function (set) { if (historyUnit(loadMode(entry)) === 'kg') set.weight = shiftWeightToKg(set.weight); });
              });
            });
          }
          clearRest(false);
          state.exercises = data.exercises; state.templates = data.templates; state.sessions = data.sessions; state.activeSessionId = null;
          persistExercises(); persistTemplates(); persistSessions(); persistUiState();
          if (!data.catalogVersion) installCatalog();
          closeSheet();
          showView(state.ui.currentView);
          toast('Backup imported');
        } }
      ]);
    };
    reader.readAsText(file);
  }
  function confirmClearAllData() {
    openDialog('Clear all data?', "This deletes every exercise, workout, and logged session. This can't be undone.", [
      { label: 'Cancel', style: 'secondary' },
      { label: 'Clear Everything', style: 'danger', onClick: function () {
        clearRest(false);
        state.exercises = []; state.templates = []; state.sessions = []; state.activeSessionId = null;
        persistExercises(); persistTemplates(); persistSessions(); persistUiState();
        closeSheet();
        showView('log');
        toast('All data cleared');
      } }
    ]);
  }

  // ---------- global event wiring ----------

  function handleAction(action, el) {
    switch (action) {
      case 'browse-routines': {
        var routines = $('#ready-routines');
        routines.open = true;
        routines.scrollIntoView({ block: 'start' });
        routines.querySelector('summary').focus({ preventScroll: true });
        break;
      }
      case 'choose-load': openLoadPicker(+el.dataset.exIdx); break;
      case 'set-load': {
        var exIdx = +el.dataset.exIdx;
        if (loadMode(getActiveSession().entries[exIdx]) !== el.dataset.mode) changeLoadMode(exIdx, el.dataset.mode);
        closeSheet();
        $('[data-action="choose-load"][data-ex-idx="' + exIdx + '"]').focus({ preventScroll: true });
        break;
      }
      case 'start-template': startSessionFromTemplate(el.dataset.id); break;
      case 'start-empty': startEmptySession(); break;
      case 'finish-session': confirmFinishSession(); break;
      case 'cancel-session': confirmCancelSession(); break;
      case 'add-exercise': openSessionExercisePicker(); break;
      case 'remove-exercise': confirmRemoveExercise(+el.dataset.exIdx); break;
      case 'add-set': addSet(+el.dataset.exIdx); break;
      case 'remove-set': confirmRemoveSet(+el.dataset.exIdx, +el.dataset.setIdx); break;
      case 'dec': stepValue(+el.dataset.exIdx, +el.dataset.setIdx, el.dataset.field, -1); break;
      case 'inc': stepValue(+el.dataset.exIdx, +el.dataset.setIdx, el.dataset.field, 1); break;
      case 'toggle-done': toggleDone(+el.dataset.exIdx, +el.dataset.setIdx); break;
      case 'pick-plate': openPlatePicker(+el.dataset.exIdx, +el.dataset.setIdx); break;
      case 'adjust-plate': {
        var entry = getActiveSession().entries[el.dataset.exIdx];
        var set = entry.sets[el.dataset.setIdx];
        var next = set.weight + Number(el.dataset.delta);
        if (next < 0) { toast('The load is already below that plate size'); break; }
        set.weight = next;
        persistSessions();
        refreshExerciseCard(+el.dataset.exIdx);
        var total = $('.plate-total strong');
        if (total) total.textContent = next + ' kg';
        break;
      }
      case 'skip-rest': clearRest(false); break;
      case 'history-tab': state.ui.historyTab = el.dataset.tab; renderHistory(); break;
      case 'open-session': openSessionDetail(el.dataset.id); break;
      case 'open-exercise-history': openExerciseHistorySheet(el.dataset.id); break;
      case 'delete-session': confirmDeleteSession(el.dataset.id); break;
      case 'exercises-tab': state.ui.exercisesTab = el.dataset.tab; renderExercises(); break;
      case 'add-exercise-lib': openExerciseForm(null); break;
      case 'edit-exercise': openExerciseForm(el.dataset.id); break;
      case 'delete-exercise': confirmDeleteExercise(el.dataset.id); break;
      case 'add-template': openTemplateEditor(null); break;
      case 'edit-template': openTemplateEditor(el.dataset.id); break;
      case 'tpl-add-exercise':
        openExercisePickerSheet(function (ex) {
          draftTemplate.exercises.push({ exerciseId: ex.id, name: ex.name, muscles: (ex.muscles || []).slice(), targetSets: 3, repMin: 8, repMax: 12, restSec: 90 });
          renderTemplateEditorSheet();
        }, renderTemplateEditorSheet);
        break;
      case 'tpl-remove-exercise': draftTemplate.exercises.splice(+el.dataset.idx, 1); renderTemplateEditorSheet(); break;
      case 'tpl-save': saveDraftTemplate(); break;
      case 'tpl-delete': confirmDeleteTemplate(draftTemplate.id); break;
      case 'filter-muscle': {
        var context = el.dataset.context;
        if (context === 'picker') pickerMuscle = el.dataset.muscle;
        else libraryMuscle = el.dataset.muscle;
        el.parentElement.querySelectorAll('button').forEach(function (button) {
          button.setAttribute('aria-pressed', button === el);
        });
        updateExerciseResults(context);
        break;
      }
      case 'pick-exercise': { var picked = getExercise(el.dataset.id); closeSheet(); if (pickerOnPick) pickerOnPick(picked); break; }
      case 'picker-back': pickerOnBack(); break;
      case 'picker-create-new': {
        var onPick = pickerOnPick, onBack = pickerOnBack, query = pickerQuery, muscle = pickerMuscle;
        openExerciseForm(null, onPick, query.trim(), function () { openExercisePickerSheet(onPick, onBack, query, muscle); });
        break;
      }
      case 'exercise-form-save': saveExerciseFormDraft(); break;
      case 'export-data': exportData(); break;
      case 'import-data': document.getElementById('import-file-input').click(); break;
      case 'clear-all-data': confirmClearAllData(); break;
      case 'close-sheet': closeSheet(); break;
    }
  }

  function init() {
    loadState();
    registerServiceWorker();

    document.getElementById('btn-settings').addEventListener('click', openSettingsSheet);
    document.getElementById('tabbar').addEventListener('click', function (e) {
      var b = e.target.closest('.tab-btn');
      if (b) showView(b.dataset.target);
    });
    document.addEventListener('click', function (e) {
      var el = e.target.closest('[data-action]');
      if (!el) return;
      handleAction(el.dataset.action, el);
    });
    document.addEventListener('input', function (e) {
      var t = e.target;
      if (t.matches('[data-exercise-search]')) {
        var context = t.dataset.exerciseSearch;
        if (context === 'picker') pickerQuery = t.value;
        else libraryQuery = t.value;
        updateExerciseResults(context);
      } else if (t.matches('[data-role="num-input"]')) {
        var exIdx = +t.dataset.exIdx, setIdx = +t.dataset.setIdx, field = t.dataset.field;
        var session = getActiveSession();
        if (!session) return;
        var val = Number.isFinite(t.valueAsNumber) ? clamp0(t.valueAsNumber) : 0;
        var mode = loadMode(session.entries[exIdx]);
        if (field === 'reps' || mode === 'stack') val = Math.floor(val);
        if (field === 'weight' && mode === 'plates') val = Math.round(val / PLATES[0]) * PLATES[0];
        session.entries[exIdx].sets[setIdx][field] = val;
        persistSessions();
      } else if (t.matches && t.matches('[data-tpl-field]')) {
        var idx = +t.dataset.idx, field2 = t.dataset.tplField;
        var val2 = parseInt(t.value, 10);
        if (isNaN(val2) || val2 < 0) val2 = 0;
        draftTemplate.exercises[idx][field2] = val2;
      }
    });
    document.addEventListener('change', function (e) {
      var input = e.target;
      if (input.id === 'import-file-input') handleImportFile(input.files[0]);
      if (input.matches('[data-db-weight]')) {
        getActiveSession().entries[input.dataset.exIdx].sets[input.dataset.setIdx].weight = Number(input.value);
        persistSessions();
      }
      if (input.matches('[data-role="num-input"]')) {
        var session = getActiveSession();
        if (!session) return;
        var set = session.entries[input.dataset.exIdx].sets[input.dataset.setIdx];
        input.value = set[input.dataset.field] || '';
      }
    });

    showView(state.ui.currentView || 'log');
  }

  function registerServiceWorker() {
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('sw.js').catch(function () {});
      });
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
