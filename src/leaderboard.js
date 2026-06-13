// Persistent high-score table, kept in localStorage and split by difficulty
// (Easy and Hard are very different challenges, so each gets its own board).
//
// Stored shape:  { easy: [{ name, time, date }, …], hard: [ … ] }
// `time` is the completion time in seconds (lower is better).

const KEY = 'letter-miner-leaderboard-v1';
const MAX_ENTRIES = 10;

function load() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || {};
  } catch {
    return {};
  }
}

function save(data) {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    /* storage unavailable (private mode / quota) — scores just won't persist */
  }
}

/** Top scores for a difficulty, sorted fastest-first. */
export function getScores(difficulty) {
  const list = load()[difficulty] || [];
  return list.slice().sort((a, b) => a.time - b.time);
}

/**
 * Record a finished run. Returns the new entry and the trimmed, sorted board
 * (so the caller can highlight the just-added row).
 */
export function addScore(difficulty, name, time) {
  const all = load();
  const entry = {
    name: (name || '').trim().slice(0, 12) || 'אנונימי',
    time,
    date: Date.now(),
  };
  const list = (all[difficulty] || []).concat(entry);
  list.sort((a, b) => a.time - b.time);
  all[difficulty] = list.slice(0, MAX_ENTRIES);
  save(all);
  return { entry, scores: all[difficulty] };
}
