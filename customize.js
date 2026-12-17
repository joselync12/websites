/* ============================================================
   Floating controls cleanup — shared script (every page)
   - Adds the bottom-left "Customize" button and its panel with
     three labeled rows: Music, Character, Theme.
   - Moves the existing music player and theme options into those
     rows (DOM reparenting keeps every existing listener working).
   - Chat and Customize are mutually exclusive; Escape or a click
     outside closes the Customize panel.
   - Keeps at most 3 background sprites visible.
   Music never autoplays (music.js only starts on explicit action).
   ============================================================ */
(function () {
  'use strict';

  var panel = null;
  var toggle = null;
  var chatPanel = null;
  var dpPanel = null;
  var musicPanel = null;

  function $(sel, root) { return (root || document).querySelector(sel); }

  function isOpen() { return !!panel && panel.classList.contains('open'); }

  function openPanel(focusFirst) {
    if (!panel) return;
    if (chatPanel) chatPanel.classList.remove('open'); /* only one panel at a time */
    panel.classList.add('open');
    toggle.setAttribute('aria-expanded', 'true');
    if (focusFirst) {
      var first = panel.querySelector('.customize-row-head');
      if (first) first.focus();
    }
  }

  function closePanel() {
    if (!panel) return;
    panel.classList.remove('open');
    toggle.setAttribute('aria-expanded', 'false');
  }

  function setRow(row, open) {
    var head = $('.customize-row-head', row);
    var body = $('.customize-row-body', row);
    head.setAttribute('aria-expanded', open ? 'true' : 'false');
    body.hidden = !open;
  }

  function toggleRow(row) {
    var body = $('.customize-row-body', row);
    setRow(row, !!body.hidden);
  }

  function build() {
    if (!document.body || document.querySelector('.customize-toggle')) return;

    chatPanel = $('.chatbox-panel');
    dpPanel = $('.dp-panel');
    musicPanel = $('.music-panel');

    toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'customize-toggle';
    toggle.setAttribute('aria-label', 'Customize');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-controls', 'customize-panel');
    toggle.title = 'Customize';
    toggle.textContent = '\u2728'; /* ✨ */

    panel = document.createElement('div');
    panel.className = 'customize-panel';
    panel.id = 'customize-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'Customize');
    panel.innerHTML = [
      '<div class="customize-row" data-row="music">',
      '  <button type="button" class="customize-row-head" aria-expanded="false" aria-controls="customize-music-body">',
      '    <span class="customize-row-icon" aria-hidden="true">\ud83c\udfb5</span>',
      '    <span class="customize-row-label">Music</span>',
      '    <span class="customize-row-chevron" aria-hidden="true">\u25be</span>',
      '  </button>',
      '  <div class="customize-row-body" id="customize-music-body" hidden></div>',
      '</div>',
      '<div class="customize-row" data-row="character">',
      '  <button type="button" class="customize-row-head" aria-haspopup="dialog">',
      '    <span class="customize-row-icon" aria-hidden="true">\ud83d\udc64</span>',
      '    <span class="customize-row-label">Character</span>',
      '    <span class="customize-row-chevron" aria-hidden="true">\u25b8</span>',
      '  </button>',
      '</div>',
      '<div class="customize-row" data-row="theme">',
      '  <button type="button" class="customize-row-head" aria-expanded="false" aria-controls="customize-theme-body">',
      '    <span class="customize-row-icon" aria-hidden="true">\ud83c\udfa8</span>',
      '    <span class="customize-row-label">Theme</span>',
      '    <span class="customize-row-chevron" aria-hidden="true">\u25be</span>',
      '  </button>',
      '  <div class="customize-row-body" id="customize-theme-body" hidden></div>',
      '</div>'
    ].join('');

    document.body.appendChild(toggle);
    document.body.appendChild(panel);

    var rowMusic = $('.customize-row[data-row="music"]', panel);
    var rowCharacter = $('.customize-row[data-row="character"]', panel);
    var rowTheme = $('.customize-row[data-row="theme"]', panel);

    /* Move the existing controls into their rows — reparenting the nodes
       keeps every listener music.js / script.js already attached. */
    if (musicPanel) {
      $('.customize-row-body', rowMusic).appendChild(musicPanel);

      /* The player's own × collapses the Music row. */
      var musicClose = $('.music-close', musicPanel);
      if (musicClose) {
        musicClose.addEventListener('click', function () { setRow(rowMusic, false); });
      }

      /* music.js calls openPanel() when the browser needs one more tap
         (e.g. "Tap ▶ once more") — reveal the controls when that happens. */
      if (window.MutationObserver) {
        new MutationObserver(function () {
          if (!musicPanel.classList.contains('open')) return;
          openPanel(false);
          setRow(rowMusic, true);
        }).observe(musicPanel, { attributes: true, attributeFilter: ['class'] });
      }
    }

    var themePanel = $('.theme-panel');
    if (themePanel) $('.customize-row-body', rowTheme).appendChild(themePanel);

    /* Row behaviour: Music and Theme expand in place; Character opens
       Dawn's panel (and closes Customize so they never overlap). */
    $('.customize-row-head', rowMusic).addEventListener('click', function () { toggleRow(rowMusic); });
    $('.customize-row-head', rowTheme).addEventListener('click', function () { toggleRow(rowTheme); });
    $('.customize-row-head', rowCharacter).addEventListener('click', function () {
      /* Prefer digital-person.js's own handler (keeps Dawn's greeting +
         focus behaviour); fall back to a plain toggle. */
      if (typeof window.dpTogglePanel === 'function') window.dpTogglePanel();
      else if (dpPanel) dpPanel.classList.toggle('open');
      closePanel();
    });

    /* Button toggles the panel; chat and Customize are exclusive. */
    toggle.addEventListener('click', function () {
      if (isOpen()) closePanel();
      else openPanel(true);
    });

    document.addEventListener('click', function (e) {
      var t = e.target;
      if (t && t.closest && t.closest('.chatbox-toggle')) { closePanel(); return; }
      if (!isOpen()) return;
      if (panel.contains(t) || toggle.contains(t)) return;
      closePanel();
    });

    /* Escape closes the panel. */
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && isOpen()) closePanel();
    });
  }

  /* Show at most 3 background sprites (first three in the page). */
  function capSprites() {
    var sprites = document.querySelectorAll('.pokemon-container');
    for (var i = 3; i < sprites.length; i++) sprites[i].classList.add('sprite-hidden');
  }

  document.addEventListener('DOMContentLoaded', function () {
    build();
    capSprites();
  });
})();
