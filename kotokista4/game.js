// ===== Kotokista4 - Game Core Logic =====

const STORAGE_KEY = 'kotokista4';

// ===== State =====
let appData = null;
let stats = null;
let gameItems = [];       // Items to type in this session
let currentIndex = 0;     // Current item index
let targetText = '';      // Current text to type
let typedChars = [];      // Per-character results
let charIndex = 0;        // Current character position
let startTime = null;
let totalKeystrokes = 0;
let correctKeystrokes = 0;
let mistakes = [];        // { expected, typed, word }
let isMuted = false;
let gameMode = '';
let groupIndex = 0;
let basicCategory = '';

// ===== DOM Elements =====
const els = {};

function cacheDom() {
  els.progressBar = document.getElementById('progress-bar');
  els.displayJapanese = document.getElementById('display-japanese');
  els.displayEnglish = document.getElementById('display-english');
  els.exampleLabel = document.getElementById('example-label');
  els.displayExample = document.getElementById('display-example');
  els.typingDisplay = document.getElementById('typing-display');
  els.hiddenInput = document.getElementById('hidden-input');
  els.focusHint = document.getElementById('focus-hint');
  els.liveWpm = document.getElementById('live-wpm');
  els.liveAccuracy = document.getElementById('live-accuracy');
  els.liveProgress = document.getElementById('live-progress');
  els.gameArea = document.getElementById('game-area');
  els.resultScreen = document.getElementById('result-screen');
  els.resultWpm = document.getElementById('result-wpm');
  els.resultAccuracy = document.getElementById('result-accuracy');
  els.resultPoints = document.getElementById('result-points');
  els.wpmCircleFill = document.getElementById('wpm-circle-fill');
  els.accuracyCircleFill = document.getElementById('accuracy-circle-fill');
  els.mistakesList = document.getElementById('mistakes-list');
  els.mistakesItems = document.getElementById('mistakes-items');
  els.btnSpeak = document.getElementById('btn-speak');
  els.btnMute = document.getElementById('btn-mute');
  els.btnRetry = document.getElementById('btn-retry');
  els.wordDisplay = document.getElementById('word-display');
}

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
  // Ensure arrays exist
  if (!stats.completedGroups) stats.completedGroups = { word: [], sentence: [] };
  if (!stats.reviewWords) stats.reviewWords = [];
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

// ===== Speech =====
function speak(text) {
  if (isMuted || !window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'en-GB';
  utterance.rate = 0.9;
  utterance.pitch = 1;
  window.speechSynthesis.speak(utterance);
}

// ===== Game Setup =====
function parseParams() {
  const params = new URLSearchParams(window.location.search);
  gameMode = params.get('mode') || 'word';
  groupIndex = parseInt(params.get('group') || '0');
  basicCategory = params.get('category') || 'homeRow';
}

function prepareGameItems() {
  if (gameMode === 'word') {
    const start = groupIndex * 5;
    const items = appData.words.slice(start, start + 5);
    gameItems = items.map(w => ({
      text: w.word,
      japanese: w.japanese,
      example: w.example,
      exampleJapanese: w.exampleJapanese,
      id: w.id
    }));
  } else if (gameMode === 'sentence') {
    const start = groupIndex * 5;
    const items = appData.words.slice(start, start + 5);
    gameItems = items.map(w => ({
      text: w.example,
      japanese: w.exampleJapanese,
      word: w.word,
      wordJapanese: w.japanese,
      id: w.id
    }));
  } else if (gameMode === 'basic') {
    const phrases = appData.basicTyping[basicCategory] || [];
    gameItems = phrases.map((text, i) => ({
      text: text,
      japanese: '',
      id: `basic-${i}`
    }));
  } else if (gameMode === 'review') {
    // Build items from review words
    const reviewIds = stats.reviewWords || [];
    const items = appData.words.filter(w => reviewIds.includes(w.id));
    if (items.length === 0) {
      alert('復習する単語がありません。');
      window.location.href = 'index.html';
      return;
    }
    // Shuffle
    for (let i = items.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [items[i], items[j]] = [items[j], items[i]];
    }
    gameItems = items.slice(0, 10).map(w => ({
      text: w.word,
      japanese: w.japanese,
      example: w.example,
      exampleJapanese: w.exampleJapanese,
      id: w.id
    }));
  }
}

// ===== Render Current Item =====
function renderItem() {
  const item = gameItems[currentIndex];
  if (!item) return;

  targetText = item.text;
  typedChars = [];
  charIndex = 0;

  // Display word/sentence info
  els.displayJapanese.textContent = item.japanese || '';

  if (gameMode === 'word' || gameMode === 'review') {
    els.displayEnglish.textContent = item.text;
    if (item.example) {
      els.exampleLabel.classList.remove('hidden');
      els.displayExample.classList.remove('hidden');
      els.displayExample.textContent = item.example;
    } else {
      els.exampleLabel.classList.add('hidden');
      els.displayExample.classList.add('hidden');
    }
  } else if (gameMode === 'sentence') {
    els.displayEnglish.textContent = '';
    if (item.word) {
      els.displayJapanese.textContent = `${item.wordJapanese || ''} — ${item.japanese}`;
    }
    els.exampleLabel.classList.add('hidden');
    els.displayExample.classList.add('hidden');
  } else {
    // basic
    els.displayEnglish.textContent = '';
    els.exampleLabel.classList.add('hidden');
    els.displayExample.classList.add('hidden');
  }

  // Render typing characters
  renderTypingChars();

  // Update progress
  els.liveProgress.textContent = `${currentIndex + 1}/${gameItems.length}`;
  const pct = ((currentIndex) / gameItems.length) * 100;
  els.progressBar.style.width = `${pct}%`;

  // Speak
  speak(item.text);

  // Focus input
  els.hiddenInput.value = '';
  els.hiddenInput.focus();
}

function renderTypingChars() {
  els.typingDisplay.innerHTML = '';
  for (let i = 0; i < targetText.length; i++) {
    const span = document.createElement('span');
    span.className = 'char';
    const ch = targetText[i];
    span.textContent = ch === ' ' ? '\u00A0' : ch;
    if (ch === ' ') span.classList.add('space-char');

    if (i < charIndex) {
      // Already typed
      if (typedChars[i] === true) {
        span.classList.add('correct');
      } else {
        span.classList.add('incorrect');
      }
    } else if (i === charIndex) {
      span.classList.add('active');
    } else {
      span.classList.add('waiting');
    }

    els.typingDisplay.appendChild(span);
  }
}

// ===== Input Handling =====
function handleKeydown(e) {
  if (e.key === 'Tab' || e.key === 'Escape') return;

  // Ignore modifier keys alone
  if (['Shift', 'Control', 'Alt', 'Meta', 'CapsLock'].includes(e.key)) return;

  // Start timer on first keypress
  if (!startTime) {
    startTime = Date.now();
  }

  if (e.key === 'Backspace') {
    // Allow backspace to correct
    if (charIndex > 0) {
      charIndex--;
      typedChars.pop();
      totalKeystrokes++; // Count backspace as keystroke
      renderTypingChars();
      updateLiveStats();
    }
    e.preventDefault();
    return;
  }

  // Only process printable characters
  if (e.key.length !== 1) return;

  e.preventDefault();

  const expected = targetText[charIndex];
  const typed = e.key;
  totalKeystrokes++;

  if (typed === expected) {
    typedChars.push(true);
    correctKeystrokes++;
  } else {
    typedChars.push(false);
    mistakes.push({
      expected: expected,
      typed: typed,
      word: gameItems[currentIndex].text,
      position: charIndex
    });
  }

  charIndex++;
  renderTypingChars();
  updateLiveStats();

  // Check if current item completed
  if (charIndex >= targetText.length) {
    // Check if any mistakes in this word - add to review
    const hadMistake = typedChars.some(c => c === false);
    if (hadMistake && gameItems[currentIndex].id && typeof gameItems[currentIndex].id === 'number') {
      if (!stats.reviewWords.includes(gameItems[currentIndex].id)) {
        stats.reviewWords.push(gameItems[currentIndex].id);
      }
    }
    // If perfect in review mode, remove from review
    if (!hadMistake && gameMode === 'review' && typeof gameItems[currentIndex].id === 'number') {
      stats.reviewWords = stats.reviewWords.filter(id => id !== gameItems[currentIndex].id);
    }

    currentIndex++;
    if (currentIndex >= gameItems.length) {
      finishGame();
    } else {
      setTimeout(() => renderItem(), 300);
    }
  }
}

// ===== Live Stats =====
function updateLiveStats() {
  // WPM: (characters / 5) / minutes
  if (startTime) {
    const elapsed = (Date.now() - startTime) / 1000 / 60; // minutes
    if (elapsed > 0) {
      const wpm = Math.round((correctKeystrokes / 5) / elapsed);
      els.liveWpm.textContent = wpm;
    }
  }

  // Accuracy
  if (totalKeystrokes > 0) {
    const acc = Math.round((correctKeystrokes / totalKeystrokes) * 100);
    els.liveAccuracy.textContent = acc + '%';
  }
}

// ===== Finish Game =====
function finishGame() {
  const elapsed = (Date.now() - startTime) / 1000 / 60;
  const finalWpm = elapsed > 0 ? Math.round((correctKeystrokes / 5) / elapsed) : 0;
  const finalAccuracy = totalKeystrokes > 0 ? Math.round((correctKeystrokes / totalKeystrokes) * 100) : 0;

  // Calculate points
  let points = Math.round(finalWpm * (finalAccuracy / 100));
  if (finalAccuracy === 100) points += 20; // Perfect bonus

  // Update stats
  if (finalWpm > stats.bestWpm) stats.bestWpm = finalWpm;
  stats.totalSessions++;
  stats.totalAccuracy += finalAccuracy;
  stats.points += points;

  // Mark group completed
  if ((gameMode === 'word' || gameMode === 'sentence') && finalAccuracy >= 80) {
    if (!stats.completedGroups[gameMode]) stats.completedGroups[gameMode] = [];
    if (!stats.completedGroups[gameMode].includes(groupIndex)) {
      stats.completedGroups[gameMode].push(groupIndex);
    }
  }

  saveStats();

  // Show result
  els.gameArea.classList.add('hidden');
  els.resultScreen.classList.remove('hidden');
  els.progressBar.style.width = '100%';

  // Animate circles
  els.resultWpm.textContent = finalWpm;
  els.resultAccuracy.textContent = finalAccuracy + '%';
  els.resultPoints.textContent = points;

  // Circle animations
  const circumference = 2 * Math.PI * 54; // ~339.292
  setTimeout(() => {
    // WPM circle (max 150 WPM for visualization)
    const wpmPct = Math.min(finalWpm / 150, 1);
    els.wpmCircleFill.style.strokeDashoffset = circumference * (1 - wpmPct);

    // Accuracy circle
    const accPct = finalAccuracy / 100;
    els.accuracyCircleFill.style.strokeDashoffset = circumference * (1 - accPct);
  }, 100);

  // Show mistakes
  if (mistakes.length > 0) {
    els.mistakesList.classList.remove('hidden');
    els.mistakesItems.innerHTML = '';

    // Group mistakes by word
    const grouped = {};
    mistakes.forEach(m => {
      if (!grouped[m.word]) grouped[m.word] = [];
      grouped[m.word].push(m);
    });

    Object.keys(grouped).forEach(word => {
      const div = document.createElement('div');
      div.className = 'mistake-item';
      const errors = grouped[word].map(m =>
        `"${m.typed}" → "${m.expected}"`
      ).join(', ');
      div.innerHTML = `
        <span>${word}</span>
        <span class="wrong">${errors}</span>
      `;
      els.mistakesItems.appendChild(div);
    });
  }
}

// ===== Focus Management =====
function setupFocus() {
  // Show hint when input loses focus
  els.hiddenInput.addEventListener('blur', () => {
    els.focusHint.classList.remove('hidden');
  });

  els.hiddenInput.addEventListener('focus', () => {
    els.focusHint.classList.add('hidden');
  });

  // Click anywhere in typing area to focus
  els.typingDisplay.addEventListener('click', () => {
    els.hiddenInput.focus();
  });

  document.addEventListener('click', (e) => {
    if (els.resultScreen.classList.contains('hidden')) {
      els.hiddenInput.focus();
    }
  });
}

// ===== Event Listeners =====
function setupEvents() {
  // Keyboard input
  els.hiddenInput.addEventListener('keydown', handleKeydown);

  // Speak button
  els.btnSpeak.addEventListener('click', (e) => {
    e.stopPropagation();
    if (gameItems[currentIndex]) {
      speak(gameItems[currentIndex].text);
    }
  });

  // Mute button
  els.btnMute.addEventListener('click', (e) => {
    e.stopPropagation();
    isMuted = !isMuted;
    els.btnMute.textContent = isMuted ? '🔇' : '🔈';
    els.btnMute.classList.toggle('muted', isMuted);
    if (isMuted) window.speechSynthesis.cancel();
  });

  // Retry button
  els.btnRetry.addEventListener('click', (e) => {
    e.stopPropagation();
    resetGame();
  });
}

// ===== Reset =====
function resetGame() {
  currentIndex = 0;
  charIndex = 0;
  targetText = '';
  typedChars = [];
  totalKeystrokes = 0;
  correctKeystrokes = 0;
  mistakes = [];
  startTime = null;

  els.resultScreen.classList.add('hidden');
  els.gameArea.classList.remove('hidden');
  els.mistakesList.classList.add('hidden');

  renderItem();
}

// ===== Init =====
async function init() {
  cacheDom();
  loadStats();
  parseParams();
  await loadData();

  if (!appData) {
    alert('データの読み込みに失敗しました。');
    window.location.href = 'index.html';
    return;
  }

  prepareGameItems();

  if (gameItems.length === 0) {
    alert('ゲームアイテムがありません。');
    window.location.href = 'index.html';
    return;
  }

  setupFocus();
  setupEvents();
  renderItem();
}

document.addEventListener('DOMContentLoaded', init);
