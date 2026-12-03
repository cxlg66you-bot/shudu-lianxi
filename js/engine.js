/**
 * 数独生成与校验（本地生成，求解器保证唯一解）。
 */

export function cyrb128(str) {
  let h1 = 1779033703, h2 = 3144134277, h3 = 1013904242, h4 = 2773480762;
  for (let i = 0, k; i < str.length; i++) {
    k = str.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  return [(h1 ^ h2 ^ h3 ^ h4) >>> 0, (h2 ^ h1) >>> 0, (h3 ^ h1) >>> 0, (h4 ^ h1) >>> 0];
}

export function mulberry32(a) {
  return function next() {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function rngFromSeed(seed) {
  const n = typeof seed === "number" ? seed >>> 0 : cyrb128(String(seed))[0];
  const rand = mulberry32(n);
  return {
    seed: n,
    next: rand,
    int(max) {
      return Math.floor(rand() * max);
    },
    shuffle(arr) {
      const a = arr.slice();
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    },
  };
}

export function shanghaiDateKey(date = new Date()) {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return fmt.format(date);
}

export function shanghaiWeekday(date = new Date()) {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Shanghai",
    weekday: "short",
  });
  return fmt.format(date);
}

export function dailyDifficulty(date = new Date()) {
  const map = { Sun: "easy", Mon: "medium", Tue: "medium", Wed: "hard", Thu: "hard", Fri: "expert", Sat: "expert" };
  return map[shanghaiWeekday(date)] || "medium";
}

export const DIFFICULTY_LABELS = {
  easy: "简单",
  medium: "中等",
  hard: "困难",
  expert: "专家",
};

export const MODE_META = {
  classic: { id: "classic", name: "经典 9×9", blurb: "标准九宫，四档难度。", size: 9, boxW: 3, boxH: 3 },
  mini4: { id: "mini4", name: "入门 4×4", blurb: "四宫小盘，适合熟悉规则。", size: 4, boxW: 2, boxH: 2 },
  mini6: { id: "mini6", name: "入门 6×6", blurb: "六宫盘，每宫 2×3。", size: 6, boxW: 3, boxH: 2 },
  diagonal: { id: "diagonal", name: "对角数独", blurb: "两条对角线上的数字也不能重复。", size: 9, boxW: 3, boxH: 3, diagonal: true },
  killer: { id: "killer", name: "杀手数独", blurb: "虚线笼内数字不重复，且等于给出的和。", size: 9, boxW: 3, boxH: 3 },
  oddEven: { id: "oddEven", name: "奇偶数独", blurb: "部分空格限定为奇数或偶数。", size: 9, boxW: 3, boxH: 3 },
  daily: { id: "daily", name: "每日一题", blurb: "按北京时间当天日期出一题，全天同一道。", size: 9, boxW: 3, boxH: 3 },
  challenge: { id: "challenge", name: "闯关竞技", blurb: "由浅入深连续过关，累计计时。", size: 9, boxW: 3, boxH: 3 },
  survival: { id: "survival", name: "失误限制", blurb: "填错达到次数后本局结束。", size: 9, boxW: 3, boxH: 3 },
  timed: { id: "timed", name: "限时挑战", blurb: "在倒计时内完成一局。", size: 9, boxW: 3, boxH: 3 },
};

export const CHALLENGE_STAGES = [
  { mode: "mini4", difficulty: "easy", label: "第 1 关 · 4×4" },
  { mode: "mini6", difficulty: "medium", label: "第 2 关 · 6×6" },
  { mode: "classic", difficulty: "easy", label: "第 3 关 · 简单" },
  { mode: "classic", difficulty: "medium", label: "第 4 关 · 中等" },
  { mode: "diagonal", difficulty: "medium", label: "第 5 关 · 对角" },
  { mode: "classic", difficulty: "hard", label: "第 6 关 · 困难" },
];

const CLASSIC_TARGETS = {
  easy: { min: 38, max: 46, requireSingles: true, symmetric: true },
  medium: { min: 30, max: 36, requireSingles: false, symmetric: true },
  hard: { min: 26, max: 31, requireSingles: false, symmetric: true },
  expert: { min: 22, max: 27, requireSingles: false, symmetric: true },
};

export function createSpec({ size, boxW, boxH, diagonal = false, cages = null, parities = null }) {
  const n = size;
  const peers = Array.from({ length: n * n }, () => []);
  const units = [];

  function addUnit(cells) {
    units.push(cells);
    for (const i of cells) {
      for (const j of cells) {
        if (i !== j && !peers[i].includes(j)) peers[i].push(j);
      }
    }
  }

  for (let r = 0; r < n; r++) {
    addUnit(Array.from({ length: n }, (_, c) => r * n + c));
  }
  for (let c = 0; c < n; c++) {
    addUnit(Array.from({ length: n }, (_, r) => r * n + c));
  }
  const boxesAcross = n / boxW;
  for (let br = 0; br < n / boxH; br++) {
    for (let bc = 0; bc < boxesAcross; bc++) {
      const cells = [];
      for (let dr = 0; dr < boxH; dr++) {
        for (let dc = 0; dc < boxW; dc++) {
          cells.push((br * boxH + dr) * n + (bc * boxW + dc));
        }
      }
      addUnit(cells);
    }
  }
  if (diagonal) {
    addUnit(Array.from({ length: n }, (_, i) => i * n + i));
    addUnit(Array.from({ length: n }, (_, i) => i * n + (n - 1 - i)));
  }

  return { size: n, boxW, boxH, diagonal, cages, parities, peers, units };
}

export function boxIndex(spec, i) {
  const n = spec.size;
  const r = Math.floor(i / n);
  const c = i % n;
  const boxesAcross = n / spec.boxW;
  return Math.floor(r / spec.boxH) * boxesAcross + Math.floor(c / spec.boxW);
}

export function rc(spec, i) {
  return { r: Math.floor(i / spec.size), c: i % spec.size };
}

export function isDiagonalCell(spec, i) {
  if (!spec.diagonal) return false;
  const { r, c } = rc(spec, i);
  return r === c || r + c === spec.size - 1;
}

function popcount(x) {
  x = x - ((x >>> 1) & 0x55555555);
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
}

function bitFor(d) {
  return 1 << (d - 1);
}

function cageOf(spec, i) {
  if (!spec.cages) return null;
  return spec.cages.find((cg) => cg.cells.includes(i)) || null;
}

export function candidateMask(spec, grid, i) {
  if (grid[i]) return 0;
  const n = spec.size;
  let mask = (1 << n) - 1;
  for (const j of spec.peers[i]) {
    const v = grid[j];
    if (v) mask &= ~bitFor(v);
  }
  const parity = spec.parities && spec.parities[i];
  if (parity === "odd") {
    for (let d = 2; d <= n; d += 2) mask &= ~bitFor(d);
  } else if (parity === "even") {
    for (let d = 1; d <= n; d += 2) mask &= ~bitFor(d);
  }
  const cage = cageOf(spec, i);
  if (cage && !cageFits(spec, grid, cage, i, mask)) {
    // cageFits may clear bits via return of narrowed mask
  }
  if (cage) mask = cageNarrow(spec, grid, cage, i, mask);
  return mask;
}

function cageNarrow(spec, grid, cage, i, mask) {
  const n = spec.size;
  let used = 0;
  let sum = 0;
  let empty = 0;
  for (const j of cage.cells) {
    const v = grid[j];
    if (v) {
      used |= bitFor(v);
      sum += v;
    } else if (j !== i) empty++;
  }
  mask &= ~used;
  let out = 0;
  let m = mask;
  while (m) {
    const bit = m & -m;
    m ^= bit;
    const d = 31 - Math.clz32(bit);
    const value = d + 1;
    if (cageValueOk(n, cage, used, sum, empty, value)) out |= bit;
  }
  return out;
}

function cageValueOk(n, cage, used, sum, empty, value) {
  if (used & bitFor(value)) return false;
  const newSum = sum + value;
  const newUsed = used | bitFor(value);
  if (empty === 0) return newSum === cage.sum;
  if (newSum >= cage.sum) return false;
  const rem = cage.sum - newSum;
  const avail = [];
  for (let d = 1; d <= n; d++) {
    if (!(newUsed & bitFor(d))) avail.push(d);
  }
  if (avail.length < empty) return false;
  let min = 0;
  let max = 0;
  for (let k = 0; k < empty; k++) {
    min += avail[k];
    max += avail[avail.length - 1 - k];
  }
  return rem >= min && rem <= max;
}

function cageStateOk(spec, grid, cage) {
  const n = spec.size;
  let used = 0;
  let sum = 0;
  let empty = 0;
  for (const j of cage.cells) {
    const v = grid[j];
    if (v) {
      if (used & bitFor(v)) return false;
      used |= bitFor(v);
      sum += v;
    } else empty++;
  }
  if (sum > cage.sum) return false;
  if (empty === 0) return sum === cage.sum;
  const rem = cage.sum - sum;
  const avail = [];
  for (let d = 1; d <= n; d++) {
    if (!(used & bitFor(d))) avail.push(d);
  }
  if (avail.length < empty) return false;
  let min = 0;
  let max = 0;
  for (let k = 0; k < empty; k++) {
    min += avail[k];
    max += avail[avail.length - 1 - k];
  }
  return rem >= min && rem <= max;
}

function cageFits() {
  return true;
}

export function isPlacementLegal(spec, grid, i, value, { ignoreCell = true } = {}) {
  const n = spec.size;
  if (value < 1 || value > n) return false;
  if (spec.parities && spec.parities[i]) {
    const odd = value % 2 === 1;
    if (spec.parities[i] === "odd" && !odd) return false;
    if (spec.parities[i] === "even" && odd) return false;
  }
  const saved = grid[i];
  if (ignoreCell) grid[i] = 0;
  let ok = true;
  for (const j of spec.peers[i]) {
    if (grid[j] === value) {
      ok = false;
      break;
    }
  }
  if (ok) {
    grid[i] = value;
    const cage = cageOf(spec, i);
    if (cage && !cageStateOk(spec, grid, cage)) ok = false;
  }
  grid[i] = saved;
  return ok;
}

export function conflictSet(spec, grid) {
  const bad = new Set();
  const n = spec.size * spec.size;
  for (let i = 0; i < n; i++) {
    const v = grid[i];
    if (!v) continue;
    if (!isPlacementLegal(spec, grid, i, v, { ignoreCell: true })) bad.add(i);
  }
  return bad;
}

export function countSolutions(spec, startGrid, limit = 2) {
  const n = spec.size;
  const N = n * n;
  const grid = startGrid.slice();
  let count = 0;

  function search() {
    if (count >= limit) return;
    let best = -1;
    let bestMask = 0;
    let bestBits = 99;
    for (let i = 0; i < N; i++) {
      if (grid[i]) continue;
      const mask = candidateMask(spec, grid, i);
      const bits = popcount(mask);
      if (bits === 0) return;
      if (bits < bestBits) {
        bestBits = bits;
        best = i;
        bestMask = mask;
        if (bits === 1) break;
      }
    }
    if (best === -1) {
      if (spec.cages) {
        for (const cage of spec.cages) {
          if (!cageStateOk(spec, grid, cage)) return;
        }
      }
      count += 1;
      return;
    }
    let m = bestMask;
    while (m && count < limit) {
      const bit = m & -m;
      m ^= bit;
      const value = 32 - Math.clz32(bit);
      grid[best] = value;
      search();
      grid[best] = 0;
    }
  }

  for (let i = 0; i < N; i++) {
    const v = grid[i];
    if (v && !isPlacementLegal(spec, grid, i, v, { ignoreCell: true })) return 0;
  }
  search();
  return count;
}

export function solveOne(spec, startGrid, rng = null) {
  const n = spec.size;
  const N = n * n;
  const grid = startGrid.slice();

  function search() {
    let best = -1;
    let bestMask = 0;
    let bestBits = 99;
    for (let i = 0; i < N; i++) {
      if (grid[i]) continue;
      const mask = candidateMask(spec, grid, i);
      const bits = popcount(mask);
      if (bits === 0) return false;
      if (bits < bestBits) {
        bestBits = bits;
        best = i;
        bestMask = mask;
        if (bits === 1) break;
      }
    }
    if (best === -1) return true;
    let values = [];
    let m = bestMask;
    while (m) {
      const bit = m & -m;
      m ^= bit;
      values.push(32 - Math.clz32(bit));
    }
    if (rng) values = rng.shuffle(values);
    for (const value of values) {
      grid[best] = value;
      if (search()) return true;
      grid[best] = 0;
    }
    return false;
  }

  for (let i = 0; i < N; i++) {
    const v = grid[i];
    if (v && !isPlacementLegal(spec, grid, i, v, { ignoreCell: true })) return null;
  }
  return search() ? grid : null;
}

export function fillSolution(spec, rng) {
  const n = spec.size;
  const grid = new Int8Array(n * n);
  const first = rng.shuffle(Array.from({ length: n }, (_, i) => i + 1));
  for (let c = 0; c < n; c++) grid[c] = first[c];
  return solveOne(spec, grid, rng);
}

export function findSinglesStep(spec, grid) {
  const n = spec.size;
  const N = n * n;
  const masks = new Int16Array(N);
  for (let i = 0; i < N; i++) {
    if (grid[i]) continue;
    const mask = candidateMask(spec, grid, i);
    masks[i] = mask;
    if (popcount(mask) === 1) {
      return { type: "naked", index: i, value: 32 - Math.clz32(mask), reason: "这一格只剩一个候选数" };
    }
  }
  for (const unit of spec.units) {
    const seen = new Int8Array(n + 1);
    const where = new Int16Array(n + 1);
    for (const i of unit) {
      if (grid[i]) continue;
      let m = masks[i];
      while (m) {
        const bit = m & -m;
        m ^= bit;
        const v = 32 - Math.clz32(bit);
        seen[v] += 1;
        where[v] = i;
      }
    }
    for (let v = 1; v <= n; v++) {
      if (seen[v] === 1 && !grid[where[v]]) {
        return { type: "hidden", index: where[v], value: v, reason: "这个区域里该数字只出现在这一格" };
      }
    }
  }
  return null;
}

export function solvableBySingles(spec, givens) {
  const grid = givens.slice();
  const N = spec.size * spec.size;
  while (true) {
    const step = findSinglesStep(spec, grid);
    if (!step) break;
    grid[step.index] = step.value;
  }
  for (let i = 0; i < N; i++) if (!grid[i]) return false;
  return countSolutions(spec, givens, 2) === 1;
}

function addCluesUntilSingles(spec, givens, solution, rng) {
  const grid = givens.slice();
  const hidden = [];
  for (let i = 0; i < grid.length; i++) if (!grid[i]) hidden.push(i);
  const order = rng.shuffle(hidden);
  for (const i of order) {
    if (solvableBySingles(spec, grid)) break;
    grid[i] = solution[i];
  }
  return grid;
}

function digHoles(spec, solution, rng, { min, max, symmetric }) {
  const N = solution.length;
  const grid = solution.slice();
  let clues = N;
  const floor = min;
  void max;
  const order = rng.shuffle(Array.from({ length: N }, (_, i) => i));
  for (const i of order) {
    if (clues <= floor) break;
    if (!grid[i]) continue;
    const j = symmetric ? N - 1 - i : i;
    if (j !== i && !grid[j] && !grid[i]) continue;
    const savedI = grid[i];
    const savedJ = grid[j];
    if (!savedI && (j === i || !savedJ)) continue;
    grid[i] = 0;
    if (j !== i) grid[j] = 0;
    const removed = (savedI ? 1 : 0) + (j !== i && savedJ ? 1 : 0);
    if (clues - removed < floor) {
      grid[i] = savedI;
      if (j !== i) grid[j] = savedJ;
      continue;
    }
    if (countSolutions(spec, grid, 2) === 1) {
      clues -= removed;
    } else {
      grid[i] = savedI;
      if (j !== i) grid[j] = savedJ;
    }
  }
  return { grid, clues };
}

function clueCount(grid) {
  let n = 0;
  for (let i = 0; i < grid.length; i++) if (grid[i]) n += 1;
  return n;
}

function neighbors4(i, n) {
  const r = Math.floor(i / n);
  const c = i % n;
  const out = [];
  if (r > 0) out.push(i - n);
  if (r < n - 1) out.push(i + n);
  if (c > 0) out.push(i - 1);
  if (c < n - 1) out.push(i + 1);
  return out;
}

function makeCages(solution, rng, difficulty) {
  const n = 9;
  const N = 81;
  const maxSize = difficulty === "easy" ? 3 : difficulty === "medium" ? 4 : 5;
  const minPrefer = difficulty === "easy" || difficulty === "medium" ? 1 : 2;
  const owner = new Int16Array(N).fill(-1);
  const cages = [];
  const order = rng.shuffle(Array.from({ length: N }, (_, i) => i));
  let id = 0;
  for (const start of order) {
    if (owner[start] !== -1) continue;
    const cells = [start];
    owner[start] = id;
    const used = new Set([solution[start]]);
    let targetSize;
    if (difficulty === "easy") targetSize = 1 + rng.int(3);
    else if (difficulty === "medium") targetSize = 2 + rng.int(3);
    else targetSize = 2 + rng.int(maxSize - 1);
    targetSize = Math.max(minPrefer === 2 && difficulty !== "easy" ? 2 : 1, targetSize);
    let guard = 0;
    while (cells.length < targetSize && guard++ < 24) {
      const opts = [];
      for (const i of cells) {
        for (const nb of neighbors4(i, n)) {
          if (owner[nb] === -1 && !used.has(solution[nb])) opts.push(nb);
        }
      }
      if (!opts.length) break;
      const pick = opts[rng.int(opts.length)];
      cells.push(pick);
      owner[pick] = id;
      used.add(solution[pick]);
    }
    const sum = cells.reduce((s, i) => s + solution[i], 0);
    cages.push({ id, cells: cells.slice().sort((a, b) => a - b), sum });
    id += 1;
  }
  return cages;
}

function targetsFor(mode, difficulty, size) {
  if (size === 4) {
    const map = { easy: { min: 8, max: 10, requireSingles: true, symmetric: true }, medium: { min: 6, max: 8, requireSingles: false, symmetric: true }, hard: { min: 5, max: 7, requireSingles: false, symmetric: true }, expert: { min: 4, max: 6, requireSingles: false, symmetric: false } };
    return map[difficulty] || map.easy;
  }
  if (size === 6) {
    const map = { easy: { min: 16, max: 22, requireSingles: true, symmetric: true }, medium: { min: 12, max: 16, requireSingles: false, symmetric: true }, hard: { min: 10, max: 13, requireSingles: false, symmetric: true }, expert: { min: 8, max: 11, requireSingles: false, symmetric: false } };
    return map[difficulty] || map.medium;
  }
  if (mode === "diagonal") {
    const map = { easy: { min: 36, max: 44, requireSingles: true, symmetric: true }, medium: { min: 30, max: 36, requireSingles: false, symmetric: true }, hard: { min: 26, max: 31, requireSingles: false, symmetric: true }, expert: { min: 24, max: 28, requireSingles: false, symmetric: true } };
    return map[difficulty] || map.medium;
  }
  return CLASSIC_TARGETS[difficulty] || CLASSIC_TARGETS.medium;
}

function uniqueOrNull(spec, grid) {
  return countSolutions(spec, grid, 2) === 1;
}

export function generatePuzzle({ mode, difficulty = "medium", seed }) {
  const baseMode = mode === "daily" || mode === "survival" || mode === "timed" || mode === "challenge" ? "classic" : mode;
  const meta = MODE_META[baseMode] || MODE_META.classic;
  const rng = rngFromSeed(seed);
  const size = meta.size;
  const diagonal = !!meta.diagonal;
  const boxW = meta.boxW;
  const boxH = meta.boxH;

  if (baseMode === "killer") return generateKiller({ difficulty, rng, seed, mode });
  if (baseMode === "oddEven") return generateOddEven({ difficulty, rng, seed, mode });

  const spec0 = createSpec({ size, boxW, boxH, diagonal });
  const target = targetsFor(baseMode, difficulty, size);
  let best = null;

  for (let attempt = 0; attempt < 28; attempt++) {
    const solution = fillSolution(spec0, rng);
    if (!solution) continue;
    const dug = digHoles(spec0, solution, rng, target);
    let givens = dug.grid;
    if (!uniqueOrNull(spec0, givens)) continue;
    if (target.requireSingles && !solvableBySingles(spec0, givens)) {
      givens = addCluesUntilSingles(spec0, givens, solution, rng);
      if (!uniqueOrNull(spec0, givens)) continue;
    }
    const clues = clueCount(givens);
    const rated = target.requireSingles || solvableBySingles(spec0, givens) ? (clues >= (target.min + target.max) / 2 ? "easy" : "medium") : clues <= 27 && size === 9 ? "expert" : clues <= 31 && size === 9 ? "hard" : "medium";
    const candidate = {
      mode,
      genMode: baseMode,
      difficulty,
      ratedDifficulty: rated,
      seed: rng.seed,
      size,
      boxW,
      boxH,
      diagonal,
      cages: null,
      parities: null,
      givens,
      solution,
      clues,
    };
    best = candidate;
    if (difficulty === "easy" && (solvableBySingles(spec0, givens) || size < 9)) break;
    if (difficulty === "medium" && clues <= target.max && clues >= target.min - 2) break;
    if (difficulty === "hard" && clues <= target.max) break;
    if (difficulty === "expert" && clues <= target.max) break;
    if (attempt >= 10 && best) break;
  }

  if (!best) throw new Error("出题失败，请换一个种子再试。");
  return best;
}

function generateKiller({ difficulty, rng, seed, mode }) {
  const specBase = { size: 9, boxW: 3, boxH: 3, diagonal: false };
  let best = null;
  const givenTargets = { easy: [10, 16], medium: [3, 8], hard: [0, 3], expert: [0, 0] };
  const [gMin, gMax] = givenTargets[difficulty] || givenTargets.medium;

  for (let attempt = 0; attempt < 24; attempt++) {
    const solution = fillSolution(createSpec(specBase), rng);
    if (!solution) continue;
    const cages = makeCages(solution, rng, difficulty);
    const spec = createSpec({ ...specBase, cages });
    let givens = new Int8Array(81);
    if (!uniqueOrNull(spec, givens)) {
      const order = rng.shuffle(Array.from({ length: 81 }, (_, i) => i));
      for (const i of order) {
        givens[i] = solution[i];
        if (uniqueOrNull(spec, givens)) break;
      }
    }
    let clues = clueCount(givens);
    if (clues > gMax) {
      const order = rng.shuffle(Array.from({ length: 81 }, (_, i) => i).filter((i) => givens[i]));
      for (const i of order) {
        if (clues <= gMax && clues >= gMin) break;
        const saved = givens[i];
        givens[i] = 0;
        if (uniqueOrNull(spec, givens)) clues -= 1;
        else givens[i] = saved;
        if (clues <= gMin) break;
      }
    } else if (clues < gMin) {
      const order = rng.shuffle(Array.from({ length: 81 }, (_, i) => i).filter((i) => !givens[i]));
      for (const i of order) {
        if (clues >= gMin) break;
        givens[i] = solution[i];
        clues += 1;
      }
      if (!uniqueOrNull(spec, givens)) continue;
    }
    clues = clueCount(givens);
    if (!uniqueOrNull(spec, givens)) continue;
    best = {
      mode,
      genMode: "killer",
      difficulty,
      ratedDifficulty: difficulty,
      seed: rng.seed,
      size: 9,
      boxW: 3,
      boxH: 3,
      diagonal: false,
      cages,
      parities: null,
      givens,
      solution,
      clues,
    };
    if (clues <= gMax + 2) break;
  }
  if (!best) throw new Error("杀手题生成失败。");
  return best;
}

function generateOddEven({ difficulty, rng, seed, mode }) {
  const classic = generatePuzzle({ mode: "classic", difficulty, seed: rng.int(0xffffffff) });
  const spec0 = createSpec({ size: 9, boxW: 3, boxH: 3 });
  const givens = classic.givens.slice();
  const solution = classic.solution;
  const empties = rng.shuffle(Array.from({ length: 81 }, (_, i) => i).filter((i) => !givens[i]));
  const markCount = difficulty === "easy" ? 10 + rng.int(5) : difficulty === "medium" ? 14 + rng.int(5) : 16 + rng.int(8);
  const parities = Array(81).fill(null);
  for (let k = 0; k < Math.min(markCount, empties.length); k++) {
    const i = empties[k];
    parities[i] = solution[i] % 2 === 1 ? "odd" : "even";
  }
  const spec = createSpec({ size: 9, boxW: 3, boxH: 3, parities });
  const extra = difficulty === "easy" ? 0 : difficulty === "medium" ? 2 : 4;
  const marked = empties.slice(0, markCount);
  const removable = rng.shuffle(Array.from({ length: 81 }, (_, i) => i).filter((i) => givens[i]));
  let removed = 0;
  for (const i of removable) {
    if (removed >= extra) break;
    const saved = givens[i];
    givens[i] = 0;
    if (countSolutions(spec, givens, 2) === 1) {
      removed += 1;
      if (!parities[i]) parities[i] = solution[i] % 2 === 1 ? "odd" : "even";
    } else {
      givens[i] = saved;
    }
  }
  if (!uniqueOrNull(spec, givens)) {
    return {
      ...classic,
      mode,
      genMode: "oddEven",
      parities,
    };
  }
  return {
    mode,
    genMode: "oddEven",
    difficulty,
    ratedDifficulty: classic.ratedDifficulty,
    seed: rng.seed,
    size: 9,
    boxW: 3,
    boxH: 3,
    diagonal: false,
    cages: null,
    parities,
    givens,
    solution,
    clues: clueCount(givens),
  };
}

export function hintStep(spec, grid, solution) {
  const singles = findSinglesStep(spec, grid);
  if (singles) return singles;
  const N = grid.length;
  let best = -1;
  let bestBits = 99;
  for (let i = 0; i < N; i++) {
    if (grid[i]) continue;
    const bits = popcount(candidateMask(spec, grid, i));
    if (bits > 0 && bits < bestBits) {
      bestBits = bits;
      best = i;
    }
  }
  if (best >= 0) {
    return { type: "reveal", index: best, value: solution[best], reason: "填入这一格的正确数字" };
  }
  return null;
}

export function legalNotes(spec, grid) {
  const N = grid.length;
  const notes = new Array(N);
  for (let i = 0; i < N; i++) {
    notes[i] = grid[i] ? 0 : candidateMask(spec, grid, i);
  }
  return notes;
}

export function puzzleToSpec(puzzle) {
  return createSpec({
    size: puzzle.size,
    boxW: puzzle.boxW,
    boxH: puzzle.boxH,
    diagonal: !!puzzle.diagonal,
    cages: puzzle.cages,
    parities: puzzle.parities,
  });
}

export function serializeGrid(grid) {
  return Array.from(grid).join("");
}

export function parseGrid(str, length) {
  const out = new Int8Array(length);
  for (let i = 0; i < length; i++) out[i] = Number(str[i] || 0);
  return out;
}

export function isComplete(spec, grid) {
  for (let i = 0; i < grid.length; i++) if (!grid[i]) return false;
  return conflictSet(spec, grid).size === 0 && countSolutions(spec, grid, 2) === 1;
}

export function matchesSolution(grid, solution) {
  for (let i = 0; i < grid.length; i++) if (grid[i] !== solution[i]) return false;
  return true;
}

export function wrongCells(grid, solution) {
  const bad = [];
  for (let i = 0; i < grid.length; i++) {
    if (grid[i] && grid[i] !== solution[i]) bad.push(i);
  }
  return bad;
}
