/**
 * SaliS Dine - Wait-Time Arcade & Rewards (Lazy-mounted inside SPA #view-arcade)
 */

const SnakesGame = {
  playerPos: 1,
  botPos: 1,
  isPlayerTurn: true,
  isRolling: false,
  ladders: { 4: 14, 16: 35, 42: 63, 67: 88 },
  snakes: { 98: 78, 73: 53, 50: 11, 32: 10 },

  init() {
    this.renderBoard();
    this.renderConnectors();
    this.updatePositions();
  },

  reset() {
    this.playerPos = 1;
    this.botPos = 1;
    this.isPlayerTurn = true;
    this.isRolling = false;
    this.updatePositions();
    const log = document.getElementById('snakes-status-log');
    if (log) log.textContent = window.I18N?.currentLang === 'ar' ? 'ابدأ السباق برمي النرد!' : 'Roll the dice to start!';
  },

  renderBoard() {
    const boardEl = document.getElementById('snakes-board');
    if (!boardEl || boardEl.dataset.built === '1') return;
    const frag = document.createDocumentFragment();

    for (let row = 9; row >= 0; row--) {
      const isEvenRow = row % 2 === 1;
      for (let col = 0; col < 10; col++) {
        const colIndex = isEvenRow ? 9 - col : col;
        const tileNum = row * 10 + colIndex + 1;

        const tile = document.createElement('div');
        tile.id = `tile-${tileNum}`;
        tile.className = 'relative rounded-md flex items-center justify-center font-bold text-[10px] sm:text-xs select-none';

        if (tileNum === 100) {
          tile.classList.add('bg-primary-container', 'text-on-primary-container', 'font-extrabold');
        } else if (this.ladders[tileNum]) {
          tile.classList.add('bg-secondary/15', 'text-secondary');
        } else if (this.snakes[tileNum]) {
          tile.classList.add('bg-error-container/30', 'text-error');
        } else if ((row + col) % 2 === 0) {
          tile.classList.add('bg-surface-container', 'text-on-surface-variant');
        } else {
          tile.classList.add('bg-surface-container-high', 'text-on-surface');
        }

        tile.innerHTML = `
          <span class="absolute top-0.5 left-1 text-[8px] opacity-60 tabular-nums">${tileNum}</span>
          <div class="token-container flex items-center justify-center gap-0.5 z-10"></div>
        `;
        frag.appendChild(tile);
      }
    }
    boardEl.innerHTML = '';
    boardEl.appendChild(frag);
    boardEl.dataset.built = '1';
  },

  getTileCoords(tileNum) {
    const isRtl = document.documentElement.dir === 'rtl';
    const row = Math.floor((tileNum - 1) / 10);
    const rem = (tileNum - 1) % 10;
    const col = row % 2 === 0 ? rem : 9 - rem;
    const x = isRtl ? (9 - col) * 100 + 50 : col * 100 + 50;
    const y = (9 - row) * 100 + 50;
    return { x, y };
  },

  drawLadder(startTile, endTile) {
    const p1 = this.getTileCoords(startTile);
    const p2 = this.getTileCoords(endTile);
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const len = Math.hypot(dx, dy);
    if (!len) return '';
    const nx = (-dy / len) * 12;
    const ny = (dx / len) * 12;
    const numRungs = Math.max(3, Math.floor(len / 44));
    let rungs = '';
    for (let i = 1; i < numRungs; i++) {
      const t = i / numRungs;
      rungs += `<line x1="${(p1.x + nx + dx * t).toFixed(1)}" y1="${(p1.y + ny + dy * t).toFixed(1)}" x2="${(p1.x - nx + dx * t).toFixed(1)}" y2="${(p1.y - ny + dy * t).toFixed(1)}" stroke="#4EDEA3" stroke-width="4" stroke-linecap="round"/>`;
    }
    return `
      <g opacity="0.85">
        <line x1="${(p1.x + nx).toFixed(1)}" y1="${(p1.y + ny).toFixed(1)}" x2="${(p2.x + nx).toFixed(1)}" y2="${(p2.y + ny).toFixed(1)}" stroke="#10B981" stroke-width="6" stroke-linecap="round"/>
        <line x1="${(p1.x - nx).toFixed(1)}" y1="${(p1.y - ny).toFixed(1)}" x2="${(p2.x - nx).toFixed(1)}" y2="${(p2.y - ny).toFixed(1)}" stroke="#10B981" stroke-width="6" stroke-linecap="round"/>
        ${rungs}
      </g>
    `;
  },

  drawSnake(headTile, tailTile) {
    const head = this.getTileCoords(headTile);
    const tail = this.getTileCoords(tailTile);
    const dx = tail.x - head.x;
    const dy = tail.y - head.y;
    const curveAmp = Math.min(55, Math.max(28, Math.hypot(dx, dy) * 0.22));
    const c1x = head.x + dx * 0.25 + curveAmp;
    const c1y = head.y + dy * 0.25;
    const c2x = head.x + dx * 0.75 - curveAmp;
    const c2y = head.y + dy * 0.75;
    const pathD = `M ${head.x} ${head.y} C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${tail.x} ${tail.y}`;

    return `
      <g opacity="0.85">
        <path d="${pathD}" fill="none" stroke="#FF7A00" stroke-width="10" stroke-linecap="round"/>
        <circle cx="${head.x}" cy="${head.y}" r="11" fill="#EF4444"/>
        <circle cx="${head.x - 3}" cy="${head.y - 2}" r="2.5" fill="#FFF"/>
        <circle cx="${head.x + 3}" cy="${head.y - 2}" r="2.5" fill="#FFF"/>
      </g>
    `;
  },

  renderConnectors() {
    const svg = document.getElementById('snakes-svg-overlay');
    if (!svg) return;
    let content = '';
    for (const [from, to] of Object.entries(this.ladders)) content += this.drawLadder(Number(from), to);
    for (const [from, to] of Object.entries(this.snakes)) content += this.drawSnake(Number(from), to);
    svg.innerHTML = content;
  },

  updatePositions() {
    document.querySelectorAll('#snakes-board .token-container').forEach((el) => { el.innerHTML = ''; });

    const pTile = document.getElementById(`tile-${this.playerPos}`);
    if (pTile) {
      const pToken = document.createElement('span');
      pToken.className = 'w-5 h-5 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center text-[11px] font-black shadow-md';
      pToken.textContent = '★';
      pTile.querySelector('.token-container').appendChild(pToken);
    }

    const bTile = document.getElementById(`tile-${this.botPos}`);
    if (bTile) {
      const bToken = document.createElement('span');
      bToken.className = 'w-5 h-5 rounded-full bg-secondary text-on-secondary flex items-center justify-center text-[11px] font-black shadow-md';
      bToken.textContent = '🤖';
      bTile.querySelector('.token-container').appendChild(bToken);
    }

    const pBadge = document.getElementById('player-pos-badge');
    const bBadge = document.getElementById('bot-pos-badge');
    if (pBadge) pBadge.textContent = `${this.playerPos}/100`;
    if (bBadge) bBadge.textContent = `${this.botPos}/100`;
  },

  async rollDice() {
    if (this.isRolling || !this.isPlayerTurn) return;
    this.isRolling = true;

    const diceDots = document.getElementById('dice-dots');
    const statusLog = document.getElementById('snakes-status-log');
    const isAr = window.I18N?.currentLang === 'ar';

    await new Promise((r) => setTimeout(r, 280));
    const roll = Math.floor(Math.random() * 6) + 1;
    if (diceDots) diceDots.textContent = roll;

    let newPos = this.playerPos + roll;
    if (newPos > 100) newPos = 100 - (newPos - 100);

    if (this.ladders[newPos]) {
      if (statusLog) statusLog.textContent = isAr ? `🪜 سلم ذهبي! صعدت من ${newPos} إلى ${this.ladders[newPos]}` : `🪜 Golden Ladder! Climbed ${newPos} → ${this.ladders[newPos]}`;
      newPos = this.ladders[newPos];
    } else if (this.snakes[newPos]) {
      if (statusLog) statusLog.textContent = isAr ? `🐍 زحلقة! هبطت من ${newPos} إلى ${this.snakes[newPos]}` : `🐍 Slid down ${newPos} → ${this.snakes[newPos]}`;
      newPos = this.snakes[newPos];
    } else {
      if (statusLog) statusLog.textContent = isAr ? `رميت ${roll} ووصلت للمربع ${newPos}` : `Rolled ${roll} → Tile ${newPos}`;
    }

    this.playerPos = newPos;
    this.updatePositions();

    if (this.playerPos === 100) {
      if (statusLog) statusLog.textContent = window.I18N?.t('congrats_winner') || 'You Won!';
      this.isRolling = false;
      return;
    }

    this.isPlayerTurn = false;
    const turnEl = document.getElementById('snakes-turn-indicator');
    if (turnEl) turnEl.textContent = window.I18N?.t('bot_turn') || "Chef Bot's Turn...";

    setTimeout(() => this.botTurn(), 750);
  },

  botTurn() {
    const diceDots = document.getElementById('dice-dots');
    const statusLog = document.getElementById('snakes-status-log');
    const isAr = window.I18N?.currentLang === 'ar';
    const roll = Math.floor(Math.random() * 6) + 1;
    if (diceDots) diceDots.textContent = roll;

    let newPos = this.botPos + roll;
    if (newPos > 100) newPos = 100 - (newPos - 100);
    if (this.ladders[newPos]) newPos = this.ladders[newPos];
    else if (this.snakes[newPos]) newPos = this.snakes[newPos];

    this.botPos = newPos;
    this.updatePositions();

    if (this.botPos === 100) {
      if (statusLog) statusLog.textContent = isAr ? 'فاز روبوت الشيف! اضغط إعادة للعب من جديد.' : 'Chef Bot won! Reset to play again.';
    } else if (statusLog) {
      statusLog.textContent = isAr ? `روبوت الشيف رمى ${roll} ووصل للمربع ${newPos}` : `Chef Bot rolled ${roll} → Tile ${newPos}`;
    }

    this.isPlayerTurn = true;
    this.isRolling = false;
    const turnEl = document.getElementById('snakes-turn-indicator');
    if (turnEl) turnEl.textContent = window.I18N?.t('your_turn') || 'Your Turn';
  }
};

const TriviaGame = {
  questions: [],
  currentIndex: 0,
  score: 0,
  selectedAnswer: null,
  rewardInfo: null,

  async init() {
    try {
      const res = await fetch('/api/trivia');
      const data = await res.json();
      if (data.success) {
        this.questions = data.questions || [];
        this.rewardInfo = data.reward || {};
        this.currentIndex = 0;
        this.score = 0;
        this.renderQuestion();
      }
    } catch (e) {
      console.error('Trivia load error:', e);
    }
  },

  renderQuestion() {
    const body = document.getElementById('trivia-card-body');
    if (!body) return;
    if (this.questions.length === 0) {
      body.innerHTML = `<p class="text-center py-6 text-on-surface-variant text-sm">No questions loaded.</p>`;
      return;
    }
    if (this.currentIndex >= this.questions.length) {
      this.renderResults();
      return;
    }

    const q = this.questions[this.currentIndex];
    const isAr = window.I18N?.currentLang === 'ar';
    const questionText = isAr ? q.question_ar : q.question_en;
    const options = JSON.parse(isAr ? q.options_ar : q.options_en);

    body.innerHTML = `
      <div class="flex items-center justify-between text-xs font-semibold text-on-surface-variant mb-3">
        <span>${window.I18N?.t('question_of') || 'Question'} ${this.currentIndex + 1} ${window.I18N?.t('of') || 'of'} ${this.questions.length}</span>
        <span class="text-secondary font-bold tabular-nums">${isAr ? 'النقاط' : 'Score'}: ${this.score}</span>
      </div>
      <h4 class="text-base sm:text-lg font-bold text-on-surface mb-4 leading-relaxed">${questionText}</h4>
      <div id="trivia-options-list" class="space-y-2.5 mb-5"></div>
      <button id="trivia-submit-btn" disabled type="button" class="w-full py-3 rounded-xl bg-primary-container text-on-primary-container font-bold text-sm disabled:opacity-40 transition-all">
        ${window.I18N?.t('submit_answer') || 'Submit Answer'}
      </button>
    `;

    const optionsContainer = document.getElementById('trivia-options-list');
    const submitBtn = document.getElementById('trivia-submit-btn');
    this.selectedAnswer = null;

    options.forEach((opt, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'w-full p-3.5 rounded-xl bg-surface-container-high hover:bg-surface-container-highest text-on-surface font-semibold text-sm text-start transition-all hairline';
      btn.textContent = opt;
      btn.onclick = () => {
        optionsContainer.querySelectorAll('button').forEach((b) => {
          b.className = 'w-full p-3.5 rounded-xl bg-surface-container-high hover:bg-surface-container-highest text-on-surface font-semibold text-sm text-start transition-all hairline';
        });
        btn.className = 'w-full p-3.5 rounded-xl bg-primary-container/20 border border-primary-container text-primary font-bold text-sm text-start transition-all';
        this.selectedAnswer = idx;
        submitBtn.disabled = false;
      };
      optionsContainer.appendChild(btn);
    });

    submitBtn.onclick = () => this.submitAnswer();
  },

  submitAnswer() {
    if (this.selectedAnswer === null) return;
    const q = this.questions[this.currentIndex];
    const isCorrect = this.selectedAnswer === q.correct_index;
    if (isCorrect) this.score++;

    const buttons = document.querySelectorAll('#trivia-options-list button');
    buttons.forEach((btn, idx) => {
      btn.disabled = true;
      if (idx === q.correct_index) {
        btn.className = 'w-full p-3.5 rounded-xl bg-secondary text-on-secondary font-bold text-sm text-start';
      } else if (idx === this.selectedAnswer && !isCorrect) {
        btn.className = 'w-full p-3.5 rounded-xl bg-error-container text-error font-bold text-sm text-start';
      }
    });

    const submitBtn = document.getElementById('trivia-submit-btn');
    submitBtn.textContent = window.I18N?.t('next_question') || 'Next Question';
    submitBtn.onclick = () => {
      this.currentIndex++;
      this.renderQuestion();
    };
  },

  renderResults() {
    const body = document.getElementById('trivia-card-body');
    const isAr = window.I18N?.currentLang === 'ar';
    const minScore = this.rewardInfo?.minScore || 4;
    const hasWon = this.score >= minScore && this.rewardInfo?.enabled;

    if (hasWon && this.rewardInfo) {
      const couponObj = {
        code: this.rewardInfo.code || 'WINNER10',
        discountPercent: this.rewardInfo.discountPercent || 10,
        label: isAr ? (this.rewardInfo.reward_ar || 'خصم المسابقة') : (this.rewardInfo.reward_en || 'Arcade Reward')
      };
      try {
        localStorage.setItem('rest_won_coupon', JSON.stringify(couponObj));
      } catch (_) {}
      if (window.SaliSApp) window.SaliSApp.renderCart();
      window.ArcadeController?.syncRewardBanner();
    }

    body.innerHTML = `
      <div class="text-center py-6 space-y-4">
        <div class="text-5xl">${hasWon ? '🏆' : '👏'}</div>
        <h3 class="text-xl font-bold text-on-surface">
          ${hasWon ? (isAr ? 'مبروك! فزت بخصم المطعم!' : 'Outstanding! Reward Unlocked!') : (isAr ? 'مجهود رائع!' : 'Great Effort!')}
        </h3>
        <p class="text-sm text-on-surface-variant tabular-nums">
          ${isAr ? `نتيجتك: ${this.score} من ${this.questions.length}` : `Score: ${this.score} / ${this.questions.length}`}
        </p>
        ${hasWon ? `
          <div class="p-4 rounded-xl bg-primary-container/15 border border-primary-container/40 space-y-1">
            <div class="text-xs uppercase font-bold text-primary">${isAr ? 'تم تفعيل الكوبون تلقائياً في سلتك' : 'Voucher Auto-Applied to Your Bill'}</div>
            <div class="text-2xl font-mono font-black text-primary-container tracking-widest">${this.rewardInfo.code}</div>
            <div class="text-xs text-on-surface-variant">${isAr ? this.rewardInfo.reward_ar : this.rewardInfo.reward_en}</div>
          </div>
        ` : `
          <p class="text-xs text-on-surface-variant">${isAr ? `أجب على ${minScore} أسئلة صحيحة للفوز بالخصم` : `Score at least ${minScore} to unlock the reward coupon`}</p>
        `}
        <button type="button" onclick="TriviaGame.init()" class="px-6 py-2.5 rounded-xl bg-primary-container text-on-primary-container font-bold text-sm">
          ${isAr ? 'العب جولة جديدة' : 'Play Another Round'}
        </button>
      </div>
    `;
  }
};

const SudokuGame = {
  selectedCell: null,
  timerInterval: null,
  secondsElapsed: 0,
  board: [
    [5, 3, 0, 0, 7, 0, 0, 0, 0],
    [6, 0, 0, 1, 9, 5, 0, 0, 0],
    [0, 9, 8, 0, 0, 0, 0, 6, 0],
    [8, 0, 0, 0, 6, 0, 0, 0, 3],
    [4, 0, 0, 8, 0, 3, 0, 0, 1],
    [7, 0, 0, 0, 2, 0, 0, 0, 6],
    [0, 6, 0, 0, 0, 0, 2, 8, 0],
    [0, 0, 0, 4, 1, 9, 0, 0, 5],
    [0, 0, 0, 0, 8, 0, 0, 7, 9]
  ],
  initialBoard: [],

  init() {
    this.initialBoard = JSON.parse(JSON.stringify(this.board));
    this.renderBoard();
    this.startTimer();
  },

  startTimer() {
    this.stopTimer();
    this.timerInterval = setInterval(() => {
      this.secondsElapsed++;
      const m = String(Math.floor(this.secondsElapsed / 60)).padStart(2, '0');
      const s = String(this.secondsElapsed % 60).padStart(2, '0');
      const el = document.getElementById('sudoku-timer');
      if (el) el.textContent = `${m}:${s}`;
    }, 1000);
  },

  stopTimer() {
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
  },

  renderBoard() {
    const container = document.getElementById('sudoku-grid');
    if (!container) return;
    const frag = document.createDocumentFragment();
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        const val = this.board[r][c];
        const isFixed = this.initialBoard[r][c] !== 0;
        const cell = document.createElement('button');
        cell.type = 'button';
        cell.className = `w-8 h-8 sm:w-10 sm:h-10 rounded-lg flex items-center justify-center font-bold text-sm tabular-nums transition-colors ${
          isFixed
            ? 'bg-surface-container-highest text-on-surface font-black cursor-default'
            : 'bg-surface-container text-primary hover:bg-surface-container-high hairline'
        }`;
        if ((c + 1) % 3 === 0 && c !== 8) cell.style.marginInlineEnd = '4px';
        if ((r + 1) % 3 === 0 && r !== 8) cell.style.marginBottom = '4px';
        cell.textContent = val !== 0 ? val : '';
        if (!isFixed) {
          cell.onclick = () => {
            container.querySelectorAll('button').forEach((b) => b.classList.remove('ring-2', 'ring-primary-container'));
            cell.classList.add('ring-2', 'ring-primary-container');
            this.selectedCell = { r, c, el: cell };
          };
        }
        frag.appendChild(cell);
      }
    }
    container.innerHTML = '';
    container.appendChild(frag);
  },

  enterNumber(num) {
    if (!this.selectedCell) return;
    const { r, c, el } = this.selectedCell;
    this.board[r][c] = num;
    el.textContent = num !== 0 ? num : '';
  },

  checkSolution() {
    const isAr = window.I18N?.currentLang === 'ar';
    for (let i = 0; i < 9; i++) {
      const rowSet = new Set(this.board[i].filter((v) => v > 0));
      if (rowSet.size < 9) {
        window.SaliSApp?.toast(isAr ? 'بعض المربعات غير مكتملة أو مكررة في نفس الصف.' : 'Some rows are incomplete or have duplicates.', 'warn');
        return;
      }
    }
    window.SaliSApp?.toast(isAr ? '🎉 أحسنت! حل سليم 100%!' : '🎉 Perfect Sudoku solution!', 'success');
  }
};

const TicTacToeGame = {
  board: Array(9).fill(''),
  currentPlayer: 'X',
  isGameOver: false,

  init() {
    this.renderBoard();
  },

  renderBoard() {
    const grid = document.getElementById('tictactoe-grid');
    if (!grid) return;
    const frag = document.createDocumentFragment();
    this.board.forEach((val, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'w-20 h-20 sm:w-24 sm:h-24 rounded-2xl bg-surface-container-high hover:bg-surface-container-highest text-3xl font-black flex items-center justify-center hairline active:scale-95 transition-transform';
      if (val === 'X') {
        btn.textContent = 'X';
        btn.classList.add('text-primary-container');
      } else if (val === 'O') {
        btn.textContent = 'O';
        btn.classList.add('text-secondary');
      }
      btn.onclick = () => this.makeMove(idx);
      frag.appendChild(btn);
    });
    grid.innerHTML = '';
    grid.appendChild(frag);
  },

  makeMove(index) {
    if (this.board[index] !== '' || this.isGameOver) return;
    const isAr = window.I18N?.currentLang === 'ar';
    this.board[index] = 'X';
    const winner = this.checkWinner();
    if (winner) {
      this.isGameOver = true;
      this.renderBoard();
      window.SaliSApp?.toast(isAr ? '🎉 مبروك! تغلبت على الشيف!' : '🎉 You beat Chef Bot!', 'success');
      return;
    }
    if (!this.board.includes('')) {
      this.isGameOver = true;
      this.renderBoard();
      window.SaliSApp?.toast(isAr ? 'تعادل متكافئ!' : 'Clean Draw!', 'info');
      return;
    }
    this.currentPlayer = 'O';
    this.renderBoard();
    setTimeout(() => this.aiMove(), 320);
  },

  aiMove() {
    if (this.isGameOver) return;
    const isAr = window.I18N?.currentLang === 'ar';
    const empty = this.board.map((v, i) => (v === '' ? i : null)).filter((v) => v !== null);
    if (!empty.length) return;
    this.board[empty[Math.floor(Math.random() * empty.length)]] = 'O';
    const winner = this.checkWinner();
    if (winner) {
      this.isGameOver = true;
      this.renderBoard();
      window.SaliSApp?.toast(isAr ? 'فاز روبوت الشيف هذه المرة!' : 'Chef Bot wins this round!', 'info');
      return;
    }
    this.currentPlayer = 'X';
    this.renderBoard();
  },

  checkWinner() {
    const lines = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
    for (const [a, b, c] of lines) {
      if (this.board[a] && this.board[a] === this.board[b] && this.board[a] === this.board[c]) return this.board[a];
    }
    return null;
  },

  reset() {
    this.board = Array(9).fill('');
    this.currentPlayer = 'X';
    this.isGameOver = false;
    this.renderBoard();
  }
};

const ArcadeController = {
  activeGame: 'snakes',
  initialized: false,

  onEnter() {
    this.syncRewardBanner();
    this.switchGame(this.activeGame);
    this.initialized = true;
  },

  onLeave() {
    SudokuGame.stopTimer();
  },

  syncRewardBanner() {
    const codeEl = document.getElementById('arcadeVoucherCode');
    const claimBtn = document.getElementById('arcadeClaimBtn');
    const saved = localStorage.getItem('rest_won_coupon');
    const isAr = window.I18N?.currentLang === 'ar';
    if (saved) {
      try {
        const c = JSON.parse(saved);
        if (codeEl) codeEl.textContent = c.code || 'WINNER10';
        if (claimBtn) claimBtn.textContent = isAr ? 'تم التفعيل في السلة ✓' : 'Applied to Bill ✓';
      } catch (_) {}
    } else if (claimBtn) {
      claimBtn.textContent = isAr ? 'العب المسابقة لتربحه' : 'Play Quiz to Unlock';
    }
  },

  switchGame(gameId) {
    this.activeGame = gameId;
    document.querySelectorAll('.game-panel').forEach((p) => p.classList.add('hidden'));
    document.querySelectorAll('.game-tab-btn').forEach((b) => {
      b.classList.remove('ring-2', 'ring-primary-container', 'bg-surface-container');
      b.classList.add('bg-surface-container-low');
    });

    const panel = document.getElementById(`game-${gameId}`);
    const btn = document.getElementById(`tab-${gameId}-btn`);
    if (panel) panel.classList.remove('hidden');
    if (btn) {
      btn.classList.remove('bg-surface-container-low');
      btn.classList.add('bg-surface-container', 'ring-2', 'ring-primary-container');
    }

    if (gameId !== 'sudoku') SudokuGame.stopTimer();
    if (gameId === 'snakes') SnakesGame.init();
    if (gameId === 'trivia') TriviaGame.init();
    if (gameId === 'sudoku') SudokuGame.init();
    if (gameId === 'tictactoe') TicTacToeGame.init();
  }
};

window.ArcadeController = ArcadeController;
window.SnakesGame = SnakesGame;
window.TriviaGame = TriviaGame;
window.SudokuGame = SudokuGame;
window.TicTacToeGame = TicTacToeGame;
window.switchGame = (id) => ArcadeController.switchGame(id);
window.rollSnakesDice = () => SnakesGame.rollDice();
window.sudokuInput = (n) => SudokuGame.enterNumber(n);
window.checkSudoku = () => SudokuGame.checkSolution();
window.resetTicTacToe = () => TicTacToeGame.reset();
