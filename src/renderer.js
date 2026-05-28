(function () {
  'use strict';

  const CIRCUMFERENCE = 2 * Math.PI * 88;

  // ── DOM refs ──
  const $ = (id) => document.getElementById(id);
  const phaseLabel = $('phaseLabel');
  const timerDisplay = $('timerDisplay');
  const timerState = $('timerState');
  const ringProgress = $('ringProgress');
  const btnStart = $('btnStart');
  const btnReset = $('btnReset');
  const pomodoroCount = $('pomodoroCount');
  const todayStats = $('todayStats');
  const settingsToggle = $('settingsToggle');
  const settingsPanel = $('settingsPanel');

  // ── Sound ──
  let audioCtx = null;

  function playBeep() {
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.frequency.value = 880;
      osc.type = 'sine';
      gain.gain.setValueAtTime(0.3, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.5);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.5);
    } catch (e) { /* silent */ }
  }

  // ── Notifications ──
  function showNotification(title, body) {
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification(title, { body });
    } else if ('Notification' in window && Notification.permission !== 'denied') {
      Notification.requestPermission().then(perm => {
        if (perm === 'granted') new Notification(title, { body });
      });
    }
  }

  // ── Storage helpers ──
  function loadJSON(key, def) {
    try { return JSON.parse(localStorage.getItem(key)) || def; }
    catch { return def; }
  }

  function saveJSON(key, data) {
    localStorage.setItem(key, JSON.stringify(data));
  }

  // ── Timer ──
  const Timer = {
    state: 'idle',
    phase: 'focus',
    timeRemaining: 0,
    totalTime: 0,
    pomodorosInRound: 0,
    pomodoroTotal: 0,
    intervalId: null,
    settings: {
      focus: 25,
      shortBreak: 5,
      longBreak: 15,
      pomosPerRound: 4,
    },

    get phaseLabel() {
      return { focus: '专注', shortBreak: '短休息', longBreak: '长休息' }[this.phase];
    },
    get phaseColor() {
      return { focus: '#e74c3c', shortBreak: '#27ae60', longBreak: '#2980b9' }[this.phase];
    },
    get phaseMinutes() {
      return this.settings[this.phase];
    },

    init() {
      const saved = loadJSON('tomato-settings', null);
      if (saved) Object.assign(this.settings, saved);
      this.resetPhase('focus');
      this.render();
      this.loadStats();
    },

    resetPhase(phase) {
      this.phase = phase;
      this.totalTime = this.phaseMinutes * 60;
      this.timeRemaining = this.totalTime;
      if (this.state !== 'running') this.state = 'idle';
    },

    start() {
      if (this.state === 'running') { this.pause(); return; }
      if (this.state === 'paused') {
        this.state = 'running';
        btnStart.textContent = '暂停';
        btnStart.classList.add('running');
        this.tick();
        return;
      }
      this.state = 'running';
      btnStart.textContent = '暂停';
      btnStart.classList.add('running');
      this.tick();
    },

    pause() {
      if (this.state !== 'running') return;
      this.state = 'paused';
      clearInterval(this.intervalId);
      this.intervalId = null;
      btnStart.textContent = '继续';
      timerState.textContent = '已暂停';
    },

    reset() {
      clearInterval(this.intervalId);
      this.intervalId = null;
      this.state = 'idle';
      this.timeRemaining = this.totalTime;
      btnStart.textContent = '开始';
      btnStart.classList.remove('running');
      this.render();
    },

    tick() {
      clearInterval(this.intervalId);
      this.intervalId = setInterval(() => {
        this.timeRemaining--;
        this.render();
        if (this.timeRemaining <= 0) {
          clearInterval(this.intervalId);
          this.intervalId = null;
          this.onComplete();
        }
      }, 1000);
    },

    onComplete() {
      playBeep();
      const phaseNames = { focus: '专注', shortBreak: '短休息', longBreak: '长休息' };
      showNotification('番茄钟', `${phaseNames[this.phase]}已完成！`);

      if (this.phase === 'focus') {
        this.pomodoroTotal++;
        this.pomodorosInRound++;
        this.saveStats();
        if (this.pomodorosInRound >= this.settings.pomosPerRound) {
          this.pomodorosInRound = 0;
          this.resetPhase('longBreak');
        } else {
          this.resetPhase('shortBreak');
        }
      } else {
        this.resetPhase('focus');
      }

      this.state = 'idle';
      btnStart.textContent = '开始';
      btnStart.classList.remove('running');
      this.render();
    },

    render() {
      const mins = Math.floor(this.timeRemaining / 60);
      const secs = this.timeRemaining % 60;
      timerDisplay.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

      phaseLabel.textContent = this.phaseLabel;
      phaseLabel.style.color = this.phaseColor;

      const progress = this.totalTime > 0 ? 1 - this.timeRemaining / this.totalTime : 0;
      ringProgress.style.strokeDashoffset = CIRCUMFERENCE * (1 - progress);
      ringProgress.style.stroke = this.phaseColor;

      timerState.textContent = this.state === 'idle' ? '就绪' : this.state === 'running' ? '进行中' : '';
      pomodoroCount.textContent = `🍅 ${this.pomodoroTotal}`;
    },

    // ── Settings ──
    loadSettings() {
      const data = loadJSON('tomato-settings', null);
      if (data) {
        Object.assign(this.settings, data);
        this.resetPhase(this.phase);
        this.render();
      }
    },

    saveSettings() {
      saveJSON('tomato-settings', this.settings);
    },

    // ── Stats ──
    loadStats() {
      const data = loadJSON('tomato-stats', null);
      if (data) {
        this.pomodoroTotal = data.totalPomodoros || 0;
        this.renderStats(data);
      }
    },

    saveStats() {
      const data = loadJSON('tomato-stats', { totalPomodoros: 0, dailyRecords: {} });
      data.totalPomodoros = this.pomodoroTotal;
      const today = new Date().toISOString().slice(0, 10);
      if (!data.dailyRecords[today]) data.dailyRecords[today] = 0;
      data.dailyRecords[today]++;
      saveJSON('tomato-stats', data);
      this.renderStats(data);
    },

    renderStats(data) {
      const today = new Date().toISOString().slice(0, 10);
      const todayCount = data?.dailyRecords?.[today] || 0;
      todayStats.textContent = `今日 ${todayCount * this.settings.focus}m`;
      pomodoroCount.textContent = `🍅 ${this.pomodoroTotal}`;
    },
  };

  // ── Settings panel ──
  let settingsOpen = false;

  settingsToggle.addEventListener('click', () => {
    settingsOpen = !settingsOpen;
    settingsPanel.classList.toggle('open', settingsOpen);
    $('inputFocus').value = Timer.settings.focus;
    $('inputShortBreak').value = Timer.settings.shortBreak;
    $('inputLongBreak').value = Timer.settings.longBreak;
    $('inputPomosPerRound').value = Timer.settings.pomosPerRound;
  });

  $('btnSaveSettings').addEventListener('click', () => {
    Timer.settings.focus = Math.max(1, parseInt($('inputFocus').value) || 25);
    Timer.settings.shortBreak = Math.max(1, parseInt($('inputShortBreak').value) || 5);
    Timer.settings.longBreak = Math.max(1, parseInt($('inputLongBreak').value) || 15);
    Timer.settings.pomosPerRound = Math.max(2, parseInt($('inputPomosPerRound').value) || 4);
    Timer.saveSettings();
    Timer.resetPhase(Timer.phase);
    Timer.render();
    settingsOpen = false;
    settingsPanel.classList.remove('open');
  });

  // ── Controls ──
  btnStart.addEventListener('click', () => Timer.start());
  btnReset.addEventListener('click', () => Timer.reset());

  // ── Keyboard shortcut ──
  document.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); Timer.start(); }
  });

  // ── Request notification permission on first interaction ──
  document.addEventListener('click', () => {
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission();
    }
  }, { once: true });

  // ── Update page title with remaining time ──
  setInterval(() => {
    if (Timer.state === 'running' || Timer.state === 'paused') {
      const mins = Math.floor(Timer.timeRemaining / 60);
      const secs = Timer.timeRemaining % 60;
      document.title = `🍅 ${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')} - 番茄钟`;
    } else {
      document.title = '🍅 番茄钟';
    }
  }, 1000);

  // ── Init ──
  ringProgress.style.strokeDasharray = CIRCUMFERENCE;
  Timer.init();

})();
