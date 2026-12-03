import {
  MODE_META,
  CHALLENGE_STAGES,
  DIFFICULTY_LABELS,
  generatePuzzle,
  puzzleToSpec,
  conflictSet,
  legalNotes,
  hintStep,
  wrongCells,
  matchesSolution,
  shanghaiDateKey,
  dailyDifficulty,
  rc,
  isDiagonalCell,
} from "./engine.js";

const STORE_KEY = "shudu-lianxi-v1";
const HINTS = { easy: 5, medium: 3, hard: 2, expert: 1 };
const root = document.getElementById("app");

const defaultSettings = {
  showConflicts: true,
  highlightSame: true,
  highlightPeers: true,
  autoPencil: true,
};

function loadStore() {
  const base = {
    theme: null,
    settings: { ...defaultSettings },
    records: {},
    daily: { streak: 0, lastDate: "" },
    challengeBest: null,
  };
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) || "null");
    if (!raw || typeof raw !== "object") return base;
    return {
      ...base,
      ...raw,
      settings: { ...defaultSettings, ...(raw.settings || {}) },
      records: raw.records || {},
      daily: { ...base.daily, ...(raw.daily || {}) },
    };
  } catch {
    return base;
  }
}

function saveStore() {
  localStorage.setItem(STORE_KEY, JSON.stringify(store));
}

const store = loadStore();

function syncCtx() {
  return {
    app: "sudoku",
    getLocal: () => ({
      records: store.records,
      daily: store.daily,
      challengeBest: store.challengeBest,
    }),
    applyMerged: (payload) => {
      if (!payload || typeof payload !== "object") return;
      if (payload.records && typeof payload.records === "object") store.records = payload.records;
      if (payload.daily && typeof payload.daily === "object") store.daily = payload.daily;
      if ("challengeBest" in payload) store.challengeBest = payload.challengeBest;
      saveStore();
    },
    onChange: () => {
      if (state.view !== "play") render();
    },
    onStatus: (msg, kind) => {
      if (kind === "error") setToast(msg);
    },
  };
}

function hookSyncUi() {
  if (typeof LianxiSync === "undefined") return;
  const mountEl = root.querySelector("[data-sync-mount]");
  if (mountEl) LianxiSync.mount(mountEl, syncCtx());
}

function requestSync() {
  if (typeof LianxiSync === "undefined") return;
  const ctx = syncCtx();
  LianxiSync.scheduleSync("sudoku", ctx.getLocal, ctx.applyMerged);
}

function syncButton() {
  return `<button class="btn btn-ghost" type="button" data-act="sync-open">同步</button>`;
}

function preferredTheme() {
  if (store.theme === "light" || store.theme === "dark") return store.theme;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function applyTheme() {
  const theme = preferredTheme();
  document.documentElement.dataset.theme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", theme === "dark" ? "#12151a" : "#f3efe6");
}

applyTheme();

const state = {
  view: "home",
  setupMode: "classic",
  difficulty: "medium",
  mistakeLimit: 0,
  timeLimitMin: 10,
  game: null,
  menuOpen: false,
  toast: "",
  toastAt: 0,
};

let timerId = 0;

function iconSun() {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M3 12h2M19 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4"/></svg>`;
}
function iconMoon() {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M19 14.5A7.5 7.5 0 1 1 9.5 5 6 6 0 0 0 19 14.5z"/></svg>`;
}
function iconPause() {
  return `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>`;
}
function iconPlay() {
  return `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5l12 7-12 7V5z"/></svg>`;
}
function iconMore() {
  return `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="6" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="18" cy="12" r="1.6"/></svg>`;
}

function formatTime(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(s / 60);
  const h = Math.floor(m / 60);
  const mm = String(m % 60).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${m}:${ss}`;
}

function nowElapsed(game) {
  if (!game) return 0;
  if (game.paused || game.status !== "playing") return game.elapsedMs;
  return game.elapsedMs + (Date.now() - game.startedAt);
}

function remainingTime(game) {
  if (!game?.timeLimitMs) return null;
  return game.timeLimitMs - nowElapsed(game);
}

function recordKey(mode, difficulty) {
  if (mode === "challenge") return "challenge-run";
  return `${mode}-${difficulty}`;
}

function saveRecord(game, extra = {}) {
  const key = game.mode === "daily" ? `daily-${game.dateKey}` : recordKey(game.mode, game.difficulty);
  const rec = store.records[key] || { wins: 0, plays: 0, bestTime: null };
  if (game.status === "won") {
    rec.wins += 1;
    const t = nowElapsed(game);
    if (rec.bestTime == null || t < rec.bestTime) rec.bestTime = t;
    rec.lastTime = t;
  }
  rec.lastAt = new Date().toISOString();
  store.records[key] = { ...rec, ...extra };
  if (game.mode === "daily" && game.status === "won") {
    const today = game.dateKey;
    if (store.daily.lastDate === prevShanghaiDate(today)) store.daily.streak += 1;
    else if (store.daily.lastDate !== today) store.daily.streak = 1;
    store.daily.lastDate = today;
  }
  if (game.mode === "challenge" && game.status === "won" && game.challengeStage >= CHALLENGE_STAGES.length - 1) {
    const total = game.challengeElapsed + nowElapsed(game);
    if (!store.challengeBest || total < store.challengeBest.totalTime) {
      store.challengeBest = { totalTime: total, at: new Date().toISOString() };
    }
  }
  saveStore();
  requestSync();
}

function prevShanghaiDate(key) {
  const [y, m, d] = key.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() - 1);
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

function bumpPlaysOnStart(game) {
  if (game.mode === "challenge" && game.challengeStage > 0) return;
  const key = game.mode === "daily" ? `daily-${game.dateKey}` : recordKey(game.mode, game.difficulty);
  const rec = store.records[key] || { wins: 0, plays: 0, bestTime: null };
  rec.plays += 1;
  rec.lastAt = new Date().toISOString();
  store.records[key] = rec;
  saveStore();
  requestSync();
}

function setToast(text) {
  state.toast = text;
  state.toastAt = Date.now();
  renderHud();
}

function createGameFromPuzzle(puzzle, opts) {
  const spec = puzzleToSpec(puzzle);
  const notes = new Int16Array(puzzle.givens.length);
  return {
    puzzle,
    spec,
    grid: puzzle.givens.slice(),
    notes,
    selected: -1,
    noteMode: false,
    history: [],
    future: [],
    startedAt: Date.now(),
    elapsedMs: 0,
    paused: false,
    mistakes: opts.mistakes || 0,
    maxMistakes: opts.maxMistakes || 0,
    hintsLeft: opts.hintsLeft ?? HINTS[puzzle.difficulty] ?? 3,
    status: "playing",
    mode: opts.mode,
    difficulty: puzzle.difficulty,
    dateKey: opts.dateKey || null,
    challengeStage: opts.challengeStage ?? null,
    challengeElapsed: opts.challengeElapsed || 0,
    challengeMistakes: opts.challengeMistakes || 0,
    timeLimitMs: opts.timeLimitMs || 0,
    checkedWrong: [],
    seed: puzzle.seed,
  };
}

function buildPuzzle(mode, difficulty, seed) {
  if (mode === "daily") {
    const dateKey = shanghaiDateKey();
    const diff = dailyDifficulty();
    const p = generatePuzzle({ mode: "classic", difficulty: diff, seed: `daily-${dateKey}` });
    p.mode = "daily";
    p.difficulty = diff;
    return p;
  }
  if (mode === "survival" || mode === "timed") {
    const p = generatePuzzle({ mode: "classic", difficulty, seed });
    p.mode = mode;
    return p;
  }
  if (mode === "challenge") {
    const stage = CHALLENGE_STAGES[difficulty] || CHALLENGE_STAGES[0];
    const p = generatePuzzle({ mode: stage.mode, difficulty: stage.difficulty, seed });
    p.mode = "challenge";
    p.difficulty = stage.difficulty;
    return p;
  }
  return generatePuzzle({ mode, difficulty, seed });
}

function startGame(opts) {
  state.view = "play";
  state.menuOpen = false;
  state.toast = "正在出题…";
  state.game = {
    status: "generating",
    mode: opts.mode,
    difficulty: opts.difficulty,
    paused: false,
    elapsedMs: 0,
    startedAt: Date.now(),
    maxMistakes: opts.maxMistakes || 0,
    mistakes: 0,
    hintsLeft: 0,
    timeLimitMs: opts.timeLimitMs || 0,
    challengeStage: opts.challengeStage ?? null,
    challengeElapsed: opts.challengeElapsed || 0,
    challengeMistakes: opts.challengeMistakes || 0,
    dateKey: opts.dateKey || null,
    grid: new Int8Array(81),
    notes: new Int16Array(81),
    selected: -1,
    puzzle: { size: 9, boxW: 3, boxH: 3, givens: new Int8Array(81), solution: new Int8Array(81) },
    spec: null,
  };
  render();
  requestAnimationFrame(() => {
    try {
      const seed = opts.seed || `${opts.mode}-${opts.difficulty}-${Date.now()}`;
      const genArg = opts.mode === "challenge" ? opts.challengeStage : opts.difficulty;
      const puzzle = buildPuzzle(opts.mode, genArg, seed);
      const game = createGameFromPuzzle(puzzle, {
        ...opts,
        hintsLeft: opts.hintsLeft ?? HINTS[puzzle.difficulty] ?? 3,
      });
      state.game = game;
      state.toast = game.mode === "daily" ? `今日题目 · ${DIFFICULTY_LABELS[game.difficulty]}` : "点选格子后填入数字";
      bumpPlaysOnStart(game);
      render();
      startTimer();
    } catch (err) {
      console.error(err);
      state.toast = "出题失败，请返回重试。";
      state.game = null;
      state.view = "setup";
      render();
    }
  });
}

function startTimer() {
  clearInterval(timerId);
  timerId = setInterval(() => {
    const game = state.game;
    if (!game || game.status !== "playing" || game.paused) return;
    if (game.timeLimitMs && remainingTime(game) <= 0) {
      loseGame("时间到，本局结束。");
      return;
    }
    renderTimer();
  }, 250);
}

function pauseGame() {
  const game = state.game;
  if (!game || game.status !== "playing") return;
  game.elapsedMs = nowElapsed(game);
  game.paused = true;
  game.startedAt = Date.now();
  render();
}

function resumeGame() {
  const game = state.game;
  if (!game || game.status !== "playing") return;
  game.paused = false;
  game.startedAt = Date.now();
  render();
  startTimer();
}

function pushHist(game, rec) {
  game.history.push(rec);
  if (game.history.length > 200) game.history.shift();
  game.future.length = 0;
}

function applyChange(game, index, value, notesAt, fromHint = false) {
  const prevValue = game.grid[index];
  const prevNotes = game.notes[index];
  if (game.puzzle.givens[index]) return;
  const rec = { index, prevValue, prevNotes, value, notesAt: notesAt ?? game.notes[index], also: [] };
  game.grid[index] = value;
  if (value) game.notes[index] = 0;
  else game.notes[index] = notesAt ?? 0;
  if (value && store.settings.autoPencil) {
    const bit = 1 << (value - 1);
    for (const j of game.spec.peers[index]) {
      if (game.notes[j] & bit) {
        rec.also.push({ index: j, prevNotes: game.notes[j] });
        game.notes[j] &= ~bit;
      }
    }
  }
  if (!fromHint) pushHist(game, rec);
  else {
    rec.fromHint = true;
    pushHist(game, rec);
  }
}

function undo(game) {
  const rec = game.history.pop();
  if (!rec) return;
  game.grid[rec.index] = rec.prevValue;
  game.notes[rec.index] = rec.prevNotes;
  for (const a of rec.also || []) game.notes[a.index] = a.prevNotes;
  game.future.push(rec);
  game.checkedWrong = [];
  renderBoard();
  renderKeypad();
}

function redo(game) {
  const rec = game.future.pop();
  if (!rec) return;
  game.grid[rec.index] = rec.value;
  game.notes[rec.index] = rec.value ? 0 : rec.notesAt;
  if (rec.value && store.settings.autoPencil) {
    const bit = 1 << (rec.value - 1);
    for (const j of game.spec.peers[rec.index]) {
      if (game.notes[j] & bit) game.notes[j] &= ~bit;
    }
  }
  game.history.push(rec);
  game.checkedWrong = [];
  renderBoard();
  renderKeypad();
}

function placeNumber(game, value) {
  if (game.status !== "playing" || game.paused) return;
  const i = game.selected;
  if (i < 0 || game.puzzle.givens[i]) {
    if (i < 0) setToast("请先点选一个空格");
    return;
  }
  if (game.noteMode) {
    if (game.grid[i]) return;
    const bit = 1 << (value - 1);
    const prev = game.notes[i];
    const next = prev ^ bit;
    pushHist(game, { index: i, prevValue: 0, prevNotes: prev, value: 0, notesAt: next, also: [] });
    game.notes[i] = next;
    renderBoard();
    return;
  }
  if (game.grid[i] === value) {
    applyChange(game, i, 0, 0);
    renderBoard();
    renderKeypad();
    return;
  }
  applyChange(game, i, value, 0);
  if (value !== game.puzzle.solution[i]) {
    game.mistakes += 1;
    setToast(`这一格不是 ${value}`);
    if (game.maxMistakes && game.mistakes >= game.maxMistakes) {
      renderBoard();
      loseGame(`填错已达 ${game.maxMistakes} 次，本局结束。`);
      return;
    }
  } else {
    state.toast = "";
  }
  game.checkedWrong = [];
  renderBoard();
  renderHud();
  renderKeypad();
  if (matchesSolution(game.grid, game.puzzle.solution)) winGame();
}

function eraseCell(game) {
  if (game.status !== "playing" || game.paused) return;
  const i = game.selected;
  if (i < 0 || game.puzzle.givens[i]) return;
  if (!game.grid[i] && !game.notes[i]) return;
  applyChange(game, i, 0, 0);
  game.checkedWrong = [];
  renderBoard();
  renderKeypad();
}

function fillNotes(game, clearOnly = false) {
  if (game.status !== "playing" || game.paused) return;
  const next = clearOnly ? new Int16Array(game.grid.length) : Int16Array.from(legalNotes(game.spec, game.grid));
  pushHist(game, { type: "notesAll", prevNotes: Array.from(game.notes), nextNotes: Array.from(next) });
  game.notes = next;
  setToast(clearOnly ? "已清空候选数" : "已填入当前合法候选数");
  renderBoard();
}

function undoSpecial(game) {
  const rec = game.history[game.history.length - 1];
  if (rec?.type === "notesAll") {
    game.history.pop();
    game.notes = Int16Array.from(rec.prevNotes);
    game.future.push(rec);
    renderBoard();
    return;
  }
  undo(game);
}

function redoSpecial(game) {
  const rec = game.future[game.future.length - 1];
  if (rec?.type === "notesAll") {
    game.future.pop();
    game.notes = Int16Array.from(rec.nextNotes);
    game.history.push(rec);
    renderBoard();
    return;
  }
  redo(game);
}

function useHint(game) {
  if (game.status !== "playing" || game.paused) return;
  if (game.hintsLeft <= 0) {
    setToast("本局提示次数已用完");
    return;
  }
  let step = null;
  const sel = game.selected;
  if (sel >= 0 && !game.grid[sel] && !game.puzzle.givens[sel]) {
    step = { type: "reveal", index: sel, value: game.puzzle.solution[sel], reason: "填入选中格的正确数字" };
  } else {
    step = hintStep(game.spec, game.grid, game.puzzle.solution);
  }
  if (!step) {
    setToast("没有可提示的空格");
    return;
  }
  game.hintsLeft -= 1;
  game.selected = step.index;
  applyChange(game, step.index, step.value, 0, true);
  const { r, c } = rc(game.spec, step.index);
  setToast(`提示：第 ${r + 1} 行第 ${c + 1} 列是 ${step.value}（${step.reason}）`);
  game.checkedWrong = [];
  render();
  if (matchesSolution(game.grid, game.puzzle.solution)) winGame();
}

function checkBoard(game) {
  if (game.status !== "playing" || game.paused) return;
  const bad = wrongCells(game.grid, game.puzzle.solution);
  game.checkedWrong = bad;
  if (!bad.length) setToast("目前填入的数字都正确");
  else setToast(`检查到 ${bad.length} 处与解答不符`);
  renderBoard();
  renderHud();
}

function winGame() {
  const game = state.game;
  if (!game || game.status !== "playing") return;
  game.elapsedMs = nowElapsed(game);
  if (game.mode === "challenge" && game.challengeStage < CHALLENGE_STAGES.length - 1) {
    game.status = "stage";
    render();
    return;
  }
  game.status = "won";
  saveRecord(game);
  render();
}

function continueChallenge() {
  const game = state.game;
  if (!game) return;
  const next = game.challengeStage + 1;
  startGame({
    mode: "challenge",
    difficulty: "medium",
    challengeStage: next,
    challengeElapsed: game.challengeElapsed + game.elapsedMs,
    challengeMistakes: game.challengeMistakes + game.mistakes,
    maxMistakes: game.maxMistakes,
    hintsLeft: HINTS[CHALLENGE_STAGES[next].difficulty] ?? 2,
    seed: `challenge-${Date.now()}-s${next}`,
  });
}

function loseGame(reason) {
  const game = state.game;
  if (!game || (game.status !== "playing" && game.status !== "generating")) return;
  game.elapsedMs = nowElapsed(game);
  game.paused = true;
  game.status = "lost";
  game.loseReason = reason;
  saveRecord(game);
  render();
}

function retryGame() {
  const game = state.game;
  if (!game?.puzzle) return;
  const fresh = createGameFromPuzzle(game.puzzle, {
    mode: game.mode,
    maxMistakes: game.maxMistakes,
    hintsLeft: HINTS[game.difficulty] ?? 3,
    dateKey: game.dateKey,
    challengeStage: game.challengeStage,
    challengeElapsed: game.challengeElapsed,
    challengeMistakes: game.challengeMistakes,
    timeLimitMs: game.timeLimitMs,
  });
  state.game = fresh;
  state.menuOpen = false;
  state.toast = "已重试本局";
  render();
  startTimer();
}

function newSameSettings() {
  const game = state.game;
  if (!game) return;
  startGame({
    mode: game.mode,
    difficulty: game.difficulty,
    maxMistakes: game.maxMistakes,
    timeLimitMs: game.timeLimitMs,
    dateKey: game.mode === "daily" ? shanghaiDateKey() : null,
    challengeStage: game.mode === "challenge" ? 0 : null,
    challengeElapsed: 0,
    challengeMistakes: 0,
  });
}

function occupiedCount(game, value) {
  let n = 0;
  for (let i = 0; i < game.grid.length; i++) if (game.grid[i] === value) n += 1;
  return n;
}

function cageEdgeFlags(puzzle, i) {
  if (!puzzle.cages) return "";
  const n = puzzle.size;
  const cage = puzzle.cages.find((c) => c.cells.includes(i));
  if (!cage) return "";
  const set = new Set(cage.cells);
  const { r, c } = { r: Math.floor(i / n), c: i % n };
  let cls = "has-cage";
  if (r === 0 || !set.has(i - n)) cls += " cage-t";
  if (c === n - 1 || !set.has(i + 1)) cls += " cage-r";
  if (r === n - 1 || !set.has(i + n)) cls += " cage-b";
  if (c === 0 || !set.has(i - 1)) cls += " cage-l";
  if (i === Math.min(...cage.cells)) cls += " cage-head";
  return cls;
}

function boxEdgeFlags(puzzle, i) {
  const n = puzzle.size;
  const { r, c } = { r: Math.floor(i / n), c: i % n };
  let cls = "";
  if ((c + 1) % puzzle.boxW === 0 && c !== n - 1) cls += " box-right";
  if ((r + 1) % puzzle.boxH === 0 && r !== n - 1) cls += " box-bottom";
  return cls;
}

function cellLabel(game, i) {
  const n = game.puzzle.size;
  const r = Math.floor(i / n) + 1;
  const c = (i % n) + 1;
  const v = game.grid[i];
  const given = game.puzzle.givens[i] ? "给定" : "填入";
  const parity = game.puzzle.parities?.[i] === "odd" ? "，奇数格" : game.puzzle.parities?.[i] === "even" ? "，偶数格" : "";
  if (v) return `第${r}行第${c}列，${given} ${v}${parity}`;
  return `第${r}行第${c}列，空格${parity}`;
}


function renderSisterNav() {
  const sites = [
    { id: "schulte", name: "舒尔特练习室", href: "https://schulte-lianxi.pages.dev/" },
    { id: "sudoku", name: "数独练习室", href: "https://shudu-lianxi.pages.dev/" },
    { id: "guandan", name: "掼蛋学堂", href: "https://guandan-xuetang.pages.dev/" }
  ];
  const items = sites.map((site) => {
    if (site.id === "sudoku") {
      return `<span class="sister-nav-item is-current" aria-current="page">${site.name}</span>`;
    }
    return `<a class="sister-nav-item" href="${site.href}" rel="noopener">${site.name}</a>`;
  }).join("");
  return `<nav class="sister-nav" aria-label="练习站"><span class="sister-nav-label">练习站</span><span class="sister-nav-items">${items}</span></nav>`;
}

function renderHome() {
  const dateKey = shanghaiDateKey();
  const dailyDiff = dailyDifficulty();
  const dailyRec = store.records[`daily-${dateKey}`];
  const done = dailyRec && dailyRec.wins > 0;
  const modes = ["classic", "mini4", "mini6", "diagonal", "killer", "oddEven", "challenge", "timed", "survival"];
  return `
    <div class="shell">
      <header class="topbar">
        <div class="brand">
          <img class="brand-mark" src="./assets/favicon.svg" alt="">
          <div>
            <p class="eyebrow">练习室</p>
            <h1>数独练习室</h1>
          </div>
        </div>
        <div class="top-actions">
          <button class="btn btn-ghost" type="button" data-act="scores">成绩</button>
          ${syncButton()}
          <button class="icon-btn" type="button" data-act="theme" aria-label="切换主题">${preferredTheme() === "dark" ? iconSun() : iconMoon()}</button>
        </div>
      </header>
      ${renderSisterNav()}
      <p class="lede">先选玩法和难度，再进入棋盘。题面都在本地生成，并经求解器校验为唯一解。这是练习工具，用来熟悉规则和玩法，不承诺提高智力或学习成绩。</p>
      <button class="daily-card" type="button" data-act="daily">
        <p class="eyebrow">北京时间 ${dateKey}</p>
        <h2>每日一题</h2>
        <p>今天是「${DIFFICULTY_LABELS[dailyDiff]}」经典 9×9，全天同一道题。</p>
        <div class="daily-meta">
          <span class="pill">${done ? "今日已完成" : "尚未完成"}</span>
          <span class="pill">连续 ${store.daily.streak || 0} 天</span>
        </div>
      </button>
      <h2 class="section-title">玩法</h2>
      <div class="grid-modes">
        ${modes.map((id) => {
          const m = MODE_META[id];
          return `<button class="mode-card" type="button" data-act="setup" data-mode="${id}">
            <h2>${m.name}</h2>
            <p>${m.blurb}</p>
          </button>`;
        }).join("")}
      </div>
      <p class="note">成绩默认保存在这台设备的浏览器里。也可以生成同步码，在其他设备或舒尔特、掼蛋学堂站点输入同一组码后同步。</p>
      <div data-sync-mount></div>
      <footer class="site-footer">${renderSisterNav()}</footer>
    </div>`;
}

function difficultiesFor(mode) {
  if (mode === "mini4") return ["easy", "medium", "hard"];
  if (mode === "mini6") return ["easy", "medium", "hard"];
  return ["easy", "medium", "hard", "expert"];
}

function renderSetup() {
  const mode = state.setupMode;
  const meta = MODE_META[mode];
  const diffs = difficultiesFor(mode === "survival" || mode === "timed" ? "classic" : mode);
  const showDiff = mode !== "challenge";
  const showTime = mode === "timed";
  const mistakeFixed = mode === "survival";
  const mistakeDefault = mistakeFixed ? (state.mistakeLimit || 3) : state.mistakeLimit;
  return `
    <div class="shell">
      <header class="topbar">
        <div class="brand">
          <button class="btn btn-ghost" type="button" data-act="home">返回</button>
          <div>
            <p class="eyebrow">选择设置</p>
            <h1>${meta.name}</h1>
          </div>
        </div>
        <div class="top-actions">
          ${syncButton()}
          <button class="icon-btn" type="button" data-act="theme" aria-label="切换主题">${preferredTheme() === "dark" ? iconSun() : iconMoon()}</button>
        </div>
      </header>
      ${renderSisterNav()}
      <div class="panel">
        <p>${meta.blurb}${mode === "challenge" ? `共 ${CHALLENGE_STAGES.length} 关，失误累计计算。` : ""}</p>
        ${showDiff ? `
          <div class="field">
            <span class="field-label">难度</span>
            <div class="choice-row">
              ${diffs.map((d) => `<button class="chip ${state.difficulty === d ? "is-on" : ""}" type="button" data-act="diff" data-v="${d}">${DIFFICULTY_LABELS[d]}</button>`).join("")}
            </div>
          </div>` : ""}
        ${showTime ? `
          <div class="field">
            <span class="field-label">时限</span>
            <div class="choice-row">
              ${[5, 10, 15].map((m) => `<button class="chip ${state.timeLimitMin === m ? "is-on" : ""}" type="button" data-act="tmin" data-v="${m}">${m} 分钟</button>`).join("")}
            </div>
          </div>` : ""}
        <div class="field">
          <span class="field-label">${mistakeFixed ? "允许失误次数" : "失误限制（可选）"}</span>
          <div class="choice-row">
            ${(!mistakeFixed ? `<button class="chip ${mistakeDefault === 0 ? "is-on" : ""}" type="button" data-act="mist" data-v="0">不限制</button>` : "")}
            ${[3, 5].map((n) => `<button class="chip ${mistakeDefault === n ? "is-on" : ""}" type="button" data-act="mist" data-v="${n}">${n} 次</button>`).join("")}
          </div>
        </div>
        <div class="settings-list">
          <button class="btn toggle" type="button" data-act="toggle" data-k="showConflicts" aria-pressed="${store.settings.showConflicts}">
            <span>冲突提示</span><span>${store.settings.showConflicts ? "开" : "关"}</span>
          </button>
          <button class="btn toggle" type="button" data-act="toggle" data-k="highlightSame" aria-pressed="${store.settings.highlightSame}">
            <span>高亮相同数字</span><span>${store.settings.highlightSame ? "开" : "关"}</span>
          </button>
          <button class="btn toggle" type="button" data-act="toggle" data-k="highlightPeers" aria-pressed="${store.settings.highlightPeers}">
            <span>高亮同行同列同宫</span><span>${store.settings.highlightPeers ? "开" : "关"}</span>
          </button>
          <button class="btn toggle" type="button" data-act="toggle" data-k="autoPencil" aria-pressed="${store.settings.autoPencil}">
            <span>填数后自动删候选</span><span>${store.settings.autoPencil ? "开" : "关"}</span>
          </button>
        </div>
        <div class="setup-actions">
          <button class="btn" type="button" data-act="home">返回</button>
          <button class="btn btn-primary" type="button" data-act="begin">开始练习</button>
        </div>
      </div>
      <div data-sync-mount></div>
      <footer class="site-footer">${renderSisterNav()}</footer>
    </div>`;
}

function renderScores() {
  const entries = Object.entries(store.records).sort((a, b) => (b[1].lastAt || "").localeCompare(a[1].lastAt || ""));
  const rows = entries.length
    ? entries.map(([key, rec]) => {
        const label = key.startsWith("daily-")
          ? `每日一题 ${key.slice(6)}`
          : key.replace(/^(\w+)-(\w+)$/, (_, m, d) => `${MODE_META[m]?.name || m} · ${DIFFICULTY_LABELS[d] || d}`);
        return `<article class="score-card">
          <h2>${label}</h2>
          <dl>
            <dt>完成</dt><dd>${rec.wins || 0} / ${rec.plays || 0} 局</dd>
            <dt>最好成绩</dt><dd>${rec.bestTime != null ? formatTime(rec.bestTime) : "暂无"}</dd>
          </dl>
        </article>`;
      }).join("")
    : `<p class="lede">还没有成绩。完成一局后会记在这里。</p>`;
  return `
    <div class="shell">
      <header class="topbar">
        <div class="brand">
          <button class="btn btn-ghost" type="button" data-act="home">返回</button>
          <div>
            <p class="eyebrow">本机记录</p>
            <h1>成绩</h1>
          </div>
        </div>
        <div class="top-actions">
          ${syncButton()}
          <button class="icon-btn" type="button" data-act="theme" aria-label="切换主题">${preferredTheme() === "dark" ? iconSun() : iconMoon()}</button>
        </div>
      </header>
      ${renderSisterNav()}
      ${store.challengeBest ? `<article class="score-card"><h2>闯关通关最好成绩</h2><dl><dt>总用时</dt><dd>${formatTime(store.challengeBest.totalTime)}</dd></dl></article>` : ""}
      <p class="lede">连续完成每日一题：${store.daily.streak || 0} 天。绑定同步码后，可在其他设备上继续累计。</p>
      <div class="score-list">${rows}</div>
      <div data-sync-mount></div>
      <footer class="site-footer">${renderSisterNav()}</footer>
    </div>`;
}

function overlayHtml(game) {
  if (!game) return "";
  if (game.status === "generating") {
    return `<div class="overlay" role="status"><div class="overlay-card"><h2>正在出题</h2><p>正在生成并校验唯一解，请稍候。</p></div></div>`;
  }
  if (game.paused && game.status === "playing") {
    return `<div class="overlay"><div class="overlay-card"><h2>已暂停</h2><p>计时已停止，棋盘已遮住。</p><button class="btn btn-primary" type="button" data-act="resume">继续</button></div></div>`;
  }
  if (game.status === "stage") {
    const next = CHALLENGE_STAGES[game.challengeStage + 1];
    return `<div class="overlay"><div class="overlay-card">
      <h2>${CHALLENGE_STAGES[game.challengeStage].label} 完成</h2>
      <p>本关用时 ${formatTime(game.elapsedMs)}，累计失误 ${game.challengeMistakes + game.mistakes} 次。</p>
      <p>下一关：${next.label}</p>
      <div class="btn-row" style="justify-content:center">
        <button class="btn btn-primary" type="button" data-act="next-stage">进入下一关</button>
      </div>
    </div></div>`;
  }
  if (game.status === "won") {
    const total = game.mode === "challenge" ? game.challengeElapsed + game.elapsedMs : game.elapsedMs;
    return `<div class="overlay"><div class="overlay-card">
      <h2>完成本局</h2>
      <p>用时 ${formatTime(total)}，失误 ${game.mistakes} 次，提示用了 ${(HINTS[game.difficulty] ?? 3) - game.hintsLeft} 次。</p>
      <div class="btn-row" style="justify-content:center">
        <button class="btn btn-primary" type="button" data-act="again">再来一局</button>
        <button class="btn" type="button" data-act="home">返回</button>
      </div>
    </div></div>`;
  }
  if (game.status === "lost") {
    return `<div class="overlay"><div class="overlay-card">
      <h2>本局结束</h2>
      <p>${game.loseReason || "没有完成这一局。"}</p>
      <div class="btn-row" style="justify-content:center">
        <button class="btn btn-primary" type="button" data-act="retry">重试本局</button>
        <button class="btn" type="button" data-act="again">新开一局</button>
        <button class="btn" type="button" data-act="home">返回</button>
      </div>
    </div></div>`;
  }
  return "";
}

function renderPlay() {
  const game = state.game;
  const p = game.puzzle;
  const n = p.size;
  const title = game.mode === "challenge"
    ? CHALLENGE_STAGES[game.challengeStage].label
    : game.mode === "daily"
      ? `每日一题 · ${game.dateKey || shanghaiDateKey()}`
      : MODE_META[game.mode]?.name || "数独";
  const sub = game.mode === "challenge"
    ? `累计 ${formatTime(game.challengeElapsed)} · ${DIFFICULTY_LABELS[game.difficulty]}`
    : `${DIFFICULTY_LABELS[game.difficulty] || ""}${game.timeLimitMs ? " · 限时" : ""}`;
  const timer = game.timeLimitMs ? formatTime(Math.max(0, remainingTime(game) ?? 0)) : formatTime(nowElapsed(game));
  const mistakes = game.maxMistakes ? `${game.mistakes}/${game.maxMistakes}` : String(game.mistakes || 0);
  const tools = [
    ["undo", "撤销", "↩"],
    ["redo", "重做", "↪"],
    ["notes", "笔记", "✎"],
    ["erase", "擦除", "⌫"],
    ["hint", "提示", "💡"],
    ["check", "检查", "✓"],
  ];
  const keys = Array.from({ length: n }, (_, i) => i + 1);
  return `
    <div class="play-screen">
      <header class="play-top">
        <button class="btn btn-ghost" type="button" data-act="leave">返回</button>
        <div class="play-title-wrap">
          <h1 class="play-title">${title}</h1>
          <p class="play-sub">${sub}</p>
        </div>
        <div class="timer" data-role="timer" aria-live="off">${timer}</div>
        <button class="icon-btn" type="button" data-act="${game.paused ? "resume" : "pause"}" aria-label="${game.paused ? "继续" : "暂停"}">${game.paused ? iconPlay() : iconPause()}</button>
        <button class="icon-btn" type="button" data-act="menu" aria-label="更多">${iconMore()}</button>
      </header>
      <div class="play-status">
        <span class="stat ${game.maxMistakes && game.mistakes >= game.maxMistakes - 1 ? "bad" : ""}">失误 ${mistakes}</span>
        <span class="stat">提示 ${game.hintsLeft ?? 0}</span>
        <span class="toast" data-role="toast">${state.toast || ""}</span>
      </div>
      <div class="board-wrap">
        <div class="board" data-size="${n}" style="--n:${n}" role="grid" aria-label="数独棋盘"></div>
        ${overlayHtml(game)}
      </div>
      <div class="play-side">
        <div class="tools" role="toolbar" aria-label="棋盘操作">
          ${tools.map(([id, name, ico]) => `<button class="tool ${id === "notes" && game.noteMode ? "is-on" : ""}" type="button" data-act="${id}" aria-pressed="${id === "notes" ? game.noteMode : undefined}">
            <span class="tool-ico" aria-hidden="true">${ico}</span>${name}
          </button>`).join("")}
        </div>
        <div class="keypad" role="group" aria-label="数字键盘" data-role="keypad"></div>
      </div>
    </div>
    ${state.menuOpen ? `
      <div class="menu-sheet" data-act="menu-dismiss">
        <div class="sheet" role="dialog" aria-label="对局菜单">
          <button class="btn" type="button" data-act="retry">重试本局</button>
          <button class="btn" type="button" data-act="again">新开一局</button>
          <button class="btn" type="button" data-act="fill-notes">一键填充候选</button>
          <button class="btn" type="button" data-act="clear-notes">清空候选</button>
          <button class="btn" type="button" data-act="toggle" data-k="showConflicts" aria-pressed="${store.settings.showConflicts}">冲突提示：${store.settings.showConflicts ? "开" : "关"}</button>
          <button class="btn" type="button" data-act="theme">切换主题</button>
          <button class="btn" type="button" data-act="leave">返回首页</button>
          <button class="btn btn-primary" type="button" data-act="menu">关闭</button>
        </div>
      </div>` : ""}
  `;
}

function renderKeypad() {
  const node = root.querySelector('[data-role="keypad"]');
  const game = state.game;
  if (!node || !game?.puzzle) return;
  const n = game.puzzle.size;
  const selectedVal = game.selected >= 0 ? game.grid[game.selected] : 0;
  node.innerHTML = Array.from({ length: n }, (_, i) => {
    const v = i + 1;
    const done = occupiedCount(game, v) >= n;
    return `<button class="key ${done ? "is-done" : ""} ${selectedVal === v ? "is-on" : ""}" type="button" data-act="num" data-v="${v}">${v}</button>`;
  }).join("");
}

function renderTimer() {
  const node = root.querySelector('[data-role="timer"]');
  const game = state.game;
  if (!node || !game) return;
  node.textContent = game.timeLimitMs ? formatTime(Math.max(0, remainingTime(game) ?? 0)) : formatTime(nowElapsed(game));
}

function renderHud() {
  const toast = root.querySelector('[data-role="toast"]');
  if (toast) toast.textContent = state.toast || "";
  const game = state.game;
  if (!game) return;
  const stats = root.querySelectorAll(".play-status .stat");
  if (stats[0]) stats[0].textContent = `失误 ${game.maxMistakes ? `${game.mistakes}/${game.maxMistakes}` : game.mistakes || 0}`;
  if (stats[1]) stats[1].textContent = `提示 ${game.hintsLeft ?? 0}`;
  renderTimer();
}

function renderBoard() {
  const board = root.querySelector(".board");
  const game = state.game;
  if (!board || !game?.puzzle || game.status === "generating") return;
  const p = game.puzzle;
  const n = p.size;
  const conflicts = store.settings.showConflicts && game.spec ? conflictSet(game.spec, game.grid) : new Set();
  const sel = game.selected;
  const selVal = sel >= 0 ? game.grid[sel] : 0;
  const selPeers = sel >= 0 && game.spec && store.settings.highlightPeers ? new Set(game.spec.peers[sel]) : new Set();
  if (sel >= 0) selPeers.add(sel);
  const wrong = new Set(game.checkedWrong || []);
  if (board.childElementCount !== n * n) {
    board.style.setProperty("--n", String(n));
    board.dataset.size = String(n);
    board.innerHTML = "";
    const frag = document.createDocumentFragment();
    for (let i = 0; i < n * n; i++) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "cell";
      btn.dataset.i = String(i);
      btn.setAttribute("role", "gridcell");
      frag.appendChild(btn);
    }
    board.appendChild(frag);
  }
  for (let i = 0; i < n * n; i++) {
    const btn = board.children[i];
    const given = !!p.givens[i];
    const v = game.grid[i];
    const r = Math.floor(i / n);
    const c = i % n;
    let cls = `cell ${boxEdgeFlags(p, i)} ${cageEdgeFlags(p, i)}`;
    if (given) cls += " given";
    if (sel === i) cls += " selected";
    else {
      if (selPeers.has(i)) cls += " peer";
      if (store.settings.highlightSame && selVal && v === selVal) cls += " same";
    }
    if (conflicts.has(i)) cls += " conflict";
    if (wrong.has(i)) cls += " wrong";
    if (p.diagonal && isDiagonalCell(game.spec, i)) cls += " diag";
    if (p.parities?.[i] === "odd") cls += " odd";
    if (p.parities?.[i] === "even") cls += " even";
    btn.className = cls.trim();
    btn.setAttribute("aria-label", cellLabel(game, i));
    btn.tabIndex = sel === i || (sel < 0 && i === 0) ? 0 : -1;
    const cage = p.cages && p.cages.find((cg) => cg.cells[0] === i || Math.min(...cg.cells) === i);
    const isHead = cage && Math.min(...cage.cells) === i;
    const notes = !v && game.notes[i] ? game.notes[i] : 0;
    const noteMax = n <= 6 ? n : 9;
    let notesHtml = "";
    if (notes) {
      notesHtml = `<span class="notes">${Array.from({ length: noteMax }, (_, k) => {
        const d = k + 1;
        return `<span>${notes & (1 << (d - 1)) ? d : ""}</span>`;
      }).join("")}</span>`;
    }
    btn.innerHTML = `
      ${isHead ? `<span class="cage-sum">${cage.sum}</span>` : ""}
      ${p.cages ? `<span class="cage-edge"></span>` : ""}
      ${p.parities?.[i] ? `<span class="parity"></span>` : ""}
      ${v ? `<span class="digit">${v}</span>` : notesHtml}
    `;
  }
}

function render() {
  applyTheme();
  if (state.view === "home") root.innerHTML = renderHome();
  else if (state.view === "setup") root.innerHTML = renderSetup();
  else if (state.view === "scores") root.innerHTML = renderScores();
  else if (state.view === "play") {
    root.innerHTML = renderPlay();
    renderBoard();
    renderKeypad();
  }
  hookSyncUi();
}

function confirmLeave() {
  const game = state.game;
  if (!game || game.status !== "playing") return true;
  const filled = Array.from(game.grid).some((v, i) => v && !game.puzzle.givens[i]);
  if (!filled) return true;
  return window.confirm("当前对局还没结束，确定要离开吗？");
}

function beginFromSetup() {
  const mode = state.setupMode;
  if (mode === "survival" && !state.mistakeLimit) state.mistakeLimit = 3;
  startGame({
    mode,
    difficulty: state.difficulty,
    maxMistakes: mode === "survival" ? (state.mistakeLimit || 3) : state.mistakeLimit,
    timeLimitMs: mode === "timed" ? state.timeLimitMin * 60 * 1000 : 0,
    challengeStage: mode === "challenge" ? 0 : null,
  });
}

function onAction(act, el, ev) {
  if (act === "sync-open") {
    if (typeof LianxiSync !== "undefined") LianxiSync.openPanel();
    const mountEl = root.querySelector("[data-sync-mount]");
    if (mountEl && typeof mountEl.scrollIntoView === "function") {
      mountEl.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    return;
  }
  if (act === "theme") {
    store.theme = preferredTheme() === "dark" ? "light" : "dark";
    saveStore();
    render();
    return;
  }
  if (act === "home") {
    if (state.view === "play" && !confirmLeave()) return;
    state.view = "home";
    state.menuOpen = false;
    state.game = null;
    render();
    return;
  }
  if (act === "scores") {
    state.view = "scores";
    render();
    return;
  }
  if (act === "daily") {
    startGame({ mode: "daily", difficulty: dailyDifficulty(), dateKey: shanghaiDateKey(), maxMistakes: 0 });
    return;
  }
  if (act === "setup") {
    state.setupMode = el.dataset.mode;
    state.difficulty = state.setupMode === "mini4" ? "easy" : "medium";
    if (state.setupMode === "survival") state.mistakeLimit = 3;
    else state.mistakeLimit = 0;
    state.view = "setup";
    render();
    return;
  }
  if (act === "diff") {
    state.difficulty = el.dataset.v;
    render();
    return;
  }
  if (act === "tmin") {
    state.timeLimitMin = Number(el.dataset.v);
    render();
    return;
  }
  if (act === "mist") {
    state.mistakeLimit = Number(el.dataset.v);
    render();
    return;
  }
  if (act === "toggle") {
    const k = el.dataset.k;
    store.settings[k] = !store.settings[k];
    saveStore();
    render();
    return;
  }
  if (act === "begin") {
    beginFromSetup();
    return;
  }
  const game = state.game;
  if (act === "leave") {
    if (!confirmLeave()) return;
    state.view = "home";
    state.menuOpen = false;
    state.game = null;
    render();
    return;
  }
  if (act === "pause") {
    pauseGame();
    return;
  }
  if (act === "resume") {
    resumeGame();
    return;
  }
  if (act === "menu") {
    state.menuOpen = !state.menuOpen;
    render();
    return;
  }
  if (act === "menu-dismiss") {
    if (ev.target === el) {
      state.menuOpen = false;
      render();
    }
    return;
  }
  if (act === "undo") return game && undoSpecial(game);
  if (act === "redo") return game && redoSpecial(game);
  if (act === "notes") {
    if (!game) return;
    game.noteMode = !game.noteMode;
    setToast(game.noteMode ? "笔记模式：点数字可标记候选" : "已退出笔记模式");
    render();
    return;
  }
  if (act === "erase") return game && eraseCell(game);
  if (act === "hint") return game && useHint(game);
  if (act === "check") return game && checkBoard(game);
  if (act === "num") return game && placeNumber(game, Number(el.dataset.v));
  if (act === "cell") {
    if (!game || game.status !== "playing" || game.paused) return;
    game.selected = Number(el.dataset.i);
    renderBoard();
    renderKeypad();
    return;
  }
  if (act === "retry") {
    state.menuOpen = false;
    retryGame();
    return;
  }
  if (act === "again") {
    state.menuOpen = false;
    newSameSettings();
    return;
  }
  if (act === "next-stage") {
    continueChallenge();
    return;
  }
  if (act === "fill-notes") {
    state.menuOpen = false;
    fillNotes(game, false);
    render();
    return;
  }
  if (act === "clear-notes") {
    state.menuOpen = false;
    fillNotes(game, true);
    render();
    return;
  }
}

root.addEventListener("click", (ev) => {
  const el = ev.target.closest("[data-act], .cell");
  if (!el || !root.contains(el)) return;
  if (el.classList.contains("cell") && !el.dataset.act) {
    onAction("cell", el, ev);
    return;
  }
  onAction(el.dataset.act, el, ev);
});

window.addEventListener("keydown", (ev) => {
  if (state.view !== "play" || !state.game) return;
  const game = state.game;
  if (ev.key === "Escape") {
    if (state.menuOpen) {
      state.menuOpen = false;
      render();
      ev.preventDefault();
      return;
    }
    if (game.status === "playing" && !game.paused) pauseGame();
    else if (game.paused) resumeGame();
    ev.preventDefault();
    return;
  }
  if (game.status !== "playing" || game.paused) return;
  const n = game.puzzle.size;
  if (ev.key >= "1" && ev.key <= String(n)) {
    placeNumber(game, Number(ev.key));
    ev.preventDefault();
    return;
  }
  if (ev.key === "0" || ev.key === "Backspace" || ev.key === "Delete") {
    eraseCell(game);
    ev.preventDefault();
    return;
  }
  if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === "z") {
    ev.shiftKey ? redoSpecial(game) : undoSpecial(game);
    ev.preventDefault();
    return;
  }
  if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === "y") {
    redoSpecial(game);
    ev.preventDefault();
    return;
  }
  if (ev.key.toLowerCase() === "n" && !ev.metaKey && !ev.ctrlKey) {
    game.noteMode = !game.noteMode;
    setToast(game.noteMode ? "笔记模式" : "已退出笔记模式");
    render();
    ev.preventDefault();
    return;
  }
  if (ev.key.toLowerCase() === "h" && !ev.metaKey && !ev.ctrlKey) {
    useHint(game);
    ev.preventDefault();
    return;
  }
  const map = { ArrowUp: -n, ArrowDown: n, ArrowLeft: -1, ArrowRight: 1, w: -n, s: n, a: -1, d: 1 };
  const delta = map[ev.key] ?? map[ev.key.toLowerCase()];
  if (delta) {
    const cur = game.selected < 0 ? 0 : game.selected;
    const next = cur + delta;
    if (next >= 0 && next < n * n) {
      if ((ev.key === "ArrowLeft" || ev.key === "a") && cur % n === 0) return;
      if ((ev.key === "ArrowRight" || ev.key === "d") && cur % n === n - 1) return;
      game.selected = next;
      renderBoard();
      renderKeypad();
      ev.preventDefault();
    }
  }
});

if (new URLSearchParams(location.search).has("debug")) {
  window.__sudoku = { get state() { return state; }, startGame, preferredTheme };
}

render();

if (typeof LianxiSync !== "undefined") {
  LianxiSync.boot(syncCtx());
}
