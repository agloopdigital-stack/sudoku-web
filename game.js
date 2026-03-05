// ============================================================
//  GAME CONTROLLER — state, UI, timer, hints, records
// ============================================================

const Game = (() => {
    // ---- state ----
    let puzzle = null;
    let solution = null;
    let board = null;         // current player grid
    let locked = null;        // which cells are pre-filled
    let notes = null;         // notes[r][c] = Set of numbers
    let selectedCell = null;  // [row, col]
    let difficulty = 'medium';
    let hintsLeft = 3;
    let pencilMode = false;
    let timerInterval = null;
    let elapsed = 0;          // seconds
    let gameActive = false;
    let recordsStore = {};

    // ---- DOM refs ----
    const $ = id => document.getElementById(id);

    // ---- records ----
    function loadRecords() {
        try { recordsStore = JSON.parse(localStorage.getItem('sudoku_records') || '{}'); }
        catch { recordsStore = {}; }
    }

    function saveRecord(diff, seconds) {
        if (!recordsStore[diff] || seconds < recordsStore[diff]) {
            recordsStore[diff] = seconds;
            localStorage.setItem('sudoku_records', JSON.stringify(recordsStore));
            return true; // new record!
        }
        return false;
    }

    function formatTime(s) {
        const m = Math.floor(s / 60).toString().padStart(2, '0');
        const sec = (s % 60).toString().padStart(2, '0');
        return `${m}:${sec}`;
    }

    function getRecordText(diff) {
        loadRecords();
        const r = recordsStore[diff];
        return r !== undefined ? formatTime(r) : '--:--';
    }

    // ---- timer ----
    function startTimer() {
        stopTimer();
        timerInterval = setInterval(() => {
            elapsed++;
            $('timer').textContent = formatTime(elapsed);
        }, 1000);
    }

    function stopTimer() {
        if (timerInterval) { clearInterval(timerInterval); timerInterval = null; }
    }

    // ---- board rendering ----
    function renderBoard() {
        const container = $('board');
        container.innerHTML = '';
        for (let r = 0; r < 9; r++) {
            for (let c = 0; c < 9; c++) {
                const cell = document.createElement('div');
                cell.className = 'cell';
                cell.dataset.row = r;
                cell.dataset.col = c;

                if (locked[r][c]) cell.classList.add('locked');

                // box borders
                if (r % 3 === 0) cell.classList.add('box-top');
                if (c % 3 === 0) cell.classList.add('box-left');
                if (r === 8) cell.classList.add('box-bottom');
                if (c === 8) cell.classList.add('box-right');

                cell.addEventListener('click', () => selectCell(r, c));
                container.appendChild(cell);
            }
        }
        updateAllCells();
    }

    function cellEl(r, c) {
        return document.querySelector(`.cell[data-row="${r}"][data-col="${c}"]`);
    }

    function updateAllCells() {
        for (let r = 0; r < 9; r++)
            for (let c = 0; c < 9; c++)
                updateCell(r, c);
    }

    function updateCell(r, c) {
        const el = cellEl(r, c);
        if (!el) return;
        const val = board[r][c];
        const noteSet = notes[r][c];

        el.innerHTML = '';
        el.classList.remove('error', 'hint-cell', 'filled-anim');

        if (val !== 0) {
            el.textContent = val;
            if (!locked[r][c]) {
                if (val !== solution[r][c]) el.classList.add('error');
            }
        } else if (noteSet && noteSet.size > 0) {
            const noteGrid = document.createElement('div');
            noteGrid.className = 'note-grid';
            for (let n = 1; n <= 9; n++) {
                const nd = document.createElement('span');
                nd.textContent = noteSet.has(n) ? n : '';
                noteGrid.appendChild(nd);
            }
            el.appendChild(noteGrid);
        }
    }

    // ---- selection & highlighting ----
    function selectCell(r, c) {
        if (!gameActive) return;
        SoundEngine.select();
        selectedCell = [r, c];
        highlightRelated(r, c);
    }

    function highlightRelated(r, c) {
        document.querySelectorAll('.cell').forEach(el => {
            el.classList.remove('selected', 'related', 'same-number');
        });

        const val = board[r][c];
        const boxR = Math.floor(r / 3) * 3;
        const boxC = Math.floor(c / 3) * 3;

        document.querySelectorAll('.cell').forEach(el => {
            const er = +el.dataset.row;
            const ec = +el.dataset.col;
            if (er === r && ec === c) {
                el.classList.add('selected');
            } else if (
                er === r || ec === c ||
                (Math.floor(er / 3) === Math.floor(r / 3) && Math.floor(ec / 3) === Math.floor(c / 3))
            ) {
                el.classList.add('related');
            }
            if (val !== 0 && board[er][ec] === val) {
                el.classList.add('same-number');
            }
        });
    }

    // ---- input ----
    function inputNumber(num) {
        if (!gameActive || !selectedCell) return;
        const [r, c] = selectedCell;
        if (locked[r][c]) return;

        if (pencilMode) {
            if (!notes[r][c]) notes[r][c] = new Set();
            if (notes[r][c].has(num)) notes[r][c].delete(num);
            else notes[r][c].add(num);
            board[r][c] = 0; // clear value if entering notes
            updateCell(r, c);
            return;
        }

        // clear notes for this cell
        notes[r][c] = new Set();
        board[r][c] = num;

        const el = cellEl(r, c);
        el.classList.remove('filled-anim');
        void el.offsetWidth; // reflow
        el.classList.add('filled-anim');

        if (num !== solution[r][c]) {
            SoundEngine.error();
            el.classList.add('shake');
            setTimeout(() => el.classList.remove('shake'), 500);
        } else {
            SoundEngine.place();
            clearNotesForRelated(r, c, num);
            checkCompletions(r, c);
            if (checkWin(board, solution)) {
                setTimeout(triggerVictory, 300);
            }
        }

        updateCell(r, c);
        highlightRelated(r, c);
    }

    function clearNotesForRelated(r, c, num) {
        const boxR = Math.floor(r / 3) * 3;
        const boxC = Math.floor(c / 3) * 3;
        for (let i = 0; i < 9; i++) {
            if (notes[r][i]) notes[r][i].delete(num);
            if (notes[i][c]) notes[i][c].delete(num);
        }
        for (let rr = boxR; rr < boxR + 3; rr++)
            for (let cc = boxC; cc < boxC + 3; cc++)
                if (notes[rr][cc]) notes[rr][cc].delete(num);
        updateAllCells();
    }

    function eraseCell() {
        if (!gameActive || !selectedCell) return;
        const [r, c] = selectedCell;
        if (locked[r][c]) return;
        SoundEngine.erase();
        board[r][c] = 0;
        notes[r][c] = new Set();
        updateCell(r, c);
        highlightRelated(r, c);
    }

    // ---- completions ----
    function checkCompletions(r, c) {
        let completed = false;
        if (isRowComplete(board, r)) { flashRow(r); completed = true; }
        if (isColComplete(board, c)) { flashCol(c); completed = true; }
        if (isBoxComplete(board, r, c)) { flashBox(r, c); completed = true; }
        if (completed) setTimeout(() => SoundEngine.complete(), 50);
    }

    function flashCells(cells) {
        cells.forEach((el, i) => {
            setTimeout(() => {
                el.classList.add('flash-complete');
                setTimeout(() => el.classList.remove('flash-complete'), 600);
            }, i * 20);
        });
    }

    function flashRow(r) {
        const cells = [];
        for (let c = 0; c < 9; c++) cells.push(cellEl(r, c));
        flashCells(cells);
    }

    function flashCol(c) {
        const cells = [];
        for (let r = 0; r < 9; r++) cells.push(cellEl(r, c));
        flashCells(cells);
    }

    function flashBox(r, c) {
        const br = Math.floor(r / 3) * 3;
        const bc = Math.floor(c / 3) * 3;
        const cells = [];
        for (let rr = br; rr < br + 3; rr++)
            for (let cc = bc; cc < bc + 3; cc++)
                cells.push(cellEl(rr, cc));
        flashCells(cells);
    }

    // ---- hints ----
    function useHint() {
        if (!gameActive || hintsLeft <= 0 || !selectedCell) return;
        const [r, c] = selectedCell;
        if (locked[r][c] || board[r][c] === solution[r][c]) return;

        hintsLeft--;
        $('hints-count').textContent = hintsLeft;
        if (hintsLeft === 0) $('btn-hint').classList.add('disabled');

        notes[r][c] = new Set();
        board[r][c] = solution[r][c];
        locked[r][c] = true; // treat as locked after hint

        const el = cellEl(r, c);
        el.classList.add('hint-cell');
        el.classList.add('locked');

        SoundEngine.hint();
        updateCell(r, c);
        highlightRelated(r, c);
        checkCompletions(r, c);

        if (checkWin(board, solution)) setTimeout(triggerVictory, 300);
    }

    // ---- pencil mode ----
    function togglePencil() {
        pencilMode = !pencilMode;
        $('btn-pencil').classList.toggle('active', pencilMode);
    }

    // ---- victory ----
    function triggerVictory() {
        stopTimer();
        gameActive = false;
        SoundEngine.victory();

        const isNew = saveRecord(difficulty, elapsed);
        $('modal-time').textContent = formatTime(elapsed);
        $('modal-record').textContent = isNew
            ? '🏆 Novo Recorde!'
            : `🥇 Recorde: ${formatTime(recordsStore[difficulty])}`;

        $('victory-modal').classList.add('show');
        launchConfetti();
    }

    // ---- confetti ----
    function launchConfetti() {
        const canvas = $('confetti-canvas');
        const ctx = canvas.getContext('2d');
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;

        const pieces = Array.from({ length: 120 }, () => ({
            x: Math.random() * canvas.width,
            y: Math.random() * -canvas.height,
            r: 4 + Math.random() * 8,
            d: 1 + Math.random() * 3,
            color: `hsl(${Math.random() * 360}, 90%, 65%)`,
            tilt: Math.random() * 10 - 5,
            tiltSpeed: 0.1 + Math.random() * 0.2,
            angle: 0,
        }));

        let frame = 0;
        function draw() {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            pieces.forEach(p => {
                p.angle += p.tiltSpeed;
                p.y += p.d + Math.sin(p.angle) * 0.5;
                p.x += Math.sin(p.angle) * 1.5;
                p.tilt = Math.sin(p.angle) * 12;
                if (p.y > canvas.height) {
                    p.y = -10;
                    p.x = Math.random() * canvas.width;
                }
                ctx.beginPath();
                ctx.fillStyle = p.color;
                ctx.save();
                ctx.translate(p.x, p.y);
                ctx.rotate(p.tilt * Math.PI / 180);
                ctx.fillRect(-p.r / 2, -p.r / 2, p.r, p.r * 1.5);
                ctx.restore();
            });
            frame++;
            if (frame < 240) requestAnimationFrame(draw);
            else ctx.clearRect(0, 0, canvas.width, canvas.height);
        }
        draw();
    }

    // ---- keyboard ----
    function handleKey(e) {
        if (!gameActive) return;
        if (e.key >= '1' && e.key <= '9') inputNumber(parseInt(e.key));
        else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') eraseCell();
        else if (e.key === 'p' || e.key === 'P') togglePencil();
        else if (selectedCell) {
            let [r, c] = selectedCell;
            if (e.key === 'ArrowUp') r = Math.max(0, r - 1);
            if (e.key === 'ArrowDown') r = Math.min(8, r + 1);
            if (e.key === 'ArrowLeft') c = Math.max(0, c - 1);
            if (e.key === 'ArrowRight') c = Math.min(8, c + 1);
            selectCell(r, c);
        }
    }

    // ---- start game ----
    function startGame(diff) {
        difficulty = diff;
        hintsLeft = 3;
        pencilMode = false;
        elapsed = 0;
        selectedCell = null;
        gameActive = false;

        // Show loading
        $('home-screen').classList.add('hidden');
        $('game-screen').classList.remove('hidden');
        $('timer').textContent = '00:00';
        $('hints-count').textContent = hintsLeft;
        $('btn-hint').classList.remove('disabled');
        $('btn-pencil').classList.remove('active');
        $('difficulty-label').textContent = {
            easy: '🟢 Fácil', medium: '🟡 Médio', hard: '🔴 Difícil',
            expert: '🟣 Especialista', master: '⚫ Mestre', extreme: '☠️ Extremo',
        }[diff];

        // Generate in next tick (non-blocking)
        setTimeout(() => {
            const gen = generatePuzzle(diff);
            puzzle = gen.puzzle;
            solution = gen.solution;
            board = gen.puzzle.map(r => [...r]);
            locked = gen.puzzle.map(r => r.map(v => v !== 0));
            notes = Array.from({ length: 9 }, () => Array.from({ length: 9 }, () => new Set()));

            renderBoard();

            const boardEl = $('board');
            boardEl.classList.remove('board-enter');
            void boardEl.offsetWidth;
            boardEl.classList.add('board-enter');

            gameActive = true;
            startTimer();
        }, 50);
    }

    // ---- home screen ----
    function showHome() {
        stopTimer();
        gameActive = false;
        $('game-screen').classList.add('hidden');
        $('victory-modal').classList.remove('show');
        $('home-screen').classList.remove('hidden');
        updateHomeRecords();
    }

    function updateHomeRecords() {
        ['easy', 'medium', 'hard', 'expert', 'master', 'extreme'].forEach(d => {
            const el = $(`record-${d}`);
            if (el) el.textContent = getRecordText(d);
        });
    }

    // ---- init ----
    function init() {
        loadRecords();
        updateHomeRecords();

        document.addEventListener('keydown', handleKey);

        $('btn-easy').addEventListener('click', () => startGame('easy'));
        $('btn-medium').addEventListener('click', () => startGame('medium'));
        $('btn-hard').addEventListener('click', () => startGame('hard'));
        $('btn-expert').addEventListener('click', () => startGame('expert'));
        $('btn-master').addEventListener('click', () => startGame('master'));
        $('btn-extreme').addEventListener('click', () => startGame('extreme'));

        $('btn-hint').addEventListener('click', useHint);
        $('btn-pencil').addEventListener('click', togglePencil);
        $('btn-erase').addEventListener('click', eraseCell);
        $('btn-menu').addEventListener('click', showHome);

        // number pad
        document.querySelectorAll('.num-btn').forEach(btn => {
            btn.addEventListener('click', () => inputNumber(parseInt(btn.dataset.num)));
        });

        // victory modal buttons
        $('btn-replay').addEventListener('click', () => {
            $('victory-modal').classList.remove('show');
            startGame(difficulty);
        });
        $('btn-home').addEventListener('click', showHome);

        // sound toggle
        $('btn-sound').addEventListener('click', () => {
            const on = SoundEngine.toggle();
            $('btn-sound').textContent = on ? '🔊' : '🔇';
        });
    }

    return { init };
})();

document.addEventListener('DOMContentLoaded', Game.init);
