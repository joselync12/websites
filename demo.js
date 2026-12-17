/* =====================================================================
   demo.js
   ---------------------------------------------------------------------
   Browser UI for the Live Demo page (demo.html). The logic lives in
   demo-core.js (shared with the Node tests).

   Security rules for this file:
     * URL text and AI text are untrusted. They are written ONLY with
       createElement + textContent. Nothing here parses HTML.
     * The verdict comes from the real Random Forest and is rendered
       before any network call. The AI explanation can never change it.
   ===================================================================== */

(function () {
  "use strict";

  const Core = window.DemoCore;
  const MODEL_URL = "assets/demo/random_forest.json";
  const WORKER_URL = "https://mission-comms-chatbot.joselyn-tech3498.workers.dev";
  const EXPLAIN_TIMEOUT_MS = 20000;
  const RETRY_DELAY_MS = 1500;

  let modelPayload = null;
  let modelLoading = null;
  let current = null;      // { outcome, extracted } of the verdict now on screen
  let runId = 0;           // bumps on every analysis so stale AI replies are dropped
  const $ = (id) => document.getElementById(id);

  /* ---------- tiny DOM helpers (text only) ---------- */
  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }
  const pct = (n) => (n * 100).toFixed(1);

  /* ---------- model loading ---------- */
  function setModelStatus(kind, text) {
    const s = $("demo-model-status");
    s.className = "demo-status demo-status-" + kind;
    s.textContent = text;
  }

  function loadModel() {
    if (modelPayload) return Promise.resolve(modelPayload);
    if (modelLoading) return modelLoading;
    setModelStatus("loading", "Loading the trained model…");
    modelLoading = fetch(MODEL_URL)
      .then((res) => {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .then((payload) => {
        if (!payload || !payload.trees || !payload.features) throw new Error("unexpected file structure");
        if (payload.features.join("|") !== Core.FEATURE_ORDER.join("|")) {
          throw new Error("feature order does not match the page");
        }
        modelPayload = payload;
        setModelStatus("ready", "Model loaded: Random Forest (" + payload.trees.length + " trees)");
        return payload;
      })
      .catch((err) => {
        modelLoading = null;
        setModelStatus("error", "Model could not be loaded");
        throw err;
      });
    return modelLoading;
  }

  /* ---------- rendering the verdict ---------- */
  function renderResult(outcome, extracted) {
    const box = $("demo-result");
    clear(box);
    box.hidden = false;

    const card = el("div", "demo-verdict " + (outcome.isPhishing ? "is-phishing" : "is-legit"));

    const head = el("div", "demo-verdict-head");
    head.appendChild(el("span", "demo-verdict-icon", outcome.isPhishing ? "⚠️" : "✅"));
    const titles = el("div", "demo-verdict-titles");
    titles.appendChild(el("p", "demo-verdict-kicker", "Random Forest prediction"));
    titles.appendChild(el("h3", "demo-verdict-label", outcome.label));
    head.appendChild(titles);
    const score = el("div", "demo-verdict-score");
    score.appendChild(el("span", "demo-score-value", pct(outcome.phishingProb) + "%"));
    score.appendChild(el("span", "demo-score-caption", "phishing probability"));
    head.appendChild(score);
    card.appendChild(head);

    const bar = el("div", "demo-bar");
    bar.setAttribute("role", "img");
    bar.setAttribute("aria-label", "Phishing probability " + pct(outcome.phishingProb) + " percent; the line marks 50 percent");
    const fill = el("span", "demo-bar-fill");
    fill.style.width = pct(outcome.phishingProb) + "%";
    bar.appendChild(fill);
    bar.appendChild(el("span", "demo-bar-mid"));
    card.appendChild(bar);

    const votes = el("p", "demo-votes");
    const strong = (t) => { const s = el("strong", "", t); return s; };
    votes.appendChild(strong(outcome.votes.phishing + " of " + outcome.nTrees));
    votes.appendChild(document.createTextNode(" decision trees voted phishing, "));
    votes.appendChild(strong(String(outcome.votes.legitimate)));
    votes.appendChild(document.createTextNode(" voted legitimate. Analyzed " + extracted.url.length + " characters as 19 numeric features."));
    card.appendChild(votes);

    const why = el("div", "demo-why");
    why.appendChild(el("h4", "", "What pushed the verdict"));
    const top = outcome.contributions.slice(0, 5);
    if (top.length) {
      const list = el("ul", "demo-contribs");
      top.forEach((c) => {
        const li = el("li");
        li.appendChild(el("span", "demo-contrib-name",
          Core.FEATURE_LABELS[c.feature] + " = " + extracted.values[c.feature]));
        li.appendChild(el("span", "demo-contrib-delta " + (c.delta > 0 ? "up" : "down"),
          (c.delta > 0 ? "+" : "") + (c.delta * 100).toFixed(1) + " pts"));
        li.appendChild(el("span", "demo-contrib-dir", c.delta > 0 ? "toward phishing" : "toward legitimate"));
        list.appendChild(li);
      });
      why.appendChild(list);
    } else {
      why.appendChild(el("p", "muted", "No single feature moved the score much; the trees relied on many small splits."));
    }
    why.appendChild(el("p", "muted demo-small",
      "The model starts from roughly 72% phishing (the share of phishing in its training data). " +
      "Each value is how far that feature moved the score, and the values add up to the final probability."));
    card.appendChild(why);

    box.appendChild(card);
  }

  function renderFeatures(extracted) {
    const body = $("demo-features");
    clear(body);
    let nonZero = 0;
    Core.FEATURE_ORDER.forEach((f) => {
      const v = extracted.values[f];
      if (v === 0) return;
      nonZero++;
      const tr = el("tr");
      tr.appendChild(el("td", "", Core.FEATURE_LABELS[f]));
      const code = el("td"); code.appendChild(el("code", "", f)); tr.appendChild(code);
      tr.appendChild(el("td", "num", String(v)));
      body.appendChild(tr);
    });
    $("demo-features-note").textContent =
      nonZero + " of 19 features are non-zero for this URL. The other " + (19 - nonZero) + " are 0 and are not listed.";
    $("demo-features-card").hidden = false;
  }

  /* ---------- explanation panel ---------- */
  function setExplainEnabled(enabled, hint) {
    $("demo-explain-btn").disabled = !enabled;
    $("demo-explain-hint").textContent = hint;
  }

  function showExplainMessage(text) {
    const box = $("demo-explain-result");
    box.hidden = false;
    clear(box);
    box.appendChild(el("p", "demo-explain-msg", text));
  }

  function showExplanation(label, bodyText, saved) {
    const box = $("demo-explain-result");
    box.hidden = false;
    clear(box);
    box.className = "demo-explain-result" + (saved ? " is-saved" : "");
    box.appendChild(el("p", "demo-explain-label", label));
    box.appendChild(el("div", "demo-explain-body", String(bodyText)));
  }

  async function fetchExplanation(body) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), EXPLAIN_TIMEOUT_MS);
    try {
      const res = await fetch(WORKER_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: controller.signal
      });
      let data = null;
      try { data = await res.json(); } catch (e) { data = null; }
      if (!res.ok || !data || typeof data.reply !== "string" || !data.reply.trim()) {
        throw new Error("Worker error " + res.status);
      }
      return data.reply;
    } finally {
      clearTimeout(timer);
    }
  }

  async function onExplain() {
    if (!current) return;
    const myRun = runId;
    const { outcome, extracted } = current;
    const body = Core.buildExplainRequest(outcome, extracted, Core.MODEL_INFO);
    if (!body) return;

    $("demo-explain-result").className = "demo-explain-result";
    setExplainEnabled(false, "Asking the AI assistant…");
    showExplainMessage("Asking the AI assistant… this can take 10-20 seconds.");

    let reply = null;
    let lastError = null;
    for (let attempt = 1; attempt <= 2 && reply === null; attempt++) {
      try {
        reply = await fetchExplanation(body);
      } catch (err) {
        lastError = err;
        if (myRun !== runId) return;
        if (attempt === 1) {
          showExplainMessage("The first try did not work. Retrying once…");
          await new Promise((r) => setTimeout(r, RETRY_DELAY_MS));
        }
      }
    }
    if (myRun !== runId) return;   // a newer analysis replaced this one

    if (reply !== null) {
      showExplanation("AI explanation of the model's prediction (not proof the site is safe or unsafe)", reply, false);
    } else {
      const saved = Core.savedExplanationFor(extracted.url);
      if (saved) {
        showExplanation(
          "Saved example explanation - the live AI was unavailable, so this was written ahead of time from this exact result (not generated live)",
          saved.text, true);
      } else {
        showExplainMessage(
          "The AI explanation is unavailable right now (" +
          (lastError && lastError.message ? lastError.message : "network error") +
          "). The verdict above still comes from the Random Forest and is unchanged. Try again in a moment, or try one of the example URLs, which have a saved explanation.");
      }
    }
    setExplainEnabled(true, "Ask the AI assistant to explain this verdict in plain language.");
  }

  /* ---------- analysis ---------- */
  function resetOutputs() {
    runId++;
    current = null;
    const exp = $("demo-explain-result");
    exp.hidden = true;
    exp.className = "demo-explain-result";
    clear(exp);
    setExplainEnabled(false, "Analyze a URL first. The explanation is based on the model's real output.");
  }

  async function analyze(rawUrl) {
    resetOutputs();
    const extracted = Core.extractFeatures(rawUrl);
    const resultBox = $("demo-result");
    if (!extracted.url) {
      resultBox.hidden = true;
      $("demo-features-card").hidden = true;
      return;
    }
    const myRun = runId;

    $("demo-analyze").disabled = true;
    $("demo-analyze").textContent = "Analyzing…";
    clear(resultBox);
    resultBox.hidden = false;
    resultBox.appendChild(el("p", "demo-loading", "Running the model…"));

    try {
      const payload = await loadModel();
      if (myRun !== runId) return;
      const outcome = Core.runInference(payload, extracted.ordered);
      renderResult(outcome, extracted);
      renderFeatures(extracted);
      current = { outcome, extracted };
      setExplainEnabled(true, "Ask the AI assistant to explain this verdict in plain language.");
    } catch (err) {
      if (myRun !== runId) return;
      clear(resultBox);
      const card = el("div", "demo-verdict is-error");
      card.appendChild(el("h3", "", "Model not loaded, so no prediction is shown"));
      card.appendChild(el("p", "",
        "This page never guesses a verdict. It needs the trained model file (" + MODEL_URL + ")" +
        (err && err.message ? " (" + err.message + ")" : "") + "."));
      if (location.protocol === "file:") {
        card.appendChild(el("p", "",
          "You opened this page as a file, and browsers block loading the model that way. " +
          "Start a small web server (python3 -m http.server 8000) and open http://localhost:8000/demo.html."));
      }
      resultBox.appendChild(card);
      $("demo-features-card").hidden = true;
    } finally {
      if (myRun === runId) {
        $("demo-analyze").disabled = false;
        $("demo-analyze").textContent = "Analyze URL";
      }
    }
  }

  /* ---------- setup ---------- */
  function init() {
    const form = $("demo-form");
    if (!form || !Core) return;
    const input = $("demo-url");

    const presetBox = $("demo-presets");
    Core.PRESETS.forEach((p) => {
      const btn = el("button", "demo-chip", p.label);
      btn.type = "button";
      btn.title = p.url;
      btn.addEventListener("click", () => {
        input.value = p.url;
        input.focus();
        form.requestSubmit();
      });
      presetBox.appendChild(btn);
    });

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      analyze(input.value);
    });
    $("demo-explain-btn").addEventListener("click", onExplain);
    $("demo-clear").addEventListener("click", () => {
      input.value = "";
      resetOutputs();
      $("demo-result").hidden = true;
      $("demo-features-card").hidden = true;
      input.focus();
    });

    setExplainEnabled(false, "Analyze a URL first. The explanation is based on the model's real output.");
  }

  document.addEventListener("DOMContentLoaded", init);
})();
