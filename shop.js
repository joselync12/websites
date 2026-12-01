/* ============================================
   Campus Tech Shop — catalogue, cart & compare
   A demo storefront for the IT / networking kit
   used in the coursework labs.

   · Grid + category filter rendered from PRODUCTS
   · "Compare" checkboxes -> Amazon-style table
   · Cart persists in localStorage (shopCart)
   · A floating 🛍 button next to the chatbox shows
     the item count on every page
   ============================================ */

(function () {
  'use strict';

  const CART_KEY = 'shopCart';
  const COMPARE_KEY = 'shopCompare';
  const MAX_COMPARE = 4;
  const TAX_RATE = 0.06625;        // NJ sales tax
  const FREE_SHIP_OVER = 50;
  const FLAT_SHIPPING = 4.99;

  const PRODUCTS = [
    {
      id: 'cat6-cable-3m',
      name: 'Cat6 UTP Patch Cable (3 m)',
      price: 11.99,
      category: 'Cabling',
      glyph: '\u{1F50C}',
      rating: 4.7,
      reviews: 1284,
      blurb: 'Gold-plated RJ45 ends, snagless boot, pure copper conductors.',
      specs: {
        'Key feature': 'Gold-plated RJ45, snagless boot',
        'Speed / standard': '1000 Mbps · 250 MHz · Cat6',
        'Connector': 'RJ45 (8P8C), both ends',
        'Warranty': '12 months',
        'Weight': '120 g'
      }
    },
    {
      id: 'gigabit-switch-8',
      name: 'Gigabit 8-Port Desktop Switch',
      price: 29.99,
      category: 'Networking',
      glyph: '\u{1F310}',
      rating: 4.6,
      reviews: 3051,
      blurb: 'Plug-and-play, fanless metal body, green Ethernet power saving.',
      specs: {
        'Key feature': 'Plug-and-play, fanless metal body',
        'Speed / standard': '1000 Mbps · 16 Gbps fabric',
        'Connector': '8 × RJ45',
        'Warranty': '24 months',
        'Weight': '260 g'
      }
    },
    {
      id: 'wifi6-usb-adapter',
      name: 'Wi-Fi 6 USB Adapter (AX1800)',
      price: 24.99,
      category: 'Wireless',
      glyph: '\u{1F4F6}',
      rating: 4.4,
      reviews: 876,
      blurb: 'Dual-band with WPA3 and a foldable high-gain antenna.',
      specs: {
        'Key feature': 'Dual-band, WPA3, foldable antenna',
        'Speed / standard': '1200 Mbps (5 GHz) · 574 Mbps (2.4 GHz)',
        'Connector': 'USB 3.0',
        'Warranty': '18 months',
        'Weight': '38 g'
      }
    },
    {
      id: 'rj45-cable-tester',
      name: 'RJ45 / RJ11 Cable Tester',
      price: 32.50,
      category: 'Test tools',
      glyph: '\u{1F527}',
      rating: 4.5,
      reviews: 642,
      blurb: 'Detects open circuits, miswires and shorts with a remote pod.',
      specs: {
        'Key feature': 'Open / miswire / short detection',
        'Speed / standard': 'Wired continuity test',
        'Connector': 'RJ45 + RJ11',
        'Warranty': '12 months',
        'Weight': '190 g (with 9 V cell)'
      }
    },
    {
      id: 'rj45-crimper-kit',
      name: 'RJ45 Crimping Tool Kit',
      price: 27.99,
      category: 'Hand tools',
      glyph: '\u{1F6E0}\u{FE0F}',
      rating: 4.6,
      reviews: 1930,
      blurb: '3-in-1 crimper with cutter and stripper, plus 50 connectors.',
      specs: {
        'Key feature': 'Crimp · cut · strip in one tool',
        'Speed / standard': '—',
        'Connector': '8P8C, 6P6C, 4P4C',
        'Warranty': '12 months',
        'Weight': '540 g (with 50 RJ45)'
      }
    },
    {
      id: 'usb-c-hub-ethernet',
      name: 'USB-C Multiport Hub w/ Gigabit Ethernet',
      price: 39.99,
      category: 'Adapters',
      glyph: '\u{1F4BB}',
      rating: 4.3,
      reviews: 2417,
      blurb: '6-in-1 hub with 100 W power delivery passthrough.',
      specs: {
        'Key feature': '6-in-1, 100 W PD passthrough',
        'Speed / standard': '1000 Mbps Ethernet',
        'Connector': 'USB-C → RJ45, HDMI, 2 × USB-A',
        'Warranty': '18 months',
        'Weight': '78 g'
      }
    },
    {
      id: 'patch-panel-24',
      name: '24-Port Cat6 Patch Panel',
      price: 44.99,
      category: 'Structured cabling',
      glyph: '\u{1F5A5}\u{FE0F}',
      rating: 4.5,
      reviews: 318,
      blurb: '1U rack-mount panel with toolless keystone slots and ports labels.',
      specs: {
        'Key feature': '1U rack-mount, toolless keystone',
        'Speed / standard': '1000 Mbps · 250 MHz · Cat6',
        'Connector': '24 × RJ45',
        'Warranty': '24 months',
        'Weight': '1.1 kg'
      }
    },
    {
      id: 'keystone-jacks-10',
      name: 'Keystone RJ45 Jacks (10-pack)',
      price: 14.49,
      category: 'Structured cabling',
      glyph: '\u{1F9E9}',
      rating: 4.6,
      reviews: 509,
      blurb: 'Cat6 rated punch-down jacks that fit standard wall plates.',
      specs: {
        'Key feature': 'Punch-down, 110-type termination',
        'Speed / standard': '1000 Mbps · 250 MHz · Cat6',
        'Connector': 'RJ45 keystone',
        'Warranty': '12 months',
        'Weight': '140 g'
      }
    },
    {
      id: 'tool-pouch-12',
      name: 'Network Tool Pouch (12-pocket)',
      price: 18.99,
      category: 'Hand tools',
      glyph: '\u{1F392}',
      rating: 4.2,
      reviews: 254,
      blurb: 'Water-resistant pouch with a belt loop and pen slots.',
      specs: {
        'Key feature': 'Water-resistant, belt loop',
        'Speed / standard': '—',
        'Connector': '—',
        'Warranty': '12 months',
        'Weight': '310 g'
      }
    },
    {
      id: 'powerline-av1000',
      name: 'Powerline AV1000 Adapter (2-pack)',
      price: 54.99,
      category: 'Networking',
      glyph: '\u{26A1}',
      rating: 4.1,
      reviews: 1106,
      blurb: 'HomePlug AV2 with a passthrough socket — network over your wiring.',
      specs: {
        'Key feature': 'HomePlug AV2, passthrough socket',
        'Speed / standard': '1000 Mbps over electrical wiring',
        'Connector': 'RJ45 + power inlet',
        'Warranty': '24 months',
        'Weight': '145 g each'
      }
    }
  ];

  const COMPARE_ROWS = [
    ['price', 'Price'],
    ['category', 'Category'],
    ['rating', 'Customer rating'],
    ['blurb', 'What it is'],
    ['spec:Key feature', 'Key feature'],
    ['spec:Speed / standard', 'Speed / standard'],
    ['spec:Connector', 'Connector'],
    ['spec:Warranty', 'Warranty'],
    ['spec:Weight', 'Weight']
  ];

  const byId = {};
  PRODUCTS.forEach((p) => { byId[p.id] = p; });

  /* ---------- state ---------- */

  function readJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      const val = JSON.parse(raw);
      return (val === null || typeof val === 'object') ? val : fallback;
    } catch (e) { return fallback; }
  }

  function writeJSON(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { /* private mode */ }
  }

  let cart = readJSON(CART_KEY, {});
  if (!cart || Array.isArray(cart) || typeof cart !== 'object') cart = {};
  Object.keys(cart).forEach((id) => {
    if (!byId[id] || typeof cart[id] !== 'number' || cart[id] < 1) delete cart[id];
  });

  let compare = readJSON(COMPARE_KEY, []);
  if (!Array.isArray(compare)) compare = [];
  compare = compare.filter((id) => byId[id]).slice(0, MAX_COMPARE);

  let activeFilter = 'All';

  /* ---------- helpers ---------- */

  function money(n) {
    return '$' + n.toFixed(2);
  }

  function saveCart() {
    writeJSON(CART_KEY, cart);
    renderBadge();
  }

  function saveCompare() {
    writeJSON(COMPARE_KEY, compare);
  }

  function cartCount() {
    return Object.keys(cart).reduce((sum, id) => sum + cart[id], 0);
  }

  function cartSubtotal() {
    return Object.keys(cart).reduce((sum, id) => sum + byId[id].price * cart[id], 0);
  }

  function stars(rating) {
    const full = Math.floor(rating);
    const half = rating - full >= 0.5;
    let out = '';
    for (let i = 0; i < full; i++) out += '\u2605';
    if (half) out += '\u2605';
    return out + '\u2606'.repeat(Math.max(0, 5 - full - (half ? 1 : 0)));
  }

  function el(sel, root) { return (root || document).querySelector(sel); }

  /* ---------- floating bag button ---------- */

  let bagBtn = null;
  let bagCount = null;

  function buildBag() {
    if (document.querySelector('.shop-bag') || !document.body) return;
    bagBtn = document.createElement('button');
    bagBtn.className = 'shop-bag';
    bagBtn.type = 'button';
    bagBtn.setAttribute('aria-label', 'Open shopping cart');
    bagBtn.title = 'Shopping cart';
    bagBtn.innerHTML =
      '<span class="shop-bag-icon" aria-hidden="true">\u{1F6CD}\u{FE0F}</span>' +
      '<span class="shop-bag-count" hidden>0</span>';
    bagBtn.addEventListener('click', onBagClick);
    document.body.appendChild(bagBtn);
    bagCount = el('.shop-bag-count', bagBtn);
    renderBadge();
  }

  function onBagClick() {
    if (isShopPage()) {
      const drawer = el('#cart-drawer');
      if (!drawer) return;
      if (drawer.classList.contains('open')) closeCart();
      else openCart();
    } else {
      window.location.href = 'shop.html#cart';
    }
  }

  function renderBadge() {
    if (!bagCount) return;
    const n = cartCount();
    bagCount.textContent = n > 99 ? '99+' : String(n);
    bagCount.hidden = n === 0;
    if (bagBtn) {
      bagBtn.classList.toggle('has-items', n > 0);
      bagBtn.title = n === 0 ? 'Shopping cart (empty)' : 'Shopping cart — ' + n + ' item' + (n === 1 ? '' : 's');
    }
  }

  function isShopPage() {
    return !!el('#shop-grid');
  }

  /* ---------- product grid ---------- */

  function categories() {
    const seen = {};
    const out = ['All'];
    PRODUCTS.forEach((p) => {
      if (!seen[p.category]) { seen[p.category] = true; out.push(p.category); }
    });
    return out;
  }

  function renderFilters() {
    const wrap = el('#shop-filters');
    if (!wrap) return;
    wrap.innerHTML = '';
    categories().forEach((cat) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'shop-chip' + (cat === activeFilter ? ' active' : '');
      b.textContent = cat;
      b.addEventListener('click', () => {
        activeFilter = cat;
        renderFilters();
        renderGrid();
      });
      wrap.appendChild(b);
    });
  }

  function renderGrid() {
    const grid = el('#shop-grid');
    if (!grid) return;
    const list = PRODUCTS.filter((p) => activeFilter === 'All' || p.category === activeFilter);
    grid.innerHTML = list.map(cardHTML).join('');

    grid.querySelectorAll('.shop-add').forEach((btn) => {
      btn.addEventListener('click', () => addToCart(btn.dataset.id));
    });
    grid.querySelectorAll('.shop-compare-box').forEach((box) => {
      box.addEventListener('change', () => toggleCompare(box.dataset.id, box.checked, box));
    });
  }

  function cardHTML(p) {
    const inCompare = compare.indexOf(p.id) >= 0;
    return '' +
      '<article class="shop-card">' +
      '  <div class="shop-card-art" aria-hidden="true">' + p.glyph + '</div>' +
      '  <div class="shop-card-body">' +
      '    <span class="shop-card-cat">' + p.category + '</span>' +
      '    <h3>' + p.name + '</h3>' +
      '    <div class="shop-card-rating"><span class="shop-stars">' + stars(p.rating) + '</span>' +
      '      <span class="shop-rating-num">' + p.rating.toFixed(1) + '</span>' +
      '      <span class="shop-reviews">(' + p.reviews.toLocaleString('en-US') + ')</span></div>' +
      '    <p class="shop-card-blurb">' + p.blurb + '</p>' +
      '    <div class="shop-card-price">' + money(p.price) + '</div>' +
      '    <div class="shop-card-actions">' +
      '      <button class="shop-add" type="button" data-id="' + p.id + '">Add to cart</button>' +
      '      <label class="shop-compare-label">' +
      '        <input type="checkbox" class="shop-compare-box" data-id="' + p.id + '"' +
             (inCompare ? ' checked' : '') + '> Compare</label>' +
      '    </div>' +
      '  </div>' +
      '</article>';
  }

  /* ---------- cart ---------- */

  function addToCart(id) {
    if (!byId[id]) return;
    cart[id] = (cart[id] || 0) + 1;
    saveCart();
    renderCart();
    flashAdded(id);
  }

  function setQty(id, qty) {
    if (!byId[id]) return;
    if (qty <= 0) delete cart[id];
    else cart[id] = Math.min(99, qty);
    saveCart();
    renderCart();
  }

  function flashAdded(id) {
    const grid = el('#shop-grid');
    if (!grid) return;
    const btn = grid.querySelector('.shop-add[data-id="' + id + '"]');
    if (!btn) return;
    const original = btn.textContent;
    btn.textContent = '✓ Added';
    btn.classList.add('added');
    setTimeout(() => {
      btn.textContent = original;
      btn.classList.remove('added');
    }, 1100);
  }

  function renderCart() {
    const body = el('#cart-items');
    const summary = el('#cart-summary');
    if (!body || !summary) return;

    const ids = Object.keys(cart);

    if (ids.length === 0) {
      body.innerHTML = '<p class="cart-empty">Your cart is empty. Add something from the shop.</p>';
      summary.hidden = true;
      return;
    }

    body.innerHTML = ids.map((id) => {
      const p = byId[id];
      const qty = cart[id];
      return '' +
        '<div class="cart-line" data-id="' + id + '">' +
        '  <div class="cart-line-art" aria-hidden="true">' + p.glyph + '</div>' +
        '  <div class="cart-line-info">' +
        '    <span class="cart-line-name">' + p.name + '</span>' +
        '    <span class="cart-line-unit">' + money(p.price) + ' each</span>' +
        '  </div>' +
        '  <div class="cart-line-qty">' +
        '    <button type="button" class="qty-btn" data-act="dec" aria-label="Decrease quantity">\u2212</button>' +
        '    <span class="qty-val">' + qty + '</span>' +
        '    <button type="button" class="qty-btn" data-act="inc" aria-label="Increase quantity">+</button>' +
        '  </div>' +
        '  <span class="cart-line-total">' + money(p.price * qty) + '</span>' +
        '  <button type="button" class="cart-line-remove" aria-label="Remove ' + p.name + '">\u2715</button>' +
        '</div>';
    }).join('');

    body.querySelectorAll('.cart-line').forEach((line) => {
      const id = line.dataset.id;
      line.querySelector('[data-act="dec"]').addEventListener('click', () => setQty(id, cart[id] - 1));
      line.querySelector('[data-act="inc"]').addEventListener('click', () => setQty(id, cart[id] + 1));
      line.querySelector('.cart-line-remove').addEventListener('click', () => setQty(id, 0));
    });

    const sub = cartSubtotal();
    const shipping = sub >= FREE_SHIP_OVER ? 0 : FLAT_SHIPPING;
    const tax = sub * TAX_RATE;
    const total = sub + shipping + tax;
    const remaining = FREE_SHIP_OVER - sub;

    summary.hidden = false;
    summary.innerHTML = '' +
      '<div class="cart-row"><span>Subtotal (' + cartCount() + ' item' + (cartCount() === 1 ? '' : 's') + ')</span>' +
      '  <span>' + money(sub) + '</span></div>' +
      '<div class="cart-row"><span>Shipping</span><span>' +
        (shipping === 0 ? 'Free' : money(shipping)) + '</span></div>' +
      (shipping === 0
        ? '<p class="cart-note">✓ You qualify for free shipping.</p>'
        : '<p class="cart-note">Add ' + money(remaining) + ' more for free shipping.</p>') +
      '<div class="cart-row"><span>Estimated tax (6.625%)</span><span>' + money(tax) + '</span></div>' +
      '<div class="cart-row cart-total"><span>Total</span><span>' + money(total) + '</span></div>' +
      '<button type="button" class="cart-checkout">Checkout</button>' +
      '<button type="button" class="cart-clear">Empty cart</button>';

    summary.querySelector('.cart-checkout').addEventListener('click', showCheckoutNote);
    summary.querySelector('.cart-clear').addEventListener('click', () => {
      cart = {};
      saveCart();
      renderCart();
    });
  }

  function showCheckoutNote() {
    const note = el('#cart-checkout-note');
    if (!note) return;
    note.hidden = false;
    note.textContent = 'This is a demo storefront — no payment details are collected and nothing is charged.';
  }

  function openCart() {
    const drawer = el('#cart-drawer');
    if (!drawer) return;
    renderCart();
    drawer.classList.add('open');
    drawer.setAttribute('aria-hidden', 'false');
    const overlay = el('#shop-overlay');
    if (overlay) overlay.classList.add('show');
  }

  function closeCart() {
    const drawer = el('#cart-drawer');
    if (!drawer) return;
    drawer.classList.remove('open');
    drawer.setAttribute('aria-hidden', 'true');
    const overlay = el('#shop-overlay');
    if (overlay) overlay.classList.remove('show');
  }

  /* ---------- compare ---------- */

  function toggleCompare(id, on, box) {
    const idx = compare.indexOf(id);
    if (on) {
      if (idx >= 0) return;
      if (compare.length >= MAX_COMPARE) {
        if (box) box.checked = false;
        showCompareNote('You can compare up to ' + MAX_COMPARE + ' items at a time.');
        return;
      }
      compare.push(id);
    } else if (idx >= 0) {
      compare.splice(idx, 1);
    }
    saveCompare();
    renderCompareBar();
  }

  /* Small transient message rendered inside the compare bar */
  function showCompareNote(text) {
    const bar = el('#compare-bar');
    if (!bar) return;
    let toast = el('.compare-bar-toast', bar);
    if (!toast) {
      toast = document.createElement('div');
      toast.className = 'compare-bar-toast';
      bar.appendChild(toast);
    }
    toast.textContent = text;
    toast.classList.add('show');
    clearTimeout(showCompareNote._t);
    showCompareNote._t = setTimeout(() => { toast.classList.remove('show'); }, 3200);
  }

  function renderCompareBar() {
    const bar = el('#compare-bar');
    if (!bar) return;

    if (compare.length === 0) {
      bar.classList.remove('show');
      bar.innerHTML = '';
      return;
    }

    bar.classList.add('show');
    bar.innerHTML = '' +
      '<div class="compare-bar-inner">' +
      '  <div class="compare-bar-items">' +
         compare.map((id) => {
           const p = byId[id];
           return '<span class="compare-pill" data-id="' + id + '">' +
             '<span aria-hidden="true">' + p.glyph + '</span> ' + p.name +
             ' <button type="button" class="compare-pill-x" aria-label="Remove ' + p.name + '">\u2715</button></span>';
         }).join('') +
      '  </div>' +
      '  <div class="compare-bar-actions">' +
      '    <span class="compare-count">' + compare.length + ' / ' + MAX_COMPARE + ' selected</span>' +
      '    <button type="button" class="compare-go" title="Compare selected items">Compare</button>' +
      '    <button type="button" class="compare-clear">Clear</button>' +
      '  </div>' +
      '</div>';

    bar.querySelectorAll('.compare-pill-x').forEach((x) => {
      x.addEventListener('click', () => {
        const id = x.closest('.compare-pill').dataset.id;
        const i = compare.indexOf(id);
        if (i >= 0) compare.splice(i, 1);
        saveCompare();
        renderCompareBar();
        syncCompareBoxes();
      });
    });
    el('.compare-go', bar).addEventListener('click', openCompare);
    el('.compare-clear', bar).addEventListener('click', () => {
      compare = [];
      saveCompare();
      renderCompareBar();
      syncCompareBoxes();
      closeCompare();
    });
  }

  function syncCompareBoxes() {
    document.querySelectorAll('.shop-compare-box').forEach((box) => {
      box.checked = compare.indexOf(box.dataset.id) >= 0;
    });
  }

  function cellValue(p, key) {
    if (key === 'price') return money(p.price);
    if (key === 'category') return p.category;
    if (key === 'rating') return p.rating.toFixed(1) + ' \u2605 (' + p.reviews.toLocaleString('en-US') + ')';
    if (key === 'blurb') return p.blurb;
    const specKey = key.slice(5);
    return p.specs[specKey] || '\u2014';
  }

  function openCompare() {
    const modal = el('#compare-modal');
    if (!modal || compare.length < 2) {
      showCompareNote('Select at least two items to compare.');
      return;
    }
    const items = compare.map((id) => byId[id]);

    let html = '<table class="compare-table"><thead><tr><th class="compare-attr"></th>' +
      items.map((p) =>
        '<th class="compare-head"><span class="compare-head-art" aria-hidden="true">' + p.glyph + '</span>' +
        '<span class="compare-head-name">' + p.name + '</span>' +
        '<button type="button" class="compare-remove" data-id="' + p.id + '" ' +
        'aria-label="Remove ' + p.name + ' from comparison">\u2715</button></th>'
      ).join('') + '</tr></thead><tbody>';

    COMPARE_ROWS.forEach((row) => {
      html += '<tr><th scope="row">' + row[1] + '</th>' +
        items.map((p) => '<td>' + cellValue(p, row[0]) + '</td>').join('') + '</tr>';
    });

    html += '<tr class="compare-buy"><th scope="row">Add to cart</th>' +
      items.map((p) =>
        '<td><button type="button" class="shop-add compare-add" data-id="' + p.id + '">Add to cart</button></td>'
      ).join('') + '</tr></tbody></table>';

    const tableWrap = el('#compare-table-wrap');
    tableWrap.innerHTML = html;

    tableWrap.querySelectorAll('.compare-remove').forEach((b) => {
      b.addEventListener('click', () => {
        const i = compare.indexOf(b.dataset.id);
        if (i >= 0) compare.splice(i, 1);
        saveCompare();
        syncCompareBoxes();
        renderCompareBar();
        if (compare.length < 2) closeCompare();
        else openCompare();
      });
    });
    tableWrap.querySelectorAll('.compare-add').forEach((b) => {
      b.addEventListener('click', () => {
        addToCart(b.dataset.id);
        b.textContent = '✓ Added';
      });
    });

    modal.classList.add('show');
    modal.setAttribute('aria-hidden', 'false');
    const overlay = el('#shop-overlay');
    if (overlay) overlay.classList.add('show');
  }

  function closeCompare() {
    const modal = el('#compare-modal');
    if (!modal) return;
    modal.classList.remove('show');
    modal.setAttribute('aria-hidden', 'true');
    if (!el('#cart-drawer.open')) {
      const overlay = el('#shop-overlay');
      if (overlay) overlay.classList.remove('show');
    }
  }

  /* ---------- init ---------- */

  function initShopPage() {
    if (!isShopPage()) return;

    renderFilters();
    renderGrid();
    renderCart();
    renderCompareBar();

    const closeCartBtn = el('#cart-close');
    if (closeCartBtn) closeCartBtn.addEventListener('click', closeCart);

    const overlay = el('#shop-overlay');
    if (overlay) {
      overlay.addEventListener('click', () => {
        closeCart();
        closeCompare();
      });
    }

    const compareClose = el('#compare-close');
    if (compareClose) compareClose.addEventListener('click', closeCompare);

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { closeCart(); closeCompare(); }
    });

    if (window.location.hash === '#cart') openCart();
    window.addEventListener('hashchange', () => {
      if (window.location.hash === '#cart') openCart();
    });
  }

  function init() {
    buildBag();
    initShopPage();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
