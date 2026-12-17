/* =====================================================================
   demo-core.js
   ---------------------------------------------------------------------
   Pure logic for the Live Demo page (demo.html). No DOM access here, so
   the same file runs in the browser and in Node (tests/verify-demo.mjs).

   Everything in sections 1-3 is the same logic as the standalone
   detector (github.com/joselync12/Phishing-Website-Detection,
   docs/js/analyzer.js), used with the same exported scikit-learn Random
   Forest (assets/demo/random_forest.json). There are no hardcoded
   verdicts: every label and probability shown comes from walking the
   real trees. tests/verify-demo.mjs checks this port against the
   predictions scikit-learn recorded.
   ===================================================================== */

(function (root) {
  "use strict";

  /* Must match X_train.columns used in training, in this exact order. */
  const FEATURE_ORDER = [
    "url_length", "n_dots", "n_hypens", "n_underline", "n_slash",
    "n_questionmark", "n_equal", "n_at", "n_and", "n_exclamation",
    "n_space", "n_tilde", "n_comma", "n_plus", "n_asterisk",
    "n_hastag", "n_dollar", "n_percent", "n_redirection"
  ];

  const FEATURE_LABELS = {
    url_length: "URL length", n_dots: "Dots", n_hypens: "Hyphens",
    n_underline: "Underlines", n_slash: "Slashes", n_questionmark: "Question marks",
    n_equal: "Equal signs", n_at: "At signs", n_and: "Ampersands",
    n_exclamation: "Exclamation marks", n_space: "Spaces", n_tilde: "Tildes",
    n_comma: "Commas", n_plus: "Pluses", n_asterisk: "Asterisks",
    n_hastag: "Hash marks", n_dollar: "Dollar signs", n_percent: "Percent signs",
    n_redirection: "Redirections"
  };

  const MODEL_INFO = { label: "Random Forest", accuracy: "82.58%" };

  /* -------------------------------------------------------------------
     1. FEATURE EXTRACTION (reconstruction of the dataset's 19 counts)
     ------------------------------------------------------------------- */
  function extractFeatures(rawUrl) {
    const url = String(rawUrl || "").trim();
    const schemeCount = (url.match(/:\/\//g) || []).length;

    // Slashes that belong to "://" are excluded; every other '/' counts.
    let slashCount = 0;
    for (let i = 0; i < url.length; i++) {
      if (url[i] === "/") {
        const inScheme =
          (i >= 1 && url[i - 1] === ":" && url[i + 1] === "/") ||
          (i >= 2 && url[i - 2] === ":" && url[i - 1] === "/");
        if (!inScheme) slashCount++;
      }
    }
    const countOf = (ch) => url.split(ch).length - 1;

    const values = {
      url_length: url.length,
      n_dots: countOf("."),
      n_hypens: countOf("-"),
      n_underline: countOf("_"),
      n_slash: slashCount,
      n_questionmark: countOf("?"),
      n_equal: countOf("="),
      n_at: countOf("@"),
      n_and: countOf("&"),
      n_exclamation: countOf("!"),
      n_space: countOf(" "),
      n_tilde: countOf("~"),
      n_comma: countOf(","),
      n_plus: countOf("+"),
      n_asterisk: countOf("*"),
      n_hastag: countOf("#"),
      n_dollar: countOf("$"),
      n_percent: countOf("%"),
      n_redirection: schemeCount - 1
    };
    return { url, values, ordered: FEATURE_ORDER.map((f) => values[f]) };
  }

  /* -------------------------------------------------------------------
     2. INFERENCE - identical maths to RandomForestClassifier.predict_proba
     ------------------------------------------------------------------- */
  function runInference(payload, orderedValues) {
    const nTrees = payload.trees.length;
    const total = new Array(payload.classes.length).fill(0);
    const votes = { phishing: 0, legitimate: 0 };
    const contribution = {};
    FEATURE_ORDER.forEach((f) => (contribution[f] = 0));

    for (const tree of payload.trees) {
      let node = 0;
      while (tree.children_left[node] !== -1) {
        const featureIndex = tree.feature[node];
        const featureName = payload.features[featureIndex];
        const goLeft = orderedValues[featureIndex] <= tree.threshold[node];
        const nextNode = goLeft ? tree.children_left[node] : tree.children_right[node];
        contribution[featureName] += tree.value[nextNode][1] - tree.value[node][1];
        node = nextNode;
      }
      for (let c = 0; c < total.length; c++) total[c] += tree.value[node][c];
      if (tree.value[node][1] > tree.value[node][0]) votes.phishing++;
      else votes.legitimate++;
    }

    const proba = total.map((v) => v / nTrees);
    const phishingProb = proba[payload.classes.indexOf(1)];
    const predictedClass = payload.classes[proba.indexOf(Math.max(...proba))];
    const contributions = Object.entries(contribution)
      .map(([feature, delta]) => ({ feature, delta: delta / nTrees }))
      .filter((c) => Math.abs(c.delta) >= 0.0005)
      .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));

    return {
      predictedClass,
      label: predictedClass === 1 ? "Phishing" : "Legitimate",
      isPhishing: predictedClass === 1,
      phishingProb,
      votes,
      nTrees,
      contributions
    };
  }

  /* -------------------------------------------------------------------
     3. REQUEST FOR THE AI EXPLANATION (Mission Comms Worker -> Gemini)
     The Worker only explains numbers it is handed; it never classifies.
     Every number is clamped and every feature name whitelisted here, and
     the Worker re-validates all of it server-side.
     ------------------------------------------------------------------- */
  const EXPLAIN_MAX_URL_CHARS = 500;
  const EXPLAIN_MAX_CONTRIBUTIONS = 6;

  function buildExplainRequest(outcome, extracted, model) {
    if (!outcome || !extracted || !model) return null;
    const whitelist = new Set(FEATURE_ORDER);
    const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
    const finite = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);

    const contributions = [];
    for (const c of outcome.contributions || []) {
      if (contributions.length >= EXPLAIN_MAX_CONTRIBUTIONS) break;
      if (!whitelist.has(c.feature)) continue;
      const delta = finite(c.delta);
      if (delta === null) continue;
      contributions.push({
        feature: c.feature,
        value: finite(extracted.values[c.feature]) ?? 0,
        delta: clamp(delta, -1, 1)
      });
    }

    return {
      action: "explain",
      url: String(extracted.url).slice(0, EXPLAIN_MAX_URL_CHARS),
      prediction: {
        model: String(model.label).slice(0, 60),
        accuracy: String(model.accuracy).slice(0, 32),
        label: outcome.label,
        probability: clamp(finite(outcome.phishingProb) ?? 0, 0, 1),
        votes: {
          phishing: Math.max(0, Math.round(finite(outcome.votes.phishing) ?? 0)),
          legitimate: Math.max(0, Math.round(finite(outcome.votes.legitimate) ?? 0)),
          nTrees: Math.max(1, Math.round(finite(outcome.nTrees) ?? 1))
        },
        contributions
      }
    };
  }

  /* -------------------------------------------------------------------
     4. PRESET EXAMPLES - fictional domains only (.test is reserved and
     never resolves). The page never visits any URL; it only counts
     characters. Expected labels live in tests/verify-demo.mjs, which
     re-runs the real model so a preset can never silently drift.
     ------------------------------------------------------------------- */
  const PRESETS = [
    { id: "bare-domain",  label: "Plain domain",
      url: "www.examplemail.test" },
    { id: "https-home",   label: "Homepage with https://",
      url: "https://www.examplebank.test" },
    { id: "borderline",   label: "Shop page with a path",
      url: "www.example-shop.test/deals" },
    { id: "lookalike",    label: "Look-alike login page",
      url: "http://examplebank-secure-login.verify-account.test/auth/update?id=89273&session=1" },
    { id: "at-trick",     label: "\"@\" host trick",
      url: "http://www.examplebank.test@secure-verify.test/login/verify?id=1" }
  ];

  /* -------------------------------------------------------------------
     5. SAVED EXAMPLE EXPLANATIONS (fallback for presets only)
     If the live AI explanation fails twice, the page may show one of
     these for a PRESET URL, always labelled as saved and not live AI
     output. `facts` are checked against the real model by
     tests/verify-demo.mjs, so the text cannot drift from the numbers.
     ------------------------------------------------------------------- */
  const SAVED_EXPLANATIONS = {
    "bare-domain": {
      facts: { label: "Legitimate", probPct: "25.5", phishingVotes: 5 },
      text:
        "The Random Forest classified this URL as Legitimate, with a phishing probability of 25.5%. " +
        "Only 5 of the 100 decision trees voted phishing. The two strongest signals were structural: " +
        "the URL has no slashes (about 19.6 points toward legitimate) and it is very short at 20 characters " +
        "(about 17.1 points toward legitimate). The missing \"://\" also nudged it toward legitimate. " +
        "This explains the model's statistical pattern match on the URL text only. It is not proof that a " +
        "site is safe, because the model never visits the site."
    },
    "https-home": {
      facts: { label: "Legitimate", probPct: "37.4", phishingVotes: 13 },
      text:
        "The Random Forest classified this URL as Legitimate, with a phishing probability of 37.4%. " +
        "13 of the 100 trees voted phishing. Having no slashes after the domain (about 19.8 points toward " +
        "legitimate) and a short length of 28 characters (about 13.5 points toward legitimate) outweighed " +
        "the \"https://\" marker, which nudged the score about 3.8 points toward phishing. The score is " +
        "closer to the 50% line than a plain domain, so the model is less sure here. This is a pattern " +
        "match on the URL text only and is not proof that the site is safe."
    },
    "borderline": {
      facts: { label: "Phishing", probPct: "51.9", phishingVotes: 58 },
      text:
        "This is a close call. The Random Forest classified this URL as Phishing, but only barely: the " +
        "phishing probability is 51.9% and 58 of the 100 trees voted phishing. The model starts from a high " +
        "phishing baseline because most of its training rows were phishing. The short length of 27 characters " +
        "pulled the score down by about 13.4 points toward legitimate, while the hyphen pushed it up by about " +
        "3.7 points toward phishing. The result is just over the line. A harmless-looking page can be flagged " +
        "this way, which is a false positive. Treat a score this close to 50% as uncertain. This is not proof " +
        "that the site is safe or dangerous, because the model only looks at the URL text and never visits the site."
    },
    "lookalike": {
      facts: { label: "Phishing", probPct: "90.3", phishingVotes: 97 },
      text:
        "The Random Forest classified this URL as Phishing, with a phishing probability of 90.3%. 97 of the " +
        "100 trees voted phishing. The query string drove most of the score: two equal signs (about 6.7 points " +
        "toward phishing), an ampersand (about 4.3 points), and a question mark (about 3.0 points), together " +
        "with three hyphens (about 3.2 points). Long URLs with several parameters and hyphens look like the " +
        "phishing URLs in the training data. This explains the model's prediction only. It is not proof that " +
        "the site is dangerous, and the model never visited the site."
    },
    "at-trick": {
      facts: { label: "Phishing", probPct: "97.8", phishingVotes: 100 },
      text:
        "The Random Forest classified this URL as Phishing, with a phishing probability of 97.8%. All 100 trees " +
        "voted phishing. The strongest signal was the \"@\" sign (about 12.4 points toward phishing). In a URL, " +
        "the text before an \"@\" is treated as a username, so it can make a link look like it goes to one site " +
        "while it really goes to another. An equal sign (about 7.4 points), a question mark (about 4.4 points) " +
        "and a hyphen (about 2.6 points) added to the score. This explains the model's prediction only and is " +
        "not proof about the site itself."
    }
  };

  function savedExplanationFor(url) {
    const clean = String(url || "").trim();
    const preset = PRESETS.find((p) => p.url === clean);
    return preset ? { preset, ...SAVED_EXPLANATIONS[preset.id] } : null;
  }

  const api = {
    FEATURE_ORDER, FEATURE_LABELS, MODEL_INFO, PRESETS, SAVED_EXPLANATIONS,
    extractFeatures, runInference, buildExplainRequest, savedExplanationFor
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.DemoCore = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
