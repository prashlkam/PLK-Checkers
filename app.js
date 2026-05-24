/**
 * Plk Checkers - Core Application Script
 * Highly optimized rule engine, Minimax AI, Web Audio Synthesizer, and Canvas particle renderer.
 */

// ==========================================
// 1. GAME CONSTANTS & STATE
// ==========================================
const BOARD_SIZE = 8;

const State = {
  // Board matrix: null or { player: 1|2, king: boolean }
  board: Array(BOARD_SIZE).fill(null).map(() => Array(BOARD_SIZE).fill(null)),
  turn: 1,                 // 1 = Red (Player 1), 2 = Silver (Player 2)
  selectedPiece: null,     // { r, c }
  activeJumper: null,      // { r, c } - Locked piece if in middle of multi-jump
  validMoves: [],          // Current list of valid moves for selected piece/board
  
  // Game mode configuration
  settings: {
    opponentMode: 'ai',    // 'ai' | 'local'
    difficulty: 'medium',   // 'easy' | 'medium' | 'hard'
    mandatoryJumps: true,
    theme: 'theme-classic',
    sound: true
  },
  
  // History lists for Undo/Redo
  history: [],             // Array of deep-cloned states
  redoStack: [],
  
  // Stats
  gameActive: false,
  timerSeconds: 0,
  timerInterval: null,
  movesCount: 0,
  lastMove: null           // { from: {r,c}, to: {r,c} } - For visual highlighting
};

// ==========================================
// 1.5. AUTHENTICATION & STATS STORE
// ==========================================
const AuthManager = {
  getUsers() {
    try {
      const uJson = localStorage.getItem('aether_checkers_users');
      return uJson ? JSON.parse(uJson) : {};
    } catch (e) {
      return {};
    }
  },

  saveUsers(users) {
    localStorage.setItem('aether_checkers_users', JSON.stringify(users));
  },

  getCurrentUser() {
    return sessionStorage.getItem('aether_checkers_session_user') || null;
  },

  setCurrentUser(username) {
    if (username) {
      sessionStorage.setItem('aether_checkers_session_user', username);
    } else {
      sessionStorage.removeItem('aether_checkers_session_user');
    }
  },

  getGuestStats() {
    try {
      const gJson = localStorage.getItem('aether_checkers_guest_stats');
      return gJson ? JSON.parse(gJson) : { matches: 0, wins: 0, losses: 0 };
    } catch (e) {
      return { matches: 0, wins: 0, losses: 0 };
    }
  },

  saveGuestStats(stats) {
    localStorage.setItem('aether_checkers_guest_stats', JSON.stringify(stats));
  },

  register(username, password) {
    username = username.trim();
    if (!username || !password) return { success: false, message: "Username and password are required." };
    if (username.toLowerCase() === 'guest') return { success: false, message: "Username 'Guest' is reserved." };

    const users = this.getUsers();
    if (users[username.toLowerCase()]) {
      return { success: false, message: "Username is already taken." };
    }

    users[username.toLowerCase()] = {
      username: username,
      password: password,
      stats: { matches: 0, wins: 0, losses: 0 }
    };
    this.saveUsers(users);
    return { success: true };
  },

  login(username, password) {
    username = username.trim();
    if (!username || !password) return { success: false, message: "Username and password are required." };

    const users = this.getUsers();
    const user = users[username.toLowerCase()];
    if (!user || user.password !== password) {
      return { success: false, message: "Invalid username or password." };
    }

    this.setCurrentUser(user.username);
    return { success: true, user: user };
  },

  logout() {
    this.setCurrentUser(null);
  },

  getUserStats(username) {
    if (!username || username === 'Guest') {
      return this.getGuestStats();
    }
    const users = this.getUsers();
    const user = users[username.toLowerCase()];
    return user ? user.stats : { matches: 0, wins: 0, losses: 0 };
  },

  recordMatchResult(username, didWin) {
    if (!username || username === 'Guest') {
      const gStats = this.getGuestStats();
      gStats.matches++;
      if (didWin) gStats.wins++;
      else gStats.losses++;
      this.saveGuestStats(gStats);
      return gStats;
    }

    const users = this.getUsers();
    const user = users[username.toLowerCase()];
    if (user) {
      user.stats.matches++;
      if (didWin) user.stats.wins++;
      else user.stats.losses++;
      this.saveUsers(users);
      return user.stats;
    }
    return null;
  }
};

// ==========================================
// 2. AUDIO SYNTHESIS ENGINE
// ==========================================
const AudioSynth = {
  ctx: null,

  init() {
    if (this.ctx) return;
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch (e) {
      console.warn("Web Audio not supported in this browser.", e);
    }
  },

  play(type) {
    if (!State.settings.sound) return;
    this.init();
    if (!this.ctx) return;

    // Resume context if suspended (browser security)
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }

    const t = this.ctx.currentTime;
    
    switch (type) {
      case 'select': {
        // Short high-frequency pluck
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(600, t);
        osc.frequency.exponentialRampToValueAtTime(1000, t + 0.05);
        gain.gain.setValueAtTime(0.08, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 0.08);
        break;
      }
      case 'move': {
        // Soft slide sweeping down
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(300, t);
        osc.frequency.exponentialRampToValueAtTime(180, t + 0.15);
        gain.gain.setValueAtTime(0.12, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 0.15);
        break;
      }
      case 'capture': {
        // Explosive synth pop
        const osc = this.ctx.createOscillator();
        const oscNoise = this.ctx.createOscillator(); // simpler noise approximation
        const gain = this.ctx.createGain();
        
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(250, t);
        osc.frequency.linearRampToValueAtTime(80, t + 0.2);
        
        gain.gain.setValueAtTime(0.15, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
        
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 0.25);
        break;
      }
      case 'crown': {
        // Rising arpeggio (C Major)
        const notes = [261.63, 329.63, 392.00, 523.25]; // C4, E4, G4, C5
        notes.forEach((freq, idx) => {
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, t + idx * 0.08);
          gain.gain.setValueAtTime(0.08, t + idx * 0.08);
          gain.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.08 + 0.2);
          osc.connect(gain);
          gain.connect(this.ctx.destination);
          osc.start(t + idx * 0.08);
          osc.stop(t + idx * 0.08 + 0.2);
        });
        break;
      }
      case 'victory': {
        // Grand major chime
        const chords = [261.63, 329.63, 392.00, 523.25, 659.25]; // C major 7/9 vibes
        chords.forEach((freq) => {
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, t);
          osc.frequency.exponentialRampToValueAtTime(freq * 1.01, t + 1.2);
          gain.gain.setValueAtTime(0.06, t);
          gain.gain.exponentialRampToValueAtTime(0.001, t + 1.2);
          osc.connect(gain);
          gain.connect(this.ctx.destination);
          osc.start(t);
          osc.stop(t + 1.2);
        });
        break;
      }
      case 'defeat': {
        // Gloomy minor descent
        const chords = [196.00, 233.08, 293.66, 392.00]; // G minor
        chords.forEach((freq, idx) => {
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, t + idx * 0.1);
          osc.frequency.linearRampToValueAtTime(freq * 0.8, t + idx * 0.1 + 0.6);
          gain.gain.setValueAtTime(0.08, t + idx * 0.1);
          gain.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.1 + 0.6);
          osc.connect(gain);
          gain.connect(this.ctx.destination);
          osc.start(t + idx * 0.1);
          osc.stop(t + idx * 0.1 + 0.6);
        });
        break;
      }
    }
  }
};

// ==========================================
// 3. CANVAS PARTICLE SYSTEM
// ==========================================
const Particles = {
  canvas: null,
  ctx: null,
  pool: [],
  isActive: false,

  init() {
    this.canvas = document.getElementById('particle-canvas');
    if (!this.canvas) return;
    this.ctx = this.canvas.getContext('2d');
    this.resize();
    window.addEventListener('resize', () => this.resize());
  },

  resize() {
    if (!this.canvas) return;
    const rect = this.canvas.getBoundingClientRect();
    this.canvas.width = rect.width * window.devicePixelRatio;
    this.canvas.height = rect.height * window.devicePixelRatio;
    if (this.ctx) {
      this.ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
    }
  },

  spawnCapture(x, y, colorStr) {
    const count = 35;
    const baseColor = colorStr === 'red' ? '#ef4444' : '#e2e8f0';
    const altColor = colorStr === 'red' ? '#b91c1c' : '#94a3b8';
    
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.5 + Math.random() * 4;
      this.pool.push({
        x: x,
        y: y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1.0, // bias upward
        size: 3 + Math.random() * 5,
        alpha: 1.0,
        decay: 0.02 + Math.random() * 0.03,
        gravity: 0.12,
        color: Math.random() > 0.4 ? baseColor : altColor
      });
    }
    this.startLoop();
  },

  spawnCrowning(x, y) {
    const count = 45;
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.0 + Math.random() * 3.5;
      this.pool.push({
        x: x,
        y: y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1.5,
        size: 2 + Math.random() * 4,
        alpha: 1.0,
        decay: 0.015 + Math.random() * 0.02,
        gravity: 0.05,
        color: '#fbbf24' // gold sparkle
      });
    }
    this.startLoop();
  },

  startLoop() {
    if (this.isActive) return;
    this.isActive = true;
    const loop = () => {
      if (this.pool.length === 0) {
        this.isActive = false;
        this.clear();
        return;
      }
      this.updateAndDraw();
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  },

  clear() {
    if (!this.ctx || !this.canvas) return;
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  },

  updateAndDraw() {
    if (!this.ctx || !this.canvas) return;
    
    // Get logical width/height (independent of retina scaling)
    const w = this.canvas.width / window.devicePixelRatio;
    const h = this.canvas.height / window.devicePixelRatio;
    
    this.ctx.clearRect(0, 0, w, h);
    
    for (let i = this.pool.length - 1; i >= 0; i--) {
      const p = this.pool[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += p.gravity;
      p.alpha -= p.decay;
      
      if (p.alpha <= 0) {
        this.pool.splice(i, 1);
        continue;
      }
      
      this.ctx.save();
      this.ctx.globalAlpha = p.alpha;
      this.ctx.fillStyle = p.color;
      this.ctx.beginPath();
      this.ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      this.ctx.fill();
      // add a tiny glow to gold sparkles
      if (p.color === '#fbbf24') {
        this.ctx.shadowBlur = 6;
        this.ctx.shadowColor = '#fbbf24';
      }
      this.ctx.restore();
    }
  }
};

// ==========================================
// 4. CORE RULES ENGINE
// ==========================================
const RulesEngine = {
  
  initializeBoard(board) {
    // Empty the board
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        board[r][c] = null;
      }
    }
    
    // Standard starting positions (P1 / Red at bottom, P2 / Silver at top)
    // Dark cells only: (r + c) % 2 === 1
    // Player 2 starts on rows 0, 1, 2
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        if ((r + c) % 2 === 1) {
          board[r][c] = { player: 2, king: false };
        }
      }
    }
    // Player 1 starts on rows 5, 6, 7
    for (let r = 5; r < 8; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        if ((r + c) % 2 === 1) {
          board[r][c] = { player: 1, king: false };
        }
      }
    }
  },

  cloneBoard(board) {
    return board.map(row => row.map(cell => cell ? { ...cell } : null));
  },

  isOutOfBounds(r, c) {
    return r < 0 || r >= BOARD_SIZE || c < 0 || c >= BOARD_SIZE;
  },

  /**
   * Scans the board to find ALL valid moves for a player.
   * If mandatory jumps is enabled, it filters out regular moves if jumps exist.
   */
  getAllMoves(board, player, mandatoryJumps = true, lockPiece = null) {
    const jumps = [];
    const steps = [];

    const checkJumpsForPiece = (r, c) => {
      const piece = board[r][c];
      if (!piece || piece.player !== player) return;
      
      const directions = piece.king ? [-1, 1] : (player === 1 ? [-1] : [1]);
      
      directions.forEach(dr => {
        [-1, 1].forEach(dc => {
          const midR = r + dr;
          const midC = c + dc;
          const destR = r + dr * 2;
          const destC = c + dc * 2;
          
          if (!this.isOutOfBounds(destR, destC)) {
            const midPiece = board[midR][midC];
            const destPiece = board[destR][destC];
            
            if (midPiece && midPiece.player !== player && destPiece === null) {
              jumps.push({
                from: { r, c },
                to: { r: destR, c: destC },
                jumped: { r: midR, c: midC },
                isJump: true
              });
            }
          }
        });
      });
    };

    const checkStepsForPiece = (r, c) => {
      const piece = board[r][c];
      if (!piece || piece.player !== player) return;
      
      const directions = piece.king ? [-1, 1] : (player === 1 ? [-1] : [1]);
      
      directions.forEach(dr => {
        [-1, 1].forEach(dc => {
          const destR = r + dr;
          const destC = c + dc;
          
          if (!this.isOutOfBounds(destR, destC)) {
            const destPiece = board[destR][destC];
            if (destPiece === null) {
              steps.push({
                from: { r, c },
                to: { r: destR, c: destC },
                isJump: false
              });
            }
          }
        });
      });
    };

    // If a piece is locked (midway through multi-jump), only look at that piece
    if (lockPiece) {
      checkJumpsForPiece(lockPiece.r, lockPiece.c);
      return jumps; // Regular moves are never allowed during multi-jump
    }

    // Scan entire board
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        checkJumpsForPiece(r, c);
      }
    }

    // If jumps exist and mandatoryJumps is active, only jumps are legal
    if (jumps.length > 0 && mandatoryJumps) {
      return jumps;
    }

    // Otherwise look at step moves too
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        checkStepsForPiece(r, c);
      }
    }

    return [...jumps, ...steps];
  },

  /**
   * Applies a move to the board state.
   * Returns: { board, crowned: boolean, jumpChainAvailable: boolean, nextPos: {r,c} }
   */
  applyMove(board, move, mandatoryJumps = true) {
    const nextBoard = this.cloneBoard(board);
    const { from, to, isJump, jumped } = move;
    
    // Move the piece
    const piece = nextBoard[from.r][from.c];
    nextBoard[from.r][from.c] = null;
    nextBoard[to.r][to.c] = piece;
    
    // Capture piece if jump
    if (isJump && jumped) {
      nextBoard[jumped.r][jumped.c] = null;
    }
    
    // King promotion check
    let crowned = false;
    if (!piece.king) {
      if ((piece.player === 1 && to.r === 0) || (piece.player === 2 && to.r === BOARD_SIZE - 1)) {
        piece.king = true;
        crowned = true;
      }
    }
    
    // Double jump check
    // In American Checkers, if a piece is promoted to a King, its turn ends immediately
    let jumpChainAvailable = false;
    if (isJump && !crowned) {
      const followUpJumps = this.getAllMoves(nextBoard, piece.player, mandatoryJumps, to);
      if (followUpJumps.length > 0) {
        jumpChainAvailable = true;
      }
    }

    return {
      board: nextBoard,
      crowned,
      jumpChainAvailable,
      nextPos: to
    };
  }
};

// ==========================================
// 5. MINIMAX AI ENGINE
// ==========================================
const CheckersAI = {
  
  // Heuristic values
  VAL_PAWN: 100,
  VAL_KING: 175,
  
  // Positional weight matrices (encouraging center control and advancing)
  // Higher scores encourage pieces to occupy strong tactical squares
  evalPosition(r, c, piece) {
    let score = 0;
    
    // Material Value
    score += piece.king ? this.VAL_KING : this.VAL_PAWN;
    
    // Center control bonus
    // Grid center: cols 2-5, rows 2-5
    if (c >= 2 && c <= 5 && r >= 2 && r <= 5) {
      score += piece.king ? 12 : 8;
    }
    
    // Advance progress (for normal pawns)
    if (!piece.king) {
      if (piece.player === 1) {
        // Red moving UP (decreasing r)
        score += (7 - r) * 3;
      } else {
        // Silver moving DOWN (increasing r)
        score += r * 3;
      }
    }
    
    // Back row guard bonus (prevent opponent promotions)
    if (!piece.king) {
      if (piece.player === 1 && r === 7) score += 15;
      if (piece.player === 2 && r === 0) score += 15;
    }

    // Border squares penalty (sometimes pieces on borders get trapped, but they can't be captured)
    // Balance edge positions: edge pawns are safe but have less mobility
    if (c === 0 || c === 7) {
      score -= 3;
    }
    
    return score;
  },

  /**
   * Evaluate the complete board state from the perspective of Player 2 (AI).
   */
  evaluateBoard(board) {
    let score = 0;
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        const piece = board[r][c];
        if (piece) {
          const val = this.evalPosition(r, c, piece);
          if (piece.player === 2) {
            score += val;
          } else {
            score -= val;
          }
        }
      }
    }
    return score;
  },

  /**
   * Core Minimax recursive search with alpha-beta pruning.
   */
  minimax(board, depth, alpha, beta, isMaximizing, mandatoryJumps, activeJumper) {
    // Check if terminal state or depth reached
    const currentPlayer = isMaximizing ? 2 : 1;
    const moves = RulesEngine.getAllMoves(board, currentPlayer, mandatoryJumps, activeJumper);
    
    if (depth === 0 || moves.length === 0) {
      return {
        score: this.evaluateBoard(board),
        move: null
      };
    }
    
    let bestMove = null;
    
    if (isMaximizing) {
      let maxScore = -Infinity;
      for (const move of moves) {
        // Apply move locally
        const result = RulesEngine.applyMove(board, move, mandatoryJumps);
        
        let score;
        if (result.jumpChainAvailable) {
          // Double jump: Search again with same player keeping control
          const next = this.minimax(result.board, depth - 1, alpha, beta, true, mandatoryJumps, result.nextPos);
          score = next.score;
        } else {
          // Standard turn transition
          const next = this.minimax(result.board, depth - 1, alpha, beta, false, mandatoryJumps, null);
          score = next.score;
        }
        
        if (score > maxScore) {
          maxScore = score;
          bestMove = move;
        }
        alpha = Math.max(alpha, score);
        if (beta <= alpha) {
          break; // Beta cut-off
        }
      }
      return { score: maxScore, move: bestMove };
    } else {
      let minScore = Infinity;
      for (const move of moves) {
        // Apply move locally
        const result = RulesEngine.applyMove(board, move, mandatoryJumps);
        
        let score;
        if (result.jumpChainAvailable) {
          // Double jump: Search again with player 1 keeping control
          const next = this.minimax(result.board, depth - 1, alpha, beta, false, mandatoryJumps, result.nextPos);
          score = next.score;
        } else {
          // Standard turn transition
          const next = this.minimax(result.board, depth - 1, alpha, beta, true, mandatoryJumps, null);
          score = next.score;
        }
        
        if (score < minScore) {
          minScore = score;
          bestMove = move;
        }
        beta = Math.min(beta, score);
        if (beta <= alpha) {
          break; // Alpha cut-off
        }
      }
      return { score: minScore, move: bestMove };
    }
  },

  /**
   * Master call to select the best move for AI.
   */
  getBestMove(board, difficulty, mandatoryJumps, activeJumper) {
    const moves = RulesEngine.getAllMoves(board, 2, mandatoryJumps, activeJumper);
    if (moves.length === 0) return null;
    
    // Easy: small depth (1) and occasionally randomizes
    if (difficulty === 'easy') {
      if (Math.random() < 0.35) {
        return moves[Math.floor(Math.random() * moves.length)];
      }
      const res = this.minimax(board, 1, -Infinity, Infinity, true, mandatoryJumps, activeJumper);
      return res.move || moves[0];
    }
    
    // Medium: depth 3
    if (difficulty === 'medium') {
      const res = this.minimax(board, 3, -Infinity, Infinity, true, mandatoryJumps, activeJumper);
      return res.move || moves[0];
    }
    
    // Hard: depth 5
    if (difficulty === 'hard') {
      const res = this.minimax(board, 5, -Infinity, Infinity, true, mandatoryJumps, activeJumper);
      return res.move || moves[0];
    }
    
    return moves[0];
  }
};

// ==========================================
// 6. UI RENDERER & INTERACTION CONTROLLER
// ==========================================
const UI = {
  boardEl: null,
  btnUndo: null,
  btnRedo: null,
  btnRestart: null,
  timerEl: null,
  scoreRedEl: null,
  scoreSilverEl: null,
  cardRedEl: null,
  cardSilverEl: null,
  moveHistoryEl: null,
  logCountEl: null,

  init() {
    this.boardEl = document.getElementById('checkers-board');
    this.btnUndo = document.getElementById('btn-undo');
    this.btnRedo = document.getElementById('btn-redo');
    this.btnRestart = document.getElementById('btn-restart');
    this.timerEl = document.getElementById('game-timer');
    
    this.scoreRedEl = document.getElementById('score-red');
    this.scoreSilverEl = document.getElementById('score-silver');
    this.cardRedEl = document.getElementById('card-red');
    this.cardSilverEl = document.getElementById('card-silver');
    
    this.moveHistoryEl = document.getElementById('move-history-container');
    this.logCountEl = document.getElementById('log-count');

    this.bindEvents();
    this.createBoardCells();
    this.updateProfileStats();
  },

  createBoardCells() {
    this.boardEl.innerHTML = '';
    
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        const cell = document.createElement('div');
        cell.id = `cell-${r}-${c}`;
        cell.className = `board-cell ${(r + c) % 2 === 1 ? 'cell-dark' : 'cell-light'}`;
        cell.dataset.row = r;
        cell.dataset.col = c;
        
        cell.addEventListener('click', (e) => this.handleCellClick(r, c));
        this.boardEl.appendChild(cell);
      }
    }
  },

  bindEvents() {
    this.btnRestart.addEventListener('click', () => Game.restartMatch());
    this.btnUndo.addEventListener('click', () => Game.undo());
    this.btnRedo.addEventListener('click', () => Game.redo());

    // Settings elements
    document.getElementById('btn-settings-nav').addEventListener('click', () => Modals.open('settings'));
    document.getElementById('btn-settings-close').addEventListener('click', () => Modals.close('settings'));
    document.getElementById('footer-settings').addEventListener('click', () => Modals.open('settings'));
    
    // Opponent mode toggle
    const oppModeBtnAi = document.getElementById('opt-mode-ai');
    const oppModeBtnLocal = document.getElementById('opt-mode-local');
    const difficultyGroup = document.getElementById('difficulty-group');
    
    oppModeBtnAi.addEventListener('click', () => {
      oppModeBtnAi.classList.add('active');
      oppModeBtnLocal.classList.remove('active');
      difficultyGroup.style.display = 'flex';
      State.settings.opponentMode = 'ai';
    });
    oppModeBtnLocal.addEventListener('click', () => {
      oppModeBtnLocal.classList.add('active');
      oppModeBtnAi.classList.remove('active');
      difficultyGroup.style.display = 'none';
      State.settings.opponentMode = 'local';
    });

    // Difficulty buttons
    ['easy', 'medium', 'hard'].forEach(diff => {
      const btn = document.getElementById(`opt-diff-${diff}`);
      btn.addEventListener('click', () => {
        ['easy', 'medium', 'hard'].forEach(d => document.getElementById(`opt-diff-${d}`).classList.remove('active'));
        btn.classList.add('active');
        State.settings.difficulty = diff;
      });
    });

    // Mandatory jump toggle
    const jumpYes = document.getElementById('opt-jump-yes');
    const jumpNo = document.getElementById('opt-jump-no');
    jumpYes.addEventListener('click', () => {
      jumpYes.classList.add('active');
      jumpNo.classList.remove('active');
      State.settings.mandatoryJumps = true;
    });
    jumpNo.addEventListener('click', () => {
      jumpNo.classList.add('active');
      jumpYes.classList.remove('active');
      State.settings.mandatoryJumps = false;
    });

    // Sound toggle
    const soundOn = document.getElementById('opt-sound-on');
    const soundOff = document.getElementById('opt-sound-off');
    soundOn.addEventListener('click', () => {
      soundOn.classList.add('active');
      soundOff.classList.remove('active');
      State.settings.sound = true;
    });
    soundOff.addEventListener('click', () => {
      soundOff.classList.add('active');
      soundOn.classList.remove('active');
      State.settings.sound = false;
    });

    // Theme select options
    const themeOpts = document.querySelectorAll('.theme-option');
    themeOpts.forEach(opt => {
      opt.addEventListener('click', () => {
        themeOpts.forEach(o => o.classList.remove('active'));
        opt.classList.add('active');
        const theme = opt.dataset.theme;
        
        // Remove old theme classes
        this.boardEl.classList.remove('theme-classic', 'theme-wood', 'theme-neon');
        this.boardEl.classList.add(theme);
        State.settings.theme = theme;
      });
    });

    // Apply Settings
    document.getElementById('btn-settings-save').addEventListener('click', () => {
      Modals.close('settings');
      Game.restartMatch();
    });

    // Rules
    document.getElementById('btn-rules').addEventListener('click', () => Modals.open('rules'));
    document.getElementById('btn-rules-close').addEventListener('click', () => Modals.close('rules'));
    document.getElementById('btn-rules-ok').addEventListener('click', () => Modals.close('rules'));
    document.getElementById('footer-rules').addEventListener('click', () => Modals.open('rules'));

    // Game Over Restart
    document.getElementById('btn-gameover-restart').addEventListener('click', () => {
      Modals.close('gameover');
      Game.restartMatch();
    });

    // Tab switcher logic
    const tabLogin = document.getElementById('tab-login');
    const tabReg = document.getElementById('tab-register');
    const formLogin = document.getElementById('form-login');
    const formReg = document.getElementById('form-register');
    const errorMsg = document.getElementById('auth-error-msg');

    tabLogin.addEventListener('click', () => {
      tabLogin.classList.add('active');
      tabReg.classList.remove('active');
      formLogin.style.display = 'flex';
      formReg.style.display = 'none';
      errorMsg.style.display = 'none';
    });

    tabReg.addEventListener('click', () => {
      tabReg.classList.add('active');
      tabLogin.classList.remove('active');
      formReg.style.display = 'flex';
      formLogin.style.display = 'none';
      errorMsg.style.display = 'none';
    });

    // Form Sign In submission
    formLogin.addEventListener('submit', (e) => {
      e.preventDefault();
      const user = document.getElementById('login-username').value;
      const pass = document.getElementById('login-password').value;
      const res = AuthManager.login(user, pass);
      if (res.success) {
        Modals.close('auth');
        formLogin.reset();
        this.updateProfileStats();
        Game.restartMatch();
      } else {
        errorMsg.textContent = res.message;
        errorMsg.style.display = 'block';
        // trigger shake animation
        errorMsg.style.animation = 'none';
        errorMsg.offsetHeight; /* trigger reflow */
        errorMsg.style.animation = null;
      }
    });

    // Form Register submission
    formReg.addEventListener('submit', (e) => {
      e.preventDefault();
      const user = document.getElementById('reg-username').value;
      const pass = document.getElementById('reg-password').value;
      const passConfirm = document.getElementById('reg-password-confirm').value;

      if (pass !== passConfirm) {
        errorMsg.textContent = "Passwords do not match.";
        errorMsg.style.display = 'block';
        return;
      }

      const regRes = AuthManager.register(user, pass);
      if (regRes.success) {
        // Auto-login after successful registration
        AuthManager.login(user, pass);
        Modals.close('auth');
        formReg.reset();
        this.updateProfileStats();
        Game.restartMatch();
      } else {
        errorMsg.textContent = regRes.message;
        errorMsg.style.display = 'block';
        errorMsg.style.animation = 'none';
        errorMsg.offsetHeight;
        errorMsg.style.animation = null;
      }
    });

    // Play as Guest button logic
    document.getElementById('btn-guest-play').addEventListener('click', () => {
      AuthManager.setCurrentUser('Guest');
      Modals.close('auth');
      this.updateProfileStats();
      Game.restartMatch();
    });

    // Logout button logic
    document.getElementById('btn-logout').addEventListener('click', () => {
      AuthManager.logout();
      this.updateProfileStats();
      Game.restartMatch();
      Modals.open('auth');
    });
  },

  /**
   * Complete board redrawing based on the logical board representation.
   */
  drawBoard() {
    // Total piece counts
    let redCount = 0;
    let silverCount = 0;
    
    // Obtain legal moves list for highlighting selectable pieces
    // Only highlight pieces if it's a local player turn or Human vs AI turn.
    const isHumanTurn = (State.settings.opponentMode === 'local' || State.turn === 1);
    const activeMoves = isHumanTurn ? RulesEngine.getAllMoves(State.board, State.turn, State.settings.mandatoryJumps, State.activeJumper) : [];
    
    const piecesWithMoves = new Set(activeMoves.map(m => `${m.from.r},${m.from.c}`));

    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        const cellEl = document.getElementById(`cell-${r}-${c}`);
        cellEl.innerHTML = '';
        
        // Clean dynamic styles
        cellEl.classList.remove('movable', 'can-jump', 'last-move-source', 'last-move-target');
        
        // Highlight last move positions
        if (State.lastMove) {
          if (State.lastMove.from.r === r && State.lastMove.from.c === c) {
            cellEl.classList.add('last-move-source');
          }
          if (State.lastMove.to.r === r && State.lastMove.to.c === c) {
            cellEl.classList.add('last-move-target');
          }
        }

        const cell = State.board[r][c];
        if (cell) {
          if (cell.player === 1) redCount++;
          if (cell.player === 2) silverCount++;

          const pieceEl = document.createElement('div');
          pieceEl.className = `piece player${cell.player}`;
          if (cell.king) pieceEl.classList.add('king');
          
          // Selection glow
          if (State.selectedPiece && State.selectedPiece.r === r && State.selectedPiece.c === c) {
            pieceEl.classList.add('selected');
          }
          
          // Crown SVG
          if (cell.king) {
            pieceEl.innerHTML = `
              <svg class="crown-icon" viewBox="0 0 24 24">
                <path d="M2 4l3 5 7-6 7 6 3-5-2 16H4L2 4z"/>
              </svg>`;
          }
          
          // Mandatory jumps glow: if jumps are available, highlight only the pieces that can jump
          if (activeMoves.length > 0 && activeMoves[0].isJump && piecesWithMoves.has(`${r},${c}`)) {
            pieceEl.classList.add('has-jump');
          }

          cellEl.appendChild(pieceEl);
        }
        
        // Highlight potential moves if cell clicked/selected
        const targetMove = State.validMoves.find(m => m.to.r === r && m.to.c === c);
        if (targetMove) {
          cellEl.classList.add('movable');
          if (targetMove.isJump) {
            cellEl.classList.add('can-jump');
          }
          
          const dot = document.createElement('div');
          dot.className = 'move-indicator';
          cellEl.appendChild(dot);
        }
      }
    }

    // Update Scores
    this.scoreRedEl.innerHTML = `${redCount} <span>left</span>`;
    this.scoreSilverEl.innerHTML = `${silverCount} <span>left</span>`;
    
    // Update active player card indicator
    if (State.turn === 1) {
      this.cardRedEl.classList.add('active-turn', 'red-turn');
      this.cardSilverEl.classList.remove('active-turn', 'red-turn');
    } else {
      this.cardSilverEl.classList.add('active-turn');
      this.cardRedEl.classList.remove('active-turn', 'red-turn');
    }

    // Toggle undo / redo button states
    this.btnUndo.disabled = State.history.length === 0;
    this.btnRedo.disabled = State.redoStack.length === 0;
  },

  handleCellClick(r, c) {
    if (!State.gameActive) return;
    
    // Human is blocked from clicking during AI's turn
    if (State.settings.opponentMode === 'ai' && State.turn === 2) return;

    const cell = State.board[r][c];

    // Clicked a valid destination move highlight
    const matchedMove = State.validMoves.find(m => m.to.r === r && m.to.c === c);
    if (matchedMove) {
      Game.executeMove(matchedMove);
      return;
    }

    // Cannot change selections during double jump locking
    if (State.activeJumper) return;

    // Clicked an allied piece to select it
    if (cell && cell.player === State.turn) {
      // Audio cue
      AudioSynth.play('select');
      
      State.selectedPiece = { r, c };
      
      // Compute moves for this selected piece only
      const allMoves = RulesEngine.getAllMoves(State.board, State.turn, State.settings.mandatoryJumps, null);
      State.validMoves = allMoves.filter(m => m.from.r === r && m.from.c === c);
      
      this.drawBoard();
    } else {
      // Clicked on empty space or enemy cell -> cancel selection
      if (State.selectedPiece) {
        State.selectedPiece = null;
        State.validMoves = [];
        this.drawBoard();
      }
    }
  },

  /**
   * Logs a moves notation to the panel.
   */
  logMove(moveNumber, redNotation, silverNotation) {
    const item = document.createElement('div');
    item.className = 'move-item';
    
    let html = `<span class="move-number">${moveNumber}.</span>`;
    html += `<span class="move-p1">${redNotation || ''}</span>`;
    html += `<span class="move-p2">${silverNotation || '...'}</span>`;
    
    item.innerHTML = html;
    this.moveHistoryEl.appendChild(item);
    
    // Auto-scroll move histories
    this.moveHistoryEl.scrollTop = this.moveHistoryEl.scrollHeight;
    
    // Update label count
    this.logCountEl.textContent = `${moveNumber} turns`;
  },

  /**
   * Render complete move log from loaded stack
   */
  rebuildMoveLog() {
    this.moveHistoryEl.innerHTML = '';
    let moveNum = 1;
    for (let i = 0; i < State.history.length; i++) {
      const hist = State.history[i];
      if (hist.logText) {
        if (hist.prevTurn === 1) {
          // Log red move
          this.logMove(moveNum, hist.logText, '');
        } else {
          // Edit previous log to append silver move
          const lastChild = this.moveHistoryEl.lastElementChild;
          if (lastChild) {
            const p2Span = lastChild.querySelector('.move-p2');
            if (p2Span) p2Span.textContent = hist.logText;
          }
          moveNum++;
        }
      }
    }
    this.logCountEl.textContent = `${Math.floor(State.movesCount / 2)} turns`;
  },

  getLogicalCoords(r, c) {
    const files = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
    const rank = 8 - r;
    return `${files[c]}${rank}`;
  },

  triggerCrowningEffect(r, c) {
    const cellEl = document.getElementById(`cell-${r}-${c}`);
    if (!cellEl) return;
    const rect = cellEl.getBoundingClientRect();
    const boardRect = this.boardEl.getBoundingClientRect();
    
    // Calculate offsets relative to particle canvas
    const x = rect.left - boardRect.left + rect.width / 2;
    const y = rect.top - boardRect.top + rect.height / 2;
    
    AudioSynth.play('crown');
    Particles.spawnCrowning(x, y);
  },

  triggerCaptureEffect(r, c, color) {
    const cellEl = document.getElementById(`cell-${r}-${c}`);
    if (!cellEl) return;
    const rect = cellEl.getBoundingClientRect();
    const boardRect = this.boardEl.getBoundingClientRect();
    
    const x = rect.left - boardRect.left + rect.width / 2;
    const y = rect.top - boardRect.top + rect.height / 2;
    
    AudioSynth.play('capture');
    Particles.spawnCapture(x, y, color);
  },

  updateProfileStats() {
    const user = AuthManager.getCurrentUser();
    const stats = AuthManager.getUserStats(user);
    
    const nameEl = document.getElementById('user-display-name');
    const statusEl = document.getElementById('user-display-status');
    const logoutBtn = document.getElementById('btn-logout');
    
    if (user && user !== 'Guest') {
      nameEl.textContent = user;
      statusEl.textContent = "Online Profile";
      logoutBtn.style.display = 'block';
      logoutBtn.textContent = "Logout";
      document.getElementById('name-red').textContent = `Red (${user})`;
    } else if (user === 'Guest') {
      nameEl.textContent = "Guest Player";
      statusEl.textContent = "Offline Stats";
      logoutBtn.style.display = 'block';
      logoutBtn.textContent = "Sign In";
      document.getElementById('name-red').textContent = "Red (Guest)";
    } else {
      nameEl.textContent = "Not Signed In";
      statusEl.textContent = "No Stats Available";
      logoutBtn.style.display = 'none';
      document.getElementById('name-red').textContent = "Red Player";
    }
    
    document.getElementById('stats-matches').textContent = stats.matches;
    document.getElementById('stats-wins').textContent = stats.wins;
    document.getElementById('stats-losses').textContent = stats.losses;
    
    const winRate = stats.matches > 0 ? Math.round((stats.wins / stats.matches) * 100) : 0;
    document.getElementById('stats-ratio').textContent = `${winRate}%`;
  }
};

// ==========================================
// 7. MODALS MANAGER
// ==========================================
const Modals = {
  open(modalId) {
    const modal = document.getElementById(`modal-${modalId}`);
    if (modal) modal.classList.add('active');
  },

  close(modalId) {
    const modal = document.getElementById(`modal-${modalId}`);
    if (modal) modal.classList.remove('active');
  }
};

// ==========================================
// 8. MASTER GAME CONTROLLER
// ==========================================
const Game = {
  
  init() {
    UI.init();
    Particles.init();
    
    const currentUser = AuthManager.getCurrentUser();
    if (currentUser) {
      Modals.close('auth');
      UI.updateProfileStats();
      this.restartMatch();
    } else {
      // Not logged in: show authentication overlay and load initial board as locked
      Modals.open('auth');
      this.restartMatch();
    }
  },

  restartMatch() {
    // Reset state variables
    RulesEngine.initializeBoard(State.board);
    State.turn = 1;
    State.selectedPiece = null;
    State.activeJumper = null;
    State.validMoves = [];
    State.history = [];
    State.redoStack = [];
    State.movesCount = 0;
    State.lastMove = null;
    
    const currentUser = AuthManager.getCurrentUser();
    if (currentUser) {
      State.gameActive = true;
      // Clear and start timer
      clearInterval(State.timerInterval);
      State.timerSeconds = 0;
      UI.timerEl.textContent = '00:00';
      this.startTimer();
    } else {
      State.gameActive = false;
      clearInterval(State.timerInterval);
      State.timerSeconds = 0;
      UI.timerEl.textContent = '00:00';
    }
    
    // Clear UI logs
    UI.moveHistoryEl.innerHTML = '';
    UI.logCountEl.textContent = '0 moves';
    
    // Draw initial setup
    UI.drawBoard();
  },

  startTimer() {
    State.timerInterval = setInterval(() => {
      State.timerSeconds++;
      const mins = Math.floor(State.timerSeconds / 60).toString().padStart(2, '0');
      const secs = (State.timerSeconds % 60).toString().padStart(2, '0');
      UI.timerEl.textContent = `${mins}:${secs}`;
    }, 1000);
  },

  saveState(moveNotation = '') {
    // Save state for undoing
    const backup = {
      board: RulesEngine.cloneBoard(State.board),
      turn: State.turn,
      activeJumper: State.activeJumper ? { ...State.activeJumper } : null,
      lastMove: State.lastMove ? { ...State.lastMove } : null,
      movesCount: State.movesCount,
      logText: moveNotation,
      prevTurn: State.turn // Turn prior to movement
    };
    State.history.push(backup);
    
    // Clear redo stacks on new moves
    State.redoStack = [];
  },

  undo() {
    if (State.history.length === 0) return;
    
    // Pop last snapshot
    const snapshot = State.history.pop();
    
    // Save to redo stack
    State.redoStack.push({
      board: RulesEngine.cloneBoard(State.board),
      turn: State.turn,
      activeJumper: State.activeJumper ? { ...State.activeJumper } : null,
      lastMove: State.lastMove ? { ...State.lastMove } : null,
      movesCount: State.movesCount
    });

    // Revert state variables
    State.board = RulesEngine.cloneBoard(snapshot.board);
    State.turn = snapshot.turn;
    State.activeJumper = snapshot.activeJumper;
    State.lastMove = snapshot.lastMove;
    State.movesCount = snapshot.movesCount;
    State.selectedPiece = null;
    State.validMoves = [];
    
    // Sound fx
    AudioSynth.play('move');

    UI.drawBoard();
    UI.rebuildMoveLog();
  },

  redo() {
    if (State.redoStack.length === 0) return;
    
    // Pop from redo stack
    const snapshot = State.redoStack.pop();
    
    // Push current to history stack
    State.history.push({
      board: RulesEngine.cloneBoard(State.board),
      turn: State.turn,
      activeJumper: State.activeJumper ? { ...State.activeJumper } : null,
      lastMove: State.lastMove ? { ...State.lastMove } : null,
      movesCount: State.movesCount
    });

    // Apply redo variables
    State.board = RulesEngine.cloneBoard(snapshot.board);
    State.turn = snapshot.turn;
    State.activeJumper = snapshot.activeJumper;
    State.lastMove = snapshot.lastMove;
    State.movesCount = snapshot.movesCount;
    State.selectedPiece = null;
    State.validMoves = [];
    
    AudioSynth.play('move');
    
    UI.drawBoard();
    UI.rebuildMoveLog();
  },

  executeMove(move) {
    // Generate move notation text
    const notation = `${UI.getLogicalCoords(move.from.r, move.from.c)}➔${UI.getLogicalCoords(move.to.r, move.to.c)}`;
    
    // Save history prior to mutation
    this.saveState(notation);

    // Compute captured stats
    if (move.isJump) {
      const capCol = State.board[move.jumped.r][move.jumped.c].player === 1 ? 'red' : 'silver';
      UI.triggerCaptureEffect(move.jumped.r, move.jumped.c, capCol);
    } else {
      AudioSynth.play('move');
    }

    // Apply the move using rules engine
    const result = RulesEngine.applyMove(State.board, move, State.settings.mandatoryJumps);
    State.board = result.board;
    State.lastMove = { from: move.from, to: move.to };
    
    // Handle crowning triggers
    if (result.crowned) {
      UI.triggerCrowningEffect(move.to.r, move.to.c);
    }

    // Reset selection pointers
    State.selectedPiece = null;
    State.validMoves = [];

    // Log the turn
    State.movesCount++;
    if (State.turn === 1) {
      // Append move line
      const turnNum = Math.ceil(State.movesCount / 2);
      UI.logMove(turnNum, notation, '');
    } else {
      // Update last move line to include silver player's move notation
      const turnNum = Math.floor(State.movesCount / 2);
      const lastChild = UI.moveHistoryEl.lastElementChild;
      if (lastChild) {
        const p2Span = lastChild.querySelector('.move-p2');
        if (p2Span) p2Span.textContent = notation;
      }
    }

    // Check jump chain conditions (Double-jumps)
    if (result.jumpChainAvailable) {
      State.activeJumper = result.nextPos;
      // Auto-select piece for next double-jump highlight
      State.selectedPiece = result.nextPos;
      State.validMoves = RulesEngine.getAllMoves(State.board, State.turn, State.settings.mandatoryJumps, result.nextPos);
      UI.drawBoard();
    } else {
      // End of turn: Reset multi-jump locks
      State.activeJumper = null;
      // Alternate turn
      State.turn = State.turn === 1 ? 2 : 1;
      
      UI.drawBoard();
      
      // Perform win checks or kick off AI searches
      this.checkEndConditions();
      
      if (State.gameActive && State.settings.opponentMode === 'ai' && State.turn === 2) {
        this.triggerAIMove();
      }
    }
  },

  triggerAIMove() {
    // Lock board actions by starting AI delay to let the human see
    const delay = 450 + Math.random() * 300;
    
    setTimeout(() => {
      if (!State.gameActive || State.turn !== 2) return;
      
      const bestMove = CheckersAI.getBestMove(State.board, State.settings.difficulty, State.settings.mandatoryJumps, State.activeJumper);
      if (bestMove) {
        this.executeMove(bestMove);
      } else {
        // AI has no moves -> human wins
        this.endGame(1);
      }
    }, delay);
  },

  checkEndConditions() {
    const nextMoves = RulesEngine.getAllMoves(State.board, State.turn, State.settings.mandatoryJumps, State.activeJumper);
    if (nextMoves.length === 0) {
      // Current player cannot move -> Opponent wins!
      const winner = State.turn === 1 ? 2 : 1;
      this.endGame(winner);
    }
  },

  endGame(winner) {
    State.gameActive = false;
    clearInterval(State.timerInterval);
    
    // Record user stats and refresh panel
    const currentUser = AuthManager.getCurrentUser();
    if (currentUser) {
      const isUserWinner = (winner === 1);
      AuthManager.recordMatchResult(currentUser, isUserWinner);
      UI.updateProfileStats();
    }
    
    // Set victory screens
    const titleEl = document.getElementById('gameover-title');
    const descEl = document.getElementById('gameover-summary');
    const statsEl = document.getElementById('gameover-stats');
    const iconEl = document.getElementById('gameover-icon');
    
    const turnCountText = `${Math.ceil(State.movesCount / 2)} turns`;
    const mins = Math.floor(State.timerSeconds / 60).toString().padStart(2, '0');
    const secs = (State.timerSeconds % 60).toString().padStart(2, '0');
    statsEl.textContent = `${mins}:${secs} / ${turnCountText}`;

    if (winner === 1) {
      titleEl.textContent = "Red Wins!";
      iconEl.textContent = "🏆";
      descEl.textContent = State.settings.opponentMode === 'ai' 
        ? `Incredible! You defeated the ${State.settings.difficulty} AI.`
        : "Player Red has captured all opponent pieces or blocked all paths!";
      AudioSynth.play('victory');
    } else {
      titleEl.textContent = State.settings.opponentMode === 'ai' ? "AI Wins!" : "Silver Wins!";
      iconEl.textContent = "🤖";
      descEl.textContent = State.settings.opponentMode === 'ai'
        ? `The ${State.settings.difficulty} AI has defeated you. Try again to claim victory!`
        : "Player Silver has captured all opponent pieces or blocked all paths!";
      AudioSynth.play('defeat');
    }
    
    setTimeout(() => {
      Modals.open('gameover');
    }, 800);
  }
};

// ==========================================
// 9. BOOTSTRAP INITIALIZER
// ==========================================
window.addEventListener('DOMContentLoaded', () => {
  Game.init();
});
