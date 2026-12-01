/* ============================================
   Assignment 8 — scripted LIVE DEMO for the
   Security Monitoring Dashboard.

   Pressing "Run Live Demo" replays a hand-written,
   fully SIMULATED scenario in real time: rows stream
   into the Recent Security Events table, the stat
   counters tick, and the threat badge climbs from
   LOW to HIGH. Nothing is measured or transmitted —
   it is a presentation aid, same data style as the
   rest of the page (RFC 5737 sample IPs only).
   ============================================ */

(function () {
  'use strict';

  /* --- Scripted timeline ----------------------------------------
     at:      ms after start
     phase:   narration header shown in the live log
     note:    narration line for the log
     time:    simulated clock time for the table row
     event/ip/status/why: the table row itself
     stats:   increments for { logins, failed, ips, attacks }
     threat:  badge level for this step ('low'|'elevated'|'high')
     summary: final wrap-up step
     ------------------------------------------------------------- */
  const SCENARIO = [
    { at: 0,
      phase: 'Phase 1 — normal baseline',
      note: 'Starting the scenario: a quiet morning on the network.',
      threat: 'low' },

    { at: 2500, time: '09:14', event: 'Successful login', ip: '192.168.1.42',
      status: 'normal',
      why: 'Campus network, correct credentials, MFA passed — matches the usual pattern.',
      stats: { logins: 1 } },

    { at: 5500, time: '09:31', event: 'Password reset requested', ip: '192.168.1.42',
      status: 'normal',
      why: 'Self-service reset sent to the registered email and verified with MFA — expected flow.',
      stats: { logins: 1 } },

    { at: 8500, time: '16:05', event: 'API traffic burst on /sync', ip: '192.168.1.47',
      status: 'normal',
      why: 'Matches the scheduled hourly-sync job\u2019s size, path and timing — high volume alone is not malicious.',
      stats: { logins: 24 } },

    { at: 12000,
      phase: 'Phase 2 — brute-force attack',
      note: '\u26a0\ufe0f Suspicious pattern beginning: rapid failed logins from a single IP.',
      threat: 'elevated' },

    { at: 14000, time: '10:02', event: '8 failed logins in 90 seconds', ip: '198.51.100.23',
      status: 'suspicious',
      why: 'Why flagged: rapid repeated failures from one IP = brute-force pattern; real users mistype once or twice, not eight times.',
      stats: { failed: 8, logins: 8 } },

    { at: 18000, time: '10:04', event: 'Login success right after 8 failures', ip: '198.51.100.23',
      status: 'suspicious',
      why: 'Why flagged: success immediately after a failure storm suggests a guessed password worked — credential stuffing; account flagged for review.',
      stats: { logins: 1, ips: 1 } },

    { at: 22000, time: '03:12', event: 'Login attempt at an unusual hour', ip: '192.0.2.15',
      status: 'suspicious',
      why: 'Why flagged: time-of-day anomaly (3 AM vs. 9\u20135 routine) combined with an unseen IP — two independent signals, so it is escalated.',
      stats: { logins: 1, ips: 1 } },

    { at: 26000,
      phase: 'Phase 3 — reconnaissance & injection',
      note: '\ud83d\udd0e The source is now probing admin paths and testing injection payloads.',
      threat: 'elevated' },

    { at: 28000, time: '11:20', event: '401 responses on /admin endpoints', ip: '203.0.113.77',
      status: 'suspicious',
      why: 'Why flagged: automated path probing for exposed admin panels — reconnaissance before an access attempt.',
      stats: { attacks: 1, ips: 1 } },

    { at: 32000, time: '12:30', event: 'SQL-injection payload in a query parameter', ip: '203.0.113.77',
      status: 'suspicious',
      why: 'Why flagged: the value \' OR 1=1-- matches known injection signatures; blocked by input validation / parameterized queries.',
      stats: { attacks: 1 } },

    { at: 36000, time: '14:47', event: 'Admin login from a new country', ip: '198.51.100.99',
      status: 'suspicious',
      why: 'Why flagged: geographic anomaly — a first-time country for a privileged account is a classic takeover sign.',
      stats: { logins: 1, ips: 1 },
      threat: 'high' },

    { at: 40000,
      phase: 'Phase 4 — back to normal traffic',
      note: '\u2705 Attack contained (simulated) — traffic returns to baseline patterns.',
      threat: 'high' },

    { at: 42000, time: '16:40', event: 'Logout + new login from same IP', ip: '192.168.1.42',
      status: 'normal',
      why: 'Same device, same network, within the user\u2019s usual hours — session rotation, nothing anomalous.',
      stats: { logins: 2 } },

    { at: 45000, time: '17:12', event: 'Scheduled API sync', ip: '192.168.1.47',
      status: 'normal',
      why: 'Hourly sync job again — expected size, path and timing.',
      stats: { logins: 24 } },

    { at: 48000, summary: true }
  ];

  const STAT_IDS = {
    logins: 'stat-logins',
    failed: 'stat-failed',
    ips: 'stat-ips',
    attacks: 'stat-attacks'
  };

  let els = {};
  let timers = [];
  let running = false;
  let snapshot = null;
  let logHasContent = false;

  function parseCount(el) {
    const n = parseInt(String(el.textContent).replace(/[^0-9]/g, ''), 10);
    return Number.isFinite(n) ? n : 0;
  }

  function formatCount(n) {
    return n.toLocaleString('en-US');
  }

  function setStat(key, delta) {
    const el = els.stats[key];
    if (!el || !delta) return;
    const next = parseCount(el) + delta;
    el.textContent = formatCount(next);
    el.classList.remove('stat-bump');
    // force reflow so the animation can replay
    void el.offsetWidth;
    el.classList.add('stat-bump');
  }

  function setThreat(level) {
    const badge = els.threat;
    if (!badge) return;
    badge.classList.remove('low', 'high');
    if (level === 'low') badge.classList.add('low');
    if (level === 'high') badge.classList.add('high');
    badge.textContent = level.toUpperCase();
  }

  function log(line, kind) {
    if (!els.log) return;
    if (!logHasContent) {
      logHasContent = true;
      els.log.hidden = false;
    }
    const row = document.createElement('div');
    row.classList.add('demo-log-line');
    if (kind) row.classList.add(kind);
    row.textContent = line;
    els.log.appendChild(row);
    els.log.scrollTop = els.log.scrollHeight;
  }

  function setProgress(text) {
    if (els.progress) els.progress.textContent = text;
  }

  function addRow(step) {
    const tbody = els.tbody;
    if (!tbody) return;

    const tr = document.createElement('tr');
    tr.classList.add('demo-new');
    if (step.status === 'suspicious') tr.classList.add('demo-bad');

    const cells = [
      { text: step.time },
      { text: step.event },
      { code: step.ip },
      { pill: step.status },
      { text: step.why }
    ];

    cells.forEach((spec) => {
      const td = document.createElement('td');
      if (spec.code) {
        const code = document.createElement('code');
        code.textContent = spec.code;
        td.appendChild(code);
      } else if (spec.pill) {
        const pill = document.createElement('span');
        pill.classList.add('status-pill', spec.pill);
        pill.textContent = spec.pill === 'normal' ? 'Normal' : 'Suspicious';
        td.appendChild(pill);
      } else {
        td.textContent = spec.text;
      }
      tr.appendChild(td);
    });

    tbody.appendChild(tr);
  }

  function applyStats(stats) {
    if (!stats) return;
    Object.keys(STAT_IDS).forEach((key) => {
      if (stats[key]) setStat(key, stats[key]);
    });
  }

  function runStep(step) {
    if (step.summary) {
      const total = SCENARIO.filter((s) => s.event).length;
      const suspicious = SCENARIO.filter((s) => s.status === 'suspicious').length;
      const attacks = SCENARIO.reduce((sum, s) => sum + ((s.stats && s.stats.attacks) || 0), 0);
      const line = '\u2705 Demo complete \u2014 ' + total + ' events (' +
        (total - suspicious) + ' normal, ' + suspicious + ' suspicious), ' +
        attacks + ' attacks detected, threat level HIGH. All data simulated.';
      log(line, 'demo-summary');
      setProgress('Demo complete \u2014 press Run Again to replay, or Stop & Reset to restore the original sample.');
      running = false;
      els.startBtn.disabled = false;
      els.startBtn.textContent = '\u21ba Run Again';
      // stop button stays visible so the original static data can be restored
      return;
    }

    if (step.phase) {
      log('\u25b6 ' + step.phase, 'demo-phase');
      if (step.threat) setThreat(step.threat);
    }
    if (step.note) log('   ' + step.note);

    if (step.event) {
      applyStats(step.stats);
      if (step.threat) setThreat(step.threat);
      addRow(step);
      const mark = step.status === 'suspicious' ? '\ud83d\udea8' : '\u2705';
      log('   ' + step.time + ' ' + mark + ' ' + step.event + ' \u2014 ' + step.ip +
        ' (' + step.status + ')');
    }
  }

  function takeSnapshot() {
    if (snapshot) return;
    snapshot = {
      rows: els.tbody ? els.tbody.innerHTML : '',
      stats: {},
      threatText: els.threat ? els.threat.textContent : '',
      threatClass: els.threat ? els.threat.className : ''
    };
    Object.keys(STAT_IDS).forEach((key) => {
      const el = els.stats[key];
      if (el) snapshot.stats[key] = el.textContent;
    });
  }

  function restoreSnapshot() {
    if (!snapshot) return;
    if (els.tbody) els.tbody.innerHTML = snapshot.rows;
    Object.keys(snapshot.stats).forEach((key) => {
      if (els.stats[key]) els.stats[key].textContent = snapshot.stats[key];
    });
    if (els.threat) {
      els.threat.textContent = snapshot.threatText;
      els.threat.className = snapshot.threatClass;
    }
  }

  function clearTimers() {
    timers.forEach((id) => clearTimeout(id));
    timers = [];
  }

  function startDemo() {
    if (running) return;
    takeSnapshot();
    clearTimers();

    running = true;
    logHasContent = false;
    if (els.log) {
      els.log.innerHTML = '';
      els.log.hidden = true;
    }
    restoreSnapshot(); // begin from the pristine stats + badge
    // the event feed starts EMPTY so rows stream in like a live console
    if (els.tbody) els.tbody.innerHTML = '';
    els.startBtn.disabled = true;
    els.startBtn.textContent = '\u23f1 Running\u2026';
    els.stopBtn.hidden = false;
    setProgress('Live demo running \u2014 watch the counters, rows, and threat level.');

    SCENARIO.forEach((step) => {
      timers.push(setTimeout(() => runStep(step), step.at));
    });
  }

  function stopDemo() {
    clearTimers();
    running = false;
    restoreSnapshot();
    logHasContent = false;
    if (els.log) {
      els.log.innerHTML = '';
      els.log.hidden = true;
    }
    els.startBtn.disabled = false;
    els.startBtn.textContent = '\u21ba Run Again';
    els.stopBtn.hidden = true;
    setProgress('Stopped \u2014 the original sample data has been restored.');
  }

  function init() {
    els.startBtn = document.getElementById('demo-start');
    els.stopBtn = document.getElementById('demo-stop');
    els.progress = document.getElementById('demo-progress');
    els.log = document.getElementById('demo-log');
    els.tbody = document.getElementById('dash-events-tbody');
    els.threat = document.getElementById('stat-threat');
    els.stats = {
      logins: document.getElementById(STAT_IDS.logins),
      failed: document.getElementById(STAT_IDS.failed),
      ips: document.getElementById(STAT_IDS.ips),
      attacks: document.getElementById(STAT_IDS.attacks)
    };

    if (!els.startBtn || !els.stopBtn || !els.tbody) return;

    els.startBtn.addEventListener('click', startDemo);
    els.stopBtn.addEventListener('click', stopDemo);
  }

  document.addEventListener('DOMContentLoaded', init);
})();
