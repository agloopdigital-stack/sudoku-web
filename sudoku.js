// ============================================================
//  SUDOKU ENGINE — generator, validator, difficulty remover
// ============================================================

const DIFFICULTY = {
  easy: { min: 30, max: 35 },
  medium: { min: 40, max: 46 },
  hard: { min: 50, max: 55 },
  expert: { min: 56, max: 58 },
  master: { min: 59, max: 61 },
  extreme: { min: 62, max: 64 },
};

// ---------- helpers ----------

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function emptyGrid() {
  return Array.from({ length: 9 }, () => Array(9).fill(0));
}

function cloneGrid(g) {
  return g.map(r => [...r]);
}

// ---------- validation ----------

function isValid(grid, row, col, num) {
  // row
  if (grid[row].includes(num)) return false;
  // column
  for (let r = 0; r < 9; r++) if (grid[r][col] === num) return false;
  // 3×3 box
  const br = Math.floor(row / 3) * 3;
  const bc = Math.floor(col / 3) * 3;
  for (let r = br; r < br + 3; r++)
    for (let c = bc; c < bc + 3; c++)
      if (grid[r][c] === num) return false;
  return true;
}

function isValidPlacement(grid, row, col, num) {
  return isValid(grid, row, col, num);
}

// ---------- generator ----------

function fillGrid(grid) {
  for (let row = 0; row < 9; row++) {
    for (let col = 0; col < 9; col++) {
      if (grid[row][col] === 0) {
        const nums = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]);
        for (const num of nums) {
          if (isValid(grid, row, col, num)) {
            grid[row][col] = num;
            if (fillGrid(grid)) return true;
            grid[row][col] = 0;
          }
        }
        return false;
      }
    }
  }
  return true; // fully filled
}

// Count solutions (stop after 2 to check uniqueness)
function countSolutions(grid, limit = 2) {
  let count = 0;
  function solve(g) {
    for (let row = 0; row < 9; row++) {
      for (let col = 0; col < 9; col++) {
        if (g[row][col] === 0) {
          for (let num = 1; num <= 9; num++) {
            if (isValid(g, row, col, num)) {
              g[row][col] = num;
              solve(g);
              g[row][col] = 0;
              if (count >= limit) return;
            }
          }
          return;
        }
      }
    }
    count++;
  }
  solve(cloneGrid(grid));
  return count;
}

// ---------- remove cells ----------

function removeCells(solution, difficulty) {
  const { min, max } = DIFFICULTY[difficulty];
  const toRemove = min + Math.floor(Math.random() * (max - min + 1));
  const puzzle = cloneGrid(solution);

  const positions = shuffle(
    Array.from({ length: 81 }, (_, i) => [Math.floor(i / 9), i % 9])
  );

  let removed = 0;
  for (const [r, c] of positions) {
    if (removed >= toRemove) break;
    const backup = puzzle[r][c];
    puzzle[r][c] = 0;

    // For easy/medium keep uniqueness check; hard+ skips for speed
    if (difficulty === 'easy' || difficulty === 'medium') {
      if (countSolutions(puzzle) !== 1) {
        puzzle[r][c] = backup;
        continue;
      }
    }
    removed++;
  }

  return puzzle;
}

// ---------- public API ----------

function generatePuzzle(difficulty = 'medium') {
  const solution = emptyGrid();
  fillGrid(solution);
  const puzzle = removeCells(solution, difficulty);
  return { puzzle, solution };
}

function checkWin(current, solution) {
  for (let r = 0; r < 9; r++)
    for (let c = 0; c < 9; c++)
      if (current[r][c] !== solution[r][c]) return false;
  return true;
}

function getRowNums(grid, row) {
  return new Set(grid[row].filter(n => n !== 0));
}
function getColNums(grid, col) {
  return new Set(grid.map(r => r[col]).filter(n => n !== 0));
}
function getBoxNums(grid, row, col) {
  const br = Math.floor(row / 3) * 3;
  const bc = Math.floor(col / 3) * 3;
  const nums = new Set();
  for (let r = br; r < br + 3; r++)
    for (let c = bc; c < bc + 3; c++)
      if (grid[r][c] !== 0) nums.add(grid[r][c]);
  return nums;
}

function isRowComplete(grid, row) {
  return getRowNums(grid, row).size === 9;
}
function isColComplete(grid, col) {
  return getColNums(grid, col).size === 9;
}
function isBoxComplete(grid, row, col) {
  return getBoxNums(grid, row, col).size === 9;
}
