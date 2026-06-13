import * as THREE from 'three';
import { buildWorld } from './world.js';
import { createControls, isMobile } from './controls.js';
import { createMining } from './mining.js';
import { createInventory } from './inventory.js';
import { createQuest } from './quest.js';
import { getScores, addScore } from './leaderboard.js';
import { speakLetter } from './audio.js';
import { spawnAnimals, updateAnimals, getAnimalColliders,
         spawnSeaAnimals, updateSeaAnimals, setFoodSpots } from './animals.js';
import { updateWater } from './world.js';

const canvas = document.getElementById('canvas');
const startScreen = document.getElementById('start-screen');
const startBtn = document.getElementById('start-btn');
const crosshair = document.getElementById('crosshair');
const hotbarEl = document.getElementById('hotbar');
const hint = document.getElementById('hint');
const timerEl = document.getElementById('timer');
const timerTimeEl = document.getElementById('timer-time');

// Start-screen selectors + end screen
const difficultySeg = document.getElementById('difficulty-seg');
const modeSeg = document.getElementById('mode-seg');
const endScreen = document.getElementById('end-screen');
const endTimeEl = document.getElementById('end-time');
const nameInput = document.getElementById('name-input');
const saveScoreBtn = document.getElementById('save-score-btn');
const leaderboardEl = document.getElementById('leaderboard');
const playAgainBtn = document.getElementById('play-again-btn');

const scene = new THREE.Scene();
// Pastel sky — soft baby blue with a gentle fade
scene.background = new THREE.Color(0xd6ecf7);
scene.fog = new THREE.Fog(0xd6ecf7, 80, 200);

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 500);
camera.position.set(0, 1.6, 14);

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const sun = new THREE.DirectionalLight(0xffffff, 1.4);
sun.position.set(10, 18, 6);
sun.castShadow = true;
sun.shadow.camera.left = -40;
sun.shadow.camera.right = 40;
sun.shadow.camera.top = 40;
sun.shadow.camera.bottom = -40;
sun.shadow.mapSize.set(2048, 2048);
scene.add(sun);

const ambient = new THREE.AmbientLight(0xb8d4ff, 0.55);
scene.add(ambient);

const { letterBlocks, treeColliders, eatingSpots, villaBlocks, door } = buildWorld(scene);
const underwaterEl = document.getElementById('underwater');
setFoodSpots(eatingSpots);
spawnAnimals(scene);
spawnSeaAnimals(scene);

const inventory = createInventory(hotbarEl);
const quest     = createQuest(inventory);

let timerElapsed = 0;
let timerRunning = false;
let gameStarted = false;
let lastFrameTime = null;
let difficulty = 'easy';    // 'easy' | 'hard'  — set via the start-screen selector
let gameMode = 'learning';  // 'learning' | 'game'
let gameOver = false;       // true once all words are done in Game mode
let finalTime = 0;          // completion time captured for the leaderboard
const { controls, update: updateControls } = createControls(camera, canvas);
scene.add(controls.getObject());
controls.getObject().position.set(0, 1.6, 14);

const mining = createMining({
  camera,
  scene,
  blocks: letterBlocks,
  onMine: (letter) => {
    quest.tryCollect(letter);  // only adds letter if current word needs it
    speakLetter(letter);       // always say the letter name + sound
  },
});

// Looking at the door within reach? Toggle it instead of mining.
const doorRay = new THREE.Raycaster();
const screenCenter = new THREE.Vector2(0, 0);
function tryToggleDoor() {
  doorRay.setFromCamera(screenCenter, camera);
  const hit = doorRay.intersectObject(door.panel, false);
  if (hit.length && hit[0].distance < 4.5) { door.toggle(); return true; }
  return false;
}

function primaryAction() {
  if (!tryToggleDoor()) mining.mine();
}

window.addEventListener('mousedown', (e) => {
  if (controls.isLocked && e.button === 0) primaryAction();
});

window.addEventListener('mobile:mine', () => {
  if (controls.isLocked) primaryAction();
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ── Start-screen selectors (segmented controls) ────────────────────────────
difficultySeg.addEventListener('click', (e) => {
  const btn = e.target.closest('.seg-btn');
  if (!btn) return;
  difficulty = btn.dataset.difficulty;
  setActive(difficultySeg, btn);
  quest.setDifficulty(difficulty);
});

modeSeg.addEventListener('click', (e) => {
  const btn = e.target.closest('.seg-btn');
  if (!btn) return;
  gameMode = btn.dataset.mode;
  setActive(modeSeg, btn);
});

function setActive(seg, btn) {
  seg.querySelectorAll('.seg-btn').forEach(b => b.classList.toggle('active', b === btn));
}

startBtn.addEventListener('click', () => {
  startScreen.classList.add('hidden');
  // Fresh start = first play or replaying after finishing; an Esc-pause resumes instead.
  if (!gameStarted || quest.completed()) {
    quest.reset();
    inventory.reset();
    timerElapsed = 0;
    gameStarted = true;
    gameOver = false;
  }
  controls.lock();
  lastFrameTime = Date.now();
  // Timer + leaderboard belong to Game mode; Learning mode stays relaxed.
  if (gameMode === 'game') {
    timerRunning = true;
    timerEl.classList.remove('hidden');
  } else {
    timerRunning = false;
    timerEl.classList.add('hidden');
  }
});

controls.addEventListener('lock', () => {
  crosshair.classList.remove('hidden');
  if (!isMobile()) hint.classList.remove('hidden');
  quest.show();
});
controls.addEventListener('unlock', () => {
  quest.hide();
  timerRunning = false;
  lastFrameTime = null;
  // After finishing in Game mode, surface the end screen instead of the menu.
  if (gameOver) {
    endScreen.classList.remove('hidden');
  } else {
    startScreen.classList.remove('hidden');
  }
});

// ── Completion → end screen (Game mode only) ────────────────────────────────
quest.onComplete(() => {
  timerRunning = false;
  if (gameMode !== 'game') return;   // Learning mode keeps the in-panel "all done" message
  gameOver = true;
  finalTime = timerElapsed;
  renderEndScreen();
  controls.unlock();                 // unlock handler surfaces #end-screen
});

function renderEndScreen() {
  endTimeEl.textContent = formatTime(finalTime);
  nameInput.value = '';
  nameInput.disabled = false;
  saveScoreBtn.disabled = false;
  renderLeaderboard(getScores(difficulty));
}

function renderLeaderboard(scores, newEntry = null) {
  if (!scores.length) {
    leaderboardEl.innerHTML = '<li class="lb-empty">עדיין אין שיאים</li>';
    return;
  }
  leaderboardEl.innerHTML = scores.map((s, i) => {
    const isNew = newEntry && s.date === newEntry.date && s.time === newEntry.time;
    return `<li class="lb-row${isNew ? ' lb-new' : ''}">`
         + `<span class="lb-rank">${i + 1}</span>`
         + `<span class="lb-name">${escapeHtml(s.name)}</span>`
         + `<span class="lb-time">${formatTime(s.time)}</span>`
         + `</li>`;
  }).join('');
}

function escapeHtml(s) {
  return s.replace(/[&<>"]/g, c => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]
  ));
}

saveScoreBtn.addEventListener('click', () => {
  const { entry, scores } = addScore(difficulty, nameInput.value, finalTime);
  renderLeaderboard(scores, entry);
  nameInput.disabled = true;
  saveScoreBtn.disabled = true;
});

playAgainBtn.addEventListener('click', () => {
  quest.reset();
  inventory.reset();
  timerElapsed = 0;
  gameStarted = false;
  gameOver = false;
  timerEl.classList.add('hidden');
  endScreen.classList.add('hidden');
  startScreen.classList.remove('hidden');
});

const clock = new THREE.Clock();
function formatTime(seconds) {
  const min = Math.floor(seconds / 60);
  const sec = Math.floor(seconds % 60);
  return `${min.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`;
}

function tick() {
  const now = Date.now();
  const dt = lastFrameTime ? Math.min(0.05, (now - lastFrameTime) / 1000) : 0;
  lastFrameTime = now;
  
  if (timerRunning && dt < 1) {
    timerElapsed += dt;
    timerTimeEl.textContent = formatTime(timerElapsed);
  }
  updateWater(dt);
  quest.update();
  door.update(dt);
  updateAnimals(dt);
  updateSeaAnimals(dt);
  const status = updateControls(
    dt,
    [...letterBlocks, ...villaBlocks],
    [...treeColliders, ...getAnimalColliders(), ...door.activeColliders()]
  );
  underwaterEl.classList.toggle('hidden', !status.submerged);
  mining.update();
  renderer.render(scene, camera);
  requestAnimationFrame(tick);
}
tick();
