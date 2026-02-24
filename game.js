const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const scoreEl = document.getElementById("score");
const highScoreEl = document.getElementById("highScore");
const scoreboardEl = document.getElementById("scoreboard");
const playerNameInput = document.getElementById("playerName");

const GRID_SIZE = 24;
const TILE = canvas.width / GRID_SIZE;
const TICK_MS = 90;
const SCOREBOARD_KEY = "retroSnakeScoreboard";
const HIGH_SCORE_KEY = "retroSnakeHighScore";
const PLAYER_NAME_KEY = "retroSnakePlayerName";

const keyMap = {
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  w: { x: 0, y: -1 },
  s: { x: 0, y: 1 },
  a: { x: -1, y: 0 },
  d: { x: 1, y: 0 },
};

let snake;
let direction;
let queuedDirection;
let food;
let score;
let highScore = Number(localStorage.getItem(HIGH_SCORE_KEY) || 0);
let gameLoop = null;
let running = false;
let gameOver = false;
let audioEnabled = false;

function setupAudioContext() {
  if (audioEnabled) return;
  try {
    window.AudioContext = window.AudioContext || window.webkitAudioContext;
    audioEnabled = Boolean(window.AudioContext);
  } catch {
    audioEnabled = false;
  }
}

function playTone(freq, duration, type = "square", gainValue = 0.05) {
  if (!audioEnabled || !window.AudioContext) return;
  const ac = new AudioContext();
  const osc = ac.createOscillator();
  const gain = ac.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, ac.currentTime);
  gain.gain.setValueAtTime(gainValue, ac.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + duration);

  osc.connect(gain);
  gain.connect(ac.destination);

  osc.start();
  osc.stop(ac.currentTime + duration);
}

function playEatSound() {
  playTone(750, 0.08, "square", 0.055);
  setTimeout(() => playTone(980, 0.08, "triangle", 0.05), 30);
}

function playGameOverSound() {
  playTone(260, 0.2, "sawtooth", 0.07);
  setTimeout(() => playTone(180, 0.25, "sawtooth", 0.07), 130);
}

function playStartSound() {
  playTone(420, 0.08, "triangle", 0.05);
  setTimeout(() => playTone(560, 0.08, "triangle", 0.05), 60);
}

function loadScoreboard() {
  try {
    const raw = localStorage.getItem(SCOREBOARD_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveScoreboard(entries) {
  localStorage.setItem(SCOREBOARD_KEY, JSON.stringify(entries.slice(0, 10)));
}

function renderScoreboard() {
  const entries = loadScoreboard();
  scoreboardEl.innerHTML = "";

  if (!entries.length) {
    const li = document.createElement("li");
    li.className = "empty";
    li.textContent = "No scores yet. Start slithering!";
    scoreboardEl.appendChild(li);
    return;
  }

  entries.forEach((entry) => {
    const li = document.createElement("li");
    li.textContent = `${entry.name} — ${entry.score}`;
    scoreboardEl.appendChild(li);
  });
}

function updateHud() {
  scoreEl.textContent = score;
  highScoreEl.textContent = highScore;
}

function randomCell() {
  return {
    x: Math.floor(Math.random() * GRID_SIZE),
    y: Math.floor(Math.random() * GRID_SIZE),
  };
}

function placeFood() {
  do {
    food = randomCell();
  } while (snake.some((part) => part.x === food.x && part.y === food.y));
}

function resetGame() {
  snake = [
    { x: 12, y: 12 },
    { x: 11, y: 12 },
    { x: 10, y: 12 },
  ];
  direction = { x: 1, y: 0 };
  queuedDirection = { ...direction };
  score = 0;
  gameOver = false;
  placeFood();
  updateHud();
  draw();
}

function pushScore() {
  const name = (playerNameInput.value.trim() || "Player").slice(0, 16);
  const entries = loadScoreboard();
  entries.push({ name, score, date: Date.now() });
  entries.sort((a, b) => b.score - a.score || a.date - b.date);
  saveScoreboard(entries);
  renderScoreboard();
}

function startGame() {
  setupAudioContext();

  if (running) return;

  if (gameOver && score > 0) {
    pushScore();
  }

  resetGame();
  running = true;
  playStartSound();

  clearInterval(gameLoop);
  gameLoop = setInterval(update, TICK_MS);
}

function stopGame() {
  running = false;
  gameOver = true;
  clearInterval(gameLoop);
  playGameOverSound();

  if (score > highScore) {
    highScore = score;
    localStorage.setItem(HIGH_SCORE_KEY, String(highScore));
    highScoreEl.textContent = highScore;
  }
}

function isReverse(newDir, oldDir) {
  return newDir.x === -oldDir.x && newDir.y === -oldDir.y;
}

function update() {
  direction = queuedDirection;
  const head = {
    x: snake[0].x + direction.x,
    y: snake[0].y + direction.y,
  };

  const hitWall = head.x < 0 || head.x >= GRID_SIZE || head.y < 0 || head.y >= GRID_SIZE;
  const hitSelf = snake.some((part) => part.x === head.x && part.y === head.y);

  if (hitWall || hitSelf) {
    stopGame();
    draw();
    return;
  }

  snake.unshift(head);

  if (head.x === food.x && head.y === food.y) {
    score += 10;
    playEatSound();
    placeFood();
  } else {
    snake.pop();
  }

  updateHud();
  draw();
}

function drawGrid() {
  ctx.strokeStyle = "rgba(36, 255, 159, 0.10)";
  ctx.lineWidth = 1;

  for (let i = 0; i <= GRID_SIZE; i++) {
    const p = i * TILE;

    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, canvas.height);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(canvas.width, p);
    ctx.stroke();
  }
}

function drawSnake() {
  snake.forEach((segment, idx) => {
    const gradient = ctx.createLinearGradient(segment.x * TILE, segment.y * TILE, (segment.x + 1) * TILE, (segment.y + 1) * TILE);
    gradient.addColorStop(0, idx === 0 ? "#f7d354" : "#62ffa2");
    gradient.addColorStop(1, idx === 0 ? "#ff9f4d" : "#1dc96f");

    ctx.fillStyle = gradient;
    ctx.fillRect(segment.x * TILE + 1, segment.y * TILE + 1, TILE - 2, TILE - 2);
  });
}

function drawFood() {
  ctx.fillStyle = "#ff3f68";
  ctx.beginPath();
  ctx.arc(food.x * TILE + TILE / 2, food.y * TILE + TILE / 2, TILE * 0.32, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#ffd1da";
  ctx.beginPath();
  ctx.arc(food.x * TILE + TILE * 0.62, food.y * TILE + TILE * 0.38, TILE * 0.08, 0, Math.PI * 2);
  ctx.fill();
}

function drawOverlay(text, color = "#f7d354") {
  ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.font = "bold 34px 'Courier New', monospace";
  ctx.fillText(text, canvas.width / 2, canvas.height / 2 - 10);

  ctx.fillStyle = "#bafbe0";
  ctx.font = "18px 'Courier New', monospace";
  ctx.fillText("Press Space to play", canvas.width / 2, canvas.height / 2 + 28);
}

function draw() {
  ctx.fillStyle = "#050913";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  drawGrid();
  drawFood();
  drawSnake();

  if (!running && !gameOver) {
    drawOverlay("READY?");
  }

  if (gameOver) {
    drawOverlay("GAME OVER", "#ff6b88");
  }
}

document.addEventListener("keydown", (event) => {
  const key = event.key;

  if (key === " ") {
    event.preventDefault();
    startGame();
    return;
  }

  const newDir = keyMap[key] || keyMap[key.toLowerCase()];
  if (!newDir || !running) return;

  if (isReverse(newDir, direction)) return;
  queuedDirection = newDir;
});

playerNameInput.value = localStorage.getItem(PLAYER_NAME_KEY) || "Player";
playerNameInput.addEventListener("input", () => {
  localStorage.setItem(PLAYER_NAME_KEY, playerNameInput.value.trim().slice(0, 16) || "Player");
});

highScoreEl.textContent = highScore;
renderScoreboard();
resetGame();
