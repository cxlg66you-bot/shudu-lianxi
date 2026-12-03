import {
  generatePuzzle,
  puzzleToSpec,
  countSolutions,
  matchesSolution,
  solveOne,
  shanghaiDateKey,
  dailyDifficulty,
  rngFromSeed,
  createSpec,
  fillSolution,
  solvableBySingles,
} from "../js/engine.js";

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function checkPuzzle(p, label) {
  const spec = puzzleToSpec(p);
  const sols = countSolutions(spec, p.givens, 2);
  assert(sols === 1, `${label}: expected unique solution, got ${sols}`);
  const solved = solveOne(spec, p.givens);
  assert(solved, `${label}: solver failed`);
  assert(matchesSolution(solved, p.solution), `${label}: solver mismatch with stored solution`);
  for (let i = 0; i < p.givens.length; i++) {
    if (p.givens[i]) assert(p.givens[i] === p.solution[i], `${label}: given contradicts solution at ${i}`);
  }
  if (p.parities) {
    for (let i = 0; i < 81; i++) {
      if (!p.parities[i]) continue;
      const odd = p.solution[i] % 2 === 1;
      assert(p.parities[i] === (odd ? "odd" : "even"), `${label}: parity mismatch at ${i}`);
    }
  }
  if (p.cages) {
    const seen = new Set();
    for (const cg of p.cages) {
      const digits = new Set();
      let sum = 0;
      for (const i of cg.cells) {
        assert(!seen.has(i), `${label}: cell in two cages`);
        seen.add(i);
        assert(!digits.has(p.solution[i]), `${label}: duplicate in cage`);
        digits.add(p.solution[i]);
        sum += p.solution[i];
      }
      assert(sum === cg.sum, `${label}: cage sum ${sum} != ${cg.sum}`);
    }
    assert(seen.size === 81, `${label}: cages do not cover all cells (${seen.size})`);
  }
}

const cases = [
  ["classic", "easy"],
  ["classic", "medium"],
  ["classic", "hard"],
  ["classic", "expert"],
  ["mini4", "easy"],
  ["mini4", "medium"],
  ["mini6", "easy"],
  ["mini6", "hard"],
  ["diagonal", "easy"],
  ["diagonal", "medium"],
  ["diagonal", "hard"],
  ["killer", "easy"],
  ["killer", "medium"],
  ["killer", "hard"],
  ["oddEven", "easy"],
  ["oddEven", "medium"],
  ["oddEven", "hard"],
];

const t0 = Date.now();
for (const [mode, difficulty] of cases) {
  const start = Date.now();
  const p = generatePuzzle({ mode, difficulty, seed: `${mode}-${difficulty}-alpha` });
  checkPuzzle(p, `${mode}/${difficulty}`);
  const p2 = generatePuzzle({ mode, difficulty, seed: `${mode}-${difficulty}-alpha` });
  assert(Array.from(p.givens).join("") === Array.from(p2.givens).join(""), `${mode}/${difficulty} not deterministic`);
  console.log(`ok ${mode}/${difficulty} clues=${p.clues} ${Date.now() - start}ms`);
}

const date = shanghaiDateKey(new Date("2026-12-02T08:00:00+08:00"));
assert(date === "2026-12-02", `date key ${date}`);
const diff = dailyDifficulty(new Date("2026-12-02T08:00:00+08:00")); // Wednesday
assert(diff === "hard", `Wed should be hard, got ${diff}`);
const daily1 = generatePuzzle({ mode: "classic", difficulty: diff, seed: `daily-${date}` });
const daily2 = generatePuzzle({ mode: "classic", difficulty: diff, seed: `daily-${date}` });
assert(Array.from(daily1.givens).join("") === Array.from(daily2.givens).join(""), "daily not stable");
checkPuzzle(daily1, "daily");
console.log(`ok daily ${date} ${diff} clues=${daily1.clues}`);

// many random unique checks
for (let i = 0; i < 8; i++) {
  const p = generatePuzzle({ mode: "classic", difficulty: i % 2 ? "expert" : "medium", seed: 1000 + i * 97 });
  checkPuzzle(p, `rand-${i}`);
}
console.log("ok random batch");

console.log(`all passed in ${Date.now() - t0}ms`);
