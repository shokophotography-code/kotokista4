// ===== Kotokista4 - Menu & Data Management =====

const STORAGE_KEY = 'kotokista4';

// State
let appData = null;
let stats = null;
let currentMode = null;

// ===== Storage =====
function loadStats() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw) {
    stats = JSON.parse(raw);
  } else {
    stats = {
      bestWpm: 0,
      avgAccuracy: 0,
      totalSessions: 0,
      totalAccuracy: 0,
      streak: 0,
      points: 0,
      lastLogin: null,
      completedGroups: { word: [], sentence: [] },
      reviewWords: []
    };
  }
  return stats;
}

function saveStats() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
}

// ===== Data Loading =====
async function loadData() {
  try {
    const res = await fetch('data.json');
    appData = await res.json();
    return appData;
  } catch (e) {
    console.error('データの読み込みに失敗:', e);
    return null;
  }
}

// ===== Stats Display =====
function renderStats() {
  document.getElementById('stat-wpm').textContent = stats.bestWpm;
  document.getElementById('stat-accuracy').textContent = stats.totalSessions > 0
    ? Math.round(stats.totalAccuracy / stats.totalSessions) + '%'
    : '0%';
  document.getElementById('stat-streak').textContent = stats.streak;
  document.getElementById('stat-points').textContent = stats.points;
}

// ===== Daily Bonus =====
function checkDailyBonus() {
  const today = new Date().toISOString().split('T')[0];
  const bonusEl = document.getElementById('daily-bonus');
  const bonusText = document.getElementById('bonus-text');

  if (stats.lastLogin === today) {
    bonusEl.classList.add('claimed');
    bonusText.textContent = '本日のボーナス獲得済み ✓';
  } else {
    // Check streak
    if (stats.lastLogin) {
      const last = new Date(stats.lastLogin);
      const now = new Date(today);
      const diff = Math.floor((now - last) / (1000 * 60 * 60 * 24));
      if (diff === 1) {
        stats.streak++;
      } else if (diff > 1) {
        stats.streak = 1;
      }
    } else {
      stats.streak = 1;
    }

    // Award bonus
    const bonusPoints = 10 + (stats.streak >= 7 ? 5 : 0);
    stats.points += bonusPoints;
    stats.lastLogin = today;
    saveStats();

    bonusText.textContent = `デイリーボーナス +${bonusPoints}pt をゲット！🎉 (${stats.streak}日連続)`;
    bonusEl.style.animation = 'fadeInUp 0.5s ease-out';
  }
}

// ===== Screen Management =====
function showScreen(screenId) {
  ['mode-screen', 'group-screen', 'basic-screen'].forEach(id => {
    document.getElementById(id).classList.add('hidden');
  });
  document.getElementById(screenId).classList.remove('hidden');
}

// ===== Group Grid =====
function renderGroupGrid(mode) {
  const grid = document.getElementById('group-grid');
  const title = document.getElementById('group-title');
  grid.innerHTML = '';

  const total = appData.words.length;
  const groupSize = 5;
  const groupCount = Math.ceil(total / groupSize);

  title.textContent = mode === 'word' ? '単語グループ選択' : '文章グループ選択';

  for (let i = 0; i < groupCount; i++) {
    const btn = document.createElement('button');
    btn.className = 'group-btn';
    const start = i * groupSize + 1;
    const end = Math.min((i + 1) * groupSize, total);
    btn.textContent = `${start}-${end}`;

    if (stats.completedGroups[mode] && stats.completedGroups[mode].includes(i)) {
      btn.classList.add('completed');
    }

    btn.addEventListener('click', () => {
      startGame(mode, i);
    });

    grid.appendChild(btn);
  }
}

// ===== Start Game =====
function startGame(mode, groupIndex) {
  const params = new URLSearchParams();
  params.set('mode', mode);
  params.set('group', groupIndex);
  window.location.href = `game.html?${params.toString()}`;
}

function startBasicGame(category) {
  const params = new URLSearchParams();
  params.set('mode', 'basic');
  params.set('category', category);
  window.location.href = `game.html?${params.toString()}`;
}

function startReviewGame() {
  if (!stats.reviewWords || stats.reviewWords.length === 0) {
    alert('復習する単語がありません。まずは単語モードか文章モードで練習しましょう！');
    return;
  }
  const params = new URLSearchParams();
  params.set('mode', 'review');
  window.location.href = `game.html?${params.toString()}`;
}

// ===== Event Listeners =====
function setupEvents() {
  // Mode buttons
  document.getElementById('btn-word-mode').addEventListener('click', () => {
    currentMode = 'word';
    renderGroupGrid('word');
    showScreen('group-screen');
  });

  document.getElementById('btn-sentence-mode').addEventListener('click', () => {
    currentMode = 'sentence';
    renderGroupGrid('sentence');
    showScreen('group-screen');
  });

  document.getElementById('btn-basic-mode').addEventListener('click', () => {
    showScreen('basic-screen');
  });

  document.getElementById('btn-review-mode').addEventListener('click', () => {
    startReviewGame();
  });

  // Back buttons
  document.getElementById('btn-back-mode').addEventListener('click', () => {
    showScreen('mode-screen');
  });

  document.getElementById('btn-back-basic').addEventListener('click', () => {
    showScreen('mode-screen');
  });

  // Basic category buttons
  document.querySelectorAll('.basic-category-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      startBasicGame(btn.dataset.category);
    });
  });
}

// ===== Init =====
async function init() {
  loadStats();
  await loadData();
  renderStats();
  checkDailyBonus();
  setupEvents();
}

document.addEventListener('DOMContentLoaded', init);
