/* ============================================
   Sitewide music player — 6 synthesized genres
   Ambient · Lo-fi · Synthwave · Chiptune · Jazz · Classical
   Everything is synthesized live with the Web Audio
   API: no audio files, no downloads, no copyright
   concerns. A floating 🎵 button (bottom center)
   appears on every page; volume AND chosen genre
   persist sitewide.
   ============================================ */

(function () {
  'use strict';

  const VOL_KEY = 'musicVolume';
  const GENRE_KEY = 'musicGenre';
  const DEFAULT_VOLUME = 0.6;

  /* ---------- genre presets ----------
     Each preset defines its own progression, tempo,
     waveforms, filter, delay and pluck character so
     the six moods are audibly distinct.            */
  const GENRES = [
    {
      id: 'ambient', name: 'Ambient',
      subtitle: 'slow pads · drifting arpeggio',
      chords: [
        [110.00, 164.81, 220.00, 261.63], // Am
        [ 87.31, 130.81, 174.61, 220.00], // F
        [130.81, 196.00, 261.63, 329.63], // C
        [ 98.00, 146.83, 196.00, 246.94]  // G
      ],
      arpSteps: [0, 2, 1, 3, 1, 2, 0, 3],
      octPattern: [2, 2, 2, 2, 4, 4, 4, 4],
      chordMs: 5000, arpMs: 750, chordRamp: 2.2,
      padTypes: ['sine', 'triangle', 'sine', 'sine'], padGain: 0.05,
      pluckType: 'triangle', pluckGain: 0.08, pluckDecay: 1.4,
      filterType: 'lowpass', filterFreq: 900, filterQ: 0.6,
      lfoDepth: 350, lfoRate: 0.06,
      delayTime: 0.38, feedback: 0.34
    },
    {
      id: 'lofi', name: 'Lo-fi',
      subtitle: 'warm 7ths · unhurried & dusty',
      chords: [
        [130.81, 164.81, 196.00, 246.94], // Cmaj7
        [110.00, 130.81, 164.81, 196.00], // Am7
        [146.83, 174.61, 220.00, 261.63], // Dm7
        [ 98.00, 123.47, 146.83, 174.61]  // G7
      ],
      arpSteps: [3, 1, 2, 0, 2, 3, 1, 0],
      octPattern: [1, 2, 1, 2, 1, 2, 2, 1],
      chordMs: 6000, arpMs: 900, chordRamp: 2.5,
      padTypes: ['sine', 'sine', 'triangle', 'sine'], padGain: 0.05,
      pluckType: 'sine', pluckGain: 0.06, pluckDecay: 1.2,
      filterType: 'lowpass', filterFreq: 750, filterQ: 0.7,
      lfoDepth: 180, lfoRate: 0.04,
      delayTime: 0.30, feedback: 0.25
    },
    {
      id: 'synthwave', name: 'Synthwave',
      subtitle: 'saw leads · neon drive',
      chords: [
        [110.00, 164.81, 220.00, 329.63], // Am
        [ 87.31, 174.61, 220.00, 349.23], // F
        [146.83, 220.00, 261.63, 349.23], // Dm
        [ 82.41, 123.47, 164.81, 246.94]  // E
      ],
      arpSteps: [0, 1, 2, 3, 2, 1, 0, 2],
      octPattern: [2, 4, 2, 4, 2, 4, 4, 2],
      chordMs: 3200, arpMs: 320, chordRamp: 0.6,
      padTypes: ['sawtooth', 'sawtooth', 'triangle', 'sawtooth'], padGain: 0.03,
      pluckType: 'sawtooth', pluckGain: 0.07, pluckDecay: 0.5,
      filterType: 'lowpass', filterFreq: 2200, filterQ: 1.4,
      lfoDepth: 900, lfoRate: 0.12,
      delayTime: 0.30, feedback: 0.42
    },
    {
      id: 'chiptune', name: 'Chiptune',
      subtitle: 'square waves · 8-bit hurry',
      chords: [
        [261.63, 329.63, 392.00, 523.25], // C
        [196.00, 246.94, 293.66, 392.00], // G
        [220.00, 261.63, 329.63, 440.00], // Am
        [174.61, 220.00, 261.63, 349.23]  // F
      ],
      arpSteps: [0, 1, 2, 3, 2, 3, 1, 2],
      octPattern: [2, 4, 2, 4, 2, 4, 2, 4],
      chordMs: 2400, arpMs: 160, chordRamp: 0.05,
      padTypes: ['square', 'square', 'triangle', 'square'], padGain: 0.02,
      pluckType: 'square', pluckGain: 0.07, pluckDecay: 0.25,
      filterType: 'lowpass', filterFreq: 4500, filterQ: 0.4,
      lfoDepth: 400, lfoRate: 0.2,
      delayTime: 0.18, feedback: 0.20
    },
    {
      id: 'jazz', name: 'Jazz',
      subtitle: '9ths & 13ths · smoky club',
      chords: [
        [146.83, 220.00, 261.63, 329.63], // Dm9
        [ 98.00, 146.83, 220.00, 261.63], // G13
        [130.81, 196.00, 246.94, 293.66], // Cmaj9
        [110.00, 174.61, 220.00, 277.18]  // A7
      ],
      arpSteps: [2, 0, 3, 1, 0, 2, 1, 3],
      octPattern: [1, 2, 1, 2, 1, 2, 1, 4],
      chordMs: 6500, arpMs: 850, chordRamp: 2.4,
      padTypes: ['triangle', 'sine', 'triangle', 'sine'], padGain: 0.045,
      pluckType: 'triangle', pluckGain: 0.07, pluckDecay: 1.0,
      filterType: 'lowpass', filterFreq: 1300, filterQ: 0.8,
      lfoDepth: 300, lfoRate: 0.05,
      delayTime: 0.28, feedback: 0.30
    },
    {
      id: 'classical', name: 'Classical',
      subtitle: 'long bows · unhurried piano',
      chords: [
        [130.81, 196.00, 261.63, 329.63], // C
        [ 98.00, 146.83, 246.94, 293.66], // G
        [110.00, 164.81, 261.63, 329.63], // Am
        [ 87.31, 174.61, 220.00, 261.63]  // F
      ],
      arpSteps: [0, 2, 3, 1, 2, 0, 1, 3],
      octPattern: [1, 2, 1, 2, 1, 4, 1, 2],
      chordMs: 7000, arpMs: 620, chordRamp: 3.0,
      padTypes: ['triangle', 'sine', 'triangle', 'sine'], padGain: 0.05,
      pluckType: 'triangle', pluckGain: 0.08, pluckDecay: 1.6,
      filterType: 'lowpass', filterFreq: 1500, filterQ: 0.5,
      lfoDepth: 450, lfoRate: 0.05,
      delayTime: 0.45, feedback: 0.38
    }
  ];

  /* ---------- live state ---------- */

  let genreIndex = 0;
  try {
    const savedGenre = localStorage.getItem(GENRE_KEY);
    if (savedGenre) {
      const i = GENRES.findIndex((g) => g.id === savedGenre);
      if (i >= 0) genreIndex = i;
    }
  } catch (e) { /* private mode */ }

  let ctx = null;
  let master = null;   // overall volume * duck level
  let filter = null;   // shared lowpass for pads + plucks
  let lfoGain = null;  // filter sweep depth
  let delay = null;
  let feedback = null;
  let pads = [];
  let chordTimer = null;
  let arpTimer = null;
  let playing = false;
  let chordIndex = 0;
  let arpStep = 0;
  let volume = DEFAULT_VOLUME;
  const ducks = {};    // reason -> level (voice/mic ducking)

  try {
    const saved = parseFloat(localStorage.getItem(VOL_KEY));
    if (Number.isFinite(saved) && saved >= 0 && saved <= 1) volume = saved;
  } catch (e) { /* private mode */ }

  const g = () => GENRES[genreIndex];

  /* ---------- audio engine ---------- */

  function duckLevel() {
    let level = 1;
    for (const key in ducks) level = Math.min(level, ducks[key]);
    return level;
  }

  function applyGain(rampMs) {
    if (!ctx || !master) return;
    const now = ctx.currentTime;
    const target = playing ? volume * duckLevel() : 0;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(master.gain.value, now);
    master.gain.linearRampToValueAtTime(target, now + (rampMs || 150) / 1000);
  }

  /* Push the active preset's settings onto the graph */
  function applyGenreSettings(retune) {
    if (!ctx) return;
    const p = g();

    if (filter) {
      filter.type = p.filterType;
      filter.frequency.setTargetAtTime(p.filterFreq, ctx.currentTime, 0.2);
      filter.Q.value = p.filterQ;
    }
    if (lfoGain) lfoGain.gain.setTargetAtTime(p.lfoDepth, ctx.currentTime, 0.2);
    if (delay) delay.delayTime.setTargetAtTime(p.delayTime, ctx.currentTime, 0.2);
    if (feedback) feedback.gain.setTargetAtTime(p.feedback, ctx.currentTime, 0.2);

    for (let i = 0; i < pads.length; i++) {
      pads[i].type = p.padTypes[i];
      pads[i].gainNode.gain.setTargetAtTime(p.padGain, ctx.currentTime, 0.2);
      if (retune) {
        const param = pads[i].frequency;
        const target = p.chords[chordIndex % p.chords.length][i];
        param.cancelScheduledValues(ctx.currentTime);
        param.setValueAtTime(param.value, ctx.currentTime);
        param.exponentialRampToValueAtTime(target, ctx.currentTime + p.chordRamp);
      }
    }
  }

  function ensureContext() {
    if (ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;

    const p = g();

    ctx = new AC();

    master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);

    filter = ctx.createBiquadFilter();
    filter.type = p.filterType;
    filter.frequency.value = p.filterFreq;
    filter.Q.value = p.filterQ;
    filter.connect(master);

    // slow filter sweep so the pad gently breathes
    const lfo = ctx.createOscillator();
    lfoGain = ctx.createGain();
    lfo.frequency.value = p.lfoRate;
    lfoGain.gain.value = p.lfoDepth;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start();

    // shared feedback delay = space for the arpeggio
    delay = ctx.createDelay(1.0);
    delay.delayTime.value = p.delayTime;
    feedback = ctx.createGain();
    feedback.gain.value = p.feedback;
    delay.connect(feedback);
    feedback.connect(delay);
    delay.connect(master);

    // four pad voices
    const pans = [-0.55, 0.35, -0.2, 0.55];
    for (let i = 0; i < 4; i++) {
      const osc = ctx.createOscillator();
      osc.type = p.padTypes[i];
      osc.frequency.value = p.chords[0][i];
      osc.detune.value = (i % 2 === 0 ? -4 : 5);
      const gain = ctx.createGain();
      gain.gain.value = p.padGain;
      osc.connect(gain);
      if (ctx.createStereoPanner) {
        const pan = ctx.createStereoPanner();
        pan.pan.value = pans[i];
        gain.connect(pan);
        pan.connect(filter);
      } else {
        gain.connect(filter);
      }
      osc.start();
      osc.gainNode = gain; // stash so presets can adjust level
      pads.push(osc);
    }
    return true;
  }

  function nextChord() {
    if (!ctx) return;
    const p = g();
    chordIndex = (chordIndex + 1) % p.chords.length;
    const chord = p.chords[chordIndex];
    const now = ctx.currentTime;
    for (let i = 0; i < pads.length; i++) {
      const param = pads[i].frequency;
      param.cancelScheduledValues(now);
      param.setValueAtTime(param.value, now);
      param.exponentialRampToValueAtTime(chord[i], now + p.chordRamp);
    }
  }

  function pluck() {
    if (!ctx) return;
    const p = g();
    const chord = p.chords[chordIndex % p.chords.length];
    const tone = p.arpSteps[arpStep % p.arpSteps.length];
    arpStep++;
    const oct = p.octPattern[(arpStep - 1) % p.octPattern.length];
    const freq = chord[tone] * oct;
    const now = ctx.currentTime + 0.03;

    const osc = ctx.createOscillator();
    osc.type = p.pluckType;
    osc.frequency.value = freq;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(p.pluckGain, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + p.pluckDecay);

    osc.connect(gain);
    if (ctx.createStereoPanner) {
      const pan = ctx.createStereoPanner();
      pan.pan.value = (arpStep % 2 ? 0.45 : -0.45);
      gain.connect(pan);
      pan.connect(filter);
      pan.connect(delay);
    } else {
      gain.connect(filter);
      gain.connect(delay);
    }

    osc.start(now);
    osc.stop(now + p.pluckDecay + 0.1);
    osc.onended = () => {
      try { osc.disconnect(); gain.disconnect(); } catch (e) { /* already gone */ }
    };
  }

  /* ---------- transport ---------- */

  function restartTimers() {
    if (chordTimer) { clearInterval(chordTimer); chordTimer = null; }
    if (arpTimer) { clearInterval(arpTimer); arpTimer = null; }
    if (!playing) return;
    chordTimer = setInterval(nextChord, g().chordMs);
    arpTimer = setInterval(pluck, g().arpMs);
  }

  function startEngine() {
    playing = true;
    restartTimers();
    pluck();
    applyGain(600);
    updateUI();
  }

  function play() {
    if (playing) return;
    if (!ensureContext()) {
      setNote('Sorry — the Web Audio API is not available in this browser.');
      openPanel();
      return;
    }
    if (ctx.state === 'suspended') {
      ctx.resume().then(startEngine).catch(() => {
        // Browser wants one more direct click before making sound
        openPanel();
        setNote('Tap ▶ once more to allow audio (browsers require a click).');
        updateUI();
      });
    } else {
      startEngine();
    }
  }

  function pause() {
    if (!playing) return;
    playing = false;
    restartTimers();
    applyGain(400);
    updateUI();
    setTimeout(() => {
      if (!playing && ctx && ctx.state === 'running') {
        ctx.suspend().catch(() => { /* ignore */ });
      }
    }, 550);
  }

  function setVolume(v) {
    volume = Math.max(0, Math.min(1, v));
    try { localStorage.setItem(VOL_KEY, String(volume)); } catch (e) { /* private mode */ }
    if (volumeEl) volumeEl.value = String(Math.round(volume * 100));
    applyGain(80);
  }

  /* Switch to a genre by index — retunes the running
     engine, restarts the loops at the new tempo, and
     remembers the choice sitewide.                  */
  function setGenre(index, announce) {
    const next = ((index % GENRES.length) + GENRES.length) % GENRES.length;
    if (next === genreIndex && !announce) return;
    genreIndex = next;
    chordIndex = 0;
    arpStep = 0;
    try { localStorage.setItem(GENRE_KEY, g().id); } catch (e) { /* private mode */ }

    if (ctx) {
      applyGenreSettings(true);
      restartTimers();
      if (playing) pluck();
    }
    updateUI();
    if (announce && playing) setNote('Now playing: ' + g().name + ' — ' + g().subtitle + '.');
  }

  function nextGenre() { setGenre(genreIndex + 1, true); }

  /* Ducking: lower the music while Dawn speaks or the mic listens */
  function duck(reason, level) {
    ducks[reason] = (typeof level === 'number') ? level : 0.25;
    applyGain(150);
  }

  function unduck(reason) {
    delete ducks[reason];
    applyGain(250);
  }

  /* ---------- UI ---------- */

  let btn = null;
  let panel = null;
  let playBtn = null;
  let skipBtn = null;
  let genreSel = null;
  let titleEl = null;
  let stateEl = null;
  let volumeEl = null;
  let noteEl = null;

  function defaultNote() {
    return g().name + ' — ' + g().subtitle +
      '. Six genres, generated in your browser with the Web Audio API — nothing is downloaded or streamed.';
  }

  function setNote(text) {
    if (noteEl) noteEl.textContent = text;
  }

  function updateUI() {
    if (btn) {
      btn.textContent = playing ? '🎶' : '🎵';
      btn.classList.toggle('playing', playing);
      btn.title = playing ? 'Pause music' : 'Play music';
    }
    if (playBtn) playBtn.textContent = playing ? '⏸' : '▶';
    if (stateEl) stateEl.textContent = playing ? 'Playing…' : 'Paused';
    if (titleEl) titleEl.textContent = 'Galaxy Radio — ' + g().name;
    if (genreSel) genreSel.value = String(genreIndex);
    if (skipBtn) skipBtn.title = 'Skip to next genre (now: ' + g().name + ')';
    if (noteEl && playing) setNote(defaultNote());
  }

  function openPanel() {
    if (panel) panel.classList.add('open');
  }

  function closePanel() {
    if (panel) panel.classList.remove('open');
  }

  function togglePanel() {
    if (panel) panel.classList.toggle('open');
  }

  function buildUI() {
    if (!document.body || document.querySelector('.music-toggle')) return;

    btn = document.createElement('button');
    btn.className = 'music-toggle';
    btn.type = 'button';
    btn.setAttribute('aria-label', 'Toggle music');
    btn.title = 'Play music';
    btn.textContent = '🎵';

    panel = document.createElement('div');
    panel.className = 'music-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'Music player');

    const options = GENRES.map((genre, i) =>
      '<option value="' + i + '">' + genre.name + '</option>'
    ).join('');

    panel.innerHTML = [
      '<div class="music-head">',
      '  <div>',
      '    <h3 class="music-title">Galaxy Radio</h3>',
      '    <span class="music-sub">6 genres · synthesized live · no audio files</span>',
      '  </div>',
      '  <button class="music-close" type="button" aria-label="Close music player">&times;</button>',
      '</div>',
      '<div class="music-controls">',
      '  <button class="music-play" type="button" aria-label="Play or pause music">▶</button>',
      '  <button class="music-skip" type="button" aria-label="Skip to next genre">&#9197;</button>',
      '  <div class="music-meta">',
      '    <span class="music-state">Paused</span>',
      '    <input class="music-volume" type="range" min="0" max="100" step="1" aria-label="Volume">',
      '  </div>',
      '</div>',
      '<label class="music-genre-row">',
      '  <span>Genre</span>',
      '  <select class="music-genre" aria-label="Choose genre">' + options + '</select>',
      '</label>',
      '<p class="music-note"></p>'
    ].join('');

    document.body.appendChild(btn);
    document.body.appendChild(panel);

    playBtn = panel.querySelector('.music-play');
    skipBtn = panel.querySelector('.music-skip');
    genreSel = panel.querySelector('.music-genre');
    titleEl = panel.querySelector('.music-title');
    stateEl = panel.querySelector('.music-state');
    volumeEl = panel.querySelector('.music-volume');
    noteEl = panel.querySelector('.music-note');
    volumeEl.value = String(Math.round(volume * 100));

    btn.addEventListener('click', (e) => { e.stopPropagation(); togglePanel(); });
    panel.addEventListener('click', (e) => e.stopPropagation());
    panel.querySelector('.music-close').addEventListener('click', closePanel);
    playBtn.addEventListener('click', () => { if (playing) pause(); else play(); });
    skipBtn.addEventListener('click', nextGenre);
    genreSel.addEventListener('change', () => {
      setGenre(parseInt(genreSel.value, 10), true);
    });
    volumeEl.addEventListener('input', () => setVolume(parseInt(volumeEl.value, 10) / 100));

    document.addEventListener('click', closePanel);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closePanel(); });

    setNote(defaultNote());
    updateUI();
  }

  /* ---------- public API (used by chat commands + voice hooks) ---------- */

  window.musicToggle = function () { if (playing) pause(); else play(); };
  window.musicPlay = play;
  window.musicPause = pause;
  window.musicIsPlaying = function () { return playing; };
  window.musicDuck = duck;
  window.musicUnduck = unduck;
  window.musicNextGenre = nextGenre;
  window.musicSetGenre = function (which) {
    if (typeof which === 'number') { setGenre(which, true); return; }
    const i = GENRES.findIndex((x) => x.id === String(which).toLowerCase());
    if (i >= 0) setGenre(i, true);
  };
  window.musicGenre = function () { return g().id; };
  window.musicGenres = function () { return GENRES.map((x) => ({ id: x.id, name: x.name })); };

  document.addEventListener('DOMContentLoaded', buildUI);
})();
