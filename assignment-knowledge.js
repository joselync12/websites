/* ============================================
   Assignment 8 — Cybersecurity Learning Assistant
   Local knowledge base + assignment-PDF retrieval.

   EVERY answer in this file is grounded in the actual
   files of this project. Two layers:
     1. pdfRetrieve(message) picks the relevant PAGES of
        the real assignment PDFs (assignments/*.pdf, text
        extracted by tools/extract-pdftext.sh into
        pdf-text/assignments.json) to send to the AI as
        <assignment_excerpts> context with a citation.
     2. kbResolve/kbAnswer answer from this project's own
        pages when no PDF text matches — and for
        assignments with no citable materials the assistant
        says so explicitly instead of guessing.

   Loaded BEFORE script.js on every page. Exposes:
     kbAnswer(message)   -> string | null
     pdfRetrieve(message) -> Promise<{ excerptText, sources,
                           followUp, fallback } | null>
   (null = nothing found; caller falls back to the KB /
   general AI backend)
   ============================================ */

(function () {
  'use strict';

  /* --- Materials that actually exist in this project --- */
  const AVAILABLE =
    'Lab 1 (Assignment 1), Assignment 2 (Threat Model), Assignment 3 (Secure Architecture), ' +
    'Assignment 4 (Auth & Access), Assignment 6 (Hybrid AI Phishing), Assignment 7 (DoS/DDoS), ' +
    'the Midterm phishing-detection project, Assignment 8 (this assistant + dashboard), ' +
    'and the original assignment PDFs for Assignments 1-9.2 (the chatbot reads those PDFs ' +
    'to answer assignment questions)';

  const TOPICS = [
    /* ---------- Assignment 1 / Lab 1 ---------- */
    {
      id: 'lab1',
      assignment: 1,
      title: 'Lab 1: Identity and Security',
      source: 'lab1-identity-security.html',
      keywords: ['lab 1', 'lab1', 'assignment 1', 'assignment one', 'identity and security',
        'ifconfig', 'subnet mask', 'default gateway', 'traceroute', 'arp', 'cougarnet', 'cougar-net'],
      answer:
        'Lab 1 (Assignment 1) examines network settings and reachability. It was done on a ' +
        '13-inch MacBook Pro (2020) running macOS Sequoia 15.7.4, on the CougarNet campus ' +
        'Wi-Fi network at Kean University. The lab opens the macOS manual with "man ifconfig" ' +
        'and relates the IP address, subnet mask, default gateway, DNS, ARP, ping, and ' +
        'traceroute to how traffic travels. Source: lab1-identity-security.html',
      more:
        'The page publishes the actual measured output: the ifconfig IP configuration, ping ' +
        'round-trip times and TTL values, five traceroute runs each to www.kean.edu and ' +
        'www.google.com, and the ARP cache cleared with "sudo arp -ad" and re-populated. It ' +
        'also includes two topology diagrams drawn from those routes and a table of the ' +
        'problems encountered and how they were handled. All MAC addresses, the raw ARP table ' +
        'and identifying network details are redacted from the public page. Source: ' +
        'lab1-identity-security.html'
    },

    /* ---------- Assignment 2 ---------- */
    {
      id: 'a2',
      assignment: 2,
      title: 'Assignment 2 — Website Threat Model',
      source: 'threat-model.html',
      keywords: ['assignment 2', 'threat model', 'stride', 'spoofing', 'tampering',
        'repudiation', 'elevation of privilege', 'information disclosure'],
      answer:
        'Assignment 2 is a STRIDE threat model of this website. STRIDE (from Microsoft) covers ' +
        'Spoofing, Tampering, Repudiation, Information Disclosure, Denial of Service, and ' +
        'Elevation of Privilege — each gets a threat, its risk to the site, and a mitigation. ' +
        'A key distinction on the page: the current site is fully static on GitHub Pages with ' +
        'no backend, database, or authentication, while the Web Server / Application / Database / ' +
        'Authentication components in the diagram are a proposed future architecture. Source: threat-model.html',
      more:
        'Why that distinction matters: threat-modeling a static site yields a very small attack ' +
        'surface (no login forms, no server-side code, no stored user data), while the proposed ' +
        'architecture would introduce session management, injection, and authorization threats ' +
        'that need the controls later designed in Assignments 3 and 4. Source: threat-model.html'
    },

    /* ---------- Assignment 3 ---------- */
    {
      id: 'a3',
      assignment: 3,
      title: 'Assignment 3 — Secure Web Architecture',
      source: 'secure-architecture.html',
      keywords: ['assignment 3', 'secure architecture', 'secure web architecture',
        'defense in depth', 'defence in depth', 'nginx', 'tls 1.3', 'input validation',
        'session management', 'encrypted at rest'],
      answer:
        'Assignment 3 designs a defense-in-depth architecture for a proposed full-stack version ' +
        'of this site: frontend → Nginx web server (HTTPS/TLS 1.3) → Node.js/Python application ' +
        'layer → PostgreSQL database, plus a separate Authentication component (MFA, password ' +
        'hashing) and Authorization component (RBAC, least privilege), with session management ' +
        '(secure cookies, timeouts) and input validation (sanitization, allowlists) at the edge. ' +
        'It compares this proposed design against the current static site component by component. ' +
        'Source: secure-architecture.html',
      more:
        'Encryption protects data in transit (HTTPS/TLS 1.3 between user and server) and data at ' +
        'rest in the database — that pairing is what "defense in depth" means here: multiple ' +
        'independent layers (transport, application, database, auth) so one failure does not ' +
        'expose everything. Source: secure-architecture.html'
    },

    /* ---------- Assignment 4 ---------- */
    {
      id: 'a4',
      assignment: 4,
      title: 'Assignment 4 — Authentication & Access Control',
      source: 'auth-access.html',
      keywords: ['assignment 4', 'authentication', 'authorization', 'access control',
        'role-based', 'rbac', 'login demo', 'password hashing', 'bcrypt', 'argon2',
        'account lockout', 'least privilege'],
      answer:
        'Assignment 4 separates two ideas: authentication answers "who are you?" (verify identity ' +
        'with credentials, MFA, biometrics or tokens) and authorization answers "what are you ' +
        'allowed to do?" (permissions based on role). Its flow is: login → authentication → role ' +
        'check → authorization → role-appropriate dashboard. It includes an interactive ' +
        'front-end login demo (a clearly labeled educational simulation — the demo credentials ' +
        'are shown on the page itself) showing a regular user denied "manage users / security ' +
        'logs / manage content" while an admin gets them. Source: auth-access.html',
      more:
        'The production checklist on the page: verify credentials server-side (client JavaScript ' +
        'is never the only line of defense), hash passwords with bcrypt/Argon2 + per-password ' +
        'salt, use secure HTTP-only SameSite cookies with rotation and timeouts, enforce TLS 1.3 ' +
        'with HSTS, use parameterized queries and AES-256 at rest, enforce RBAC server-side with ' +
        'least privilege, plus MFA, rate limiting, account lockout, audit logging, CSRF tokens, ' +
        'and a Content Security Policy. Source: auth-access.html'
    },

    /* ---------- Assignment 6 ---------- */
    {
      id: 'a6',
      assignment: 6,
      title: 'Assignment 6 — Hybrid AI Phishing Detection & Explanation',
      source: 'ai-research.html',
      keywords: ['assignment 6', 'hybrid', 'explainability', 'ai explanation', 'random forest',
        '82.58', 'phishing detector', 'grounding', 'feature contribution', 'interpretability'],
      answer:
        'Assignment 6 asks: can a grounded AI explanation make the Random Forest phishing ' +
        'detector easier to interpret WITHOUT changing its predictions? Experiment 1 measured ' +
        'the classifiers: Random Forest 82.58% accuracy (precision 0.8418, recall 0.9408, F1 ' +
        '0.8886, 5-fold CV 0.8147 ± 0.0034), k-NN 82.37%. Experiment 2 compares RF alone vs RF + ' +
        'AI explanation on 10 held-out rows: the verdict is computed locally BEFORE any network ' +
        'call, and the Worker only ever returns prose, so the classifier\'s prediction cannot be ' +
        'altered by the explanation. Results live in Assignment6/results/*.json. Source: ai-research.html',
      more:
        'How grounding is measured: automated checks verify each explanation names at least one ' +
        'of the model\'s actual top contributing features, agrees with the predicted class, never ' +
        'claims to have visited the URL, and carries the required "not proof of safety" caveat. ' +
        'Honest limitations from the page: the deployed Worker returned HTTP 502 on 4 of 10 ' +
        'explanations (successful replies took 6–18 seconds), the lexical check undercounts and ' +
        'needed manual correction, and it is not a user study — no improved human comprehension ' +
        'is claimed. Source: ai-research.html'
    },

    /* ---------- Assignment 7 ---------- */
    {
      id: 'a7',
      assignment: 7,
      title: 'Assignment 7 — Detecting DoS/DDoS Attacks',
      source: 'dos-ddos-research.html',
      keywords: ['assignment 7', 'ddos', 'denial of service', 'cic-ddos', 'availability',
        'botnet', 'syn flood', '75.37', '63.26', 'dos attack', 'dos vs', 'training video',
        'ai movie', 'ai-generated movie'],
      answer:
        'Assignment 7 tests whether network-flow features (packet rate, flow duration, ' +
        'inter-arrival time, packet-length stats) separate normal traffic from DoS/DDoS attacks ' +
        'on the CIC-DDoS2019-15C dataset — 600,000 flows (480k train / 120k test, official ' +
        'split), 12 balanced classes: BENIGN plus 11 attack types (DrDoS_DNS/LDAP/MSSQL/NetBIOS/' +
        'NTP/SNMP/SSDP/UDP, Syn, TFTP, UDP-lag). Results: Logistic Regression 63.26% accuracy, ' +
        'Random Forest (100 trees) 75.37% — run on 2026-10-29, source Assignment7/results/analysis_results.json. ' +
        'Source: dos-ddos-research.html',
      more:
        'The decisive numbers for availability: the Random Forest flagged only 6 of 9,952 BENIGN ' +
        'test flows as attacks (real users stay online) and only ~15 of ~110,000 attack flows ' +
        'passed as normal — about 99.98% on the benign-vs-attack decision. Residual errors are ' +
        'mostly attack-vs-attack (SSDP ↔ UDP, UDP-lag → Syn), and the page is honest that the ' +
        'dataset is lab-generated and balanced, so production performance would be lower. The ' +
        'page also includes an AI-generated training movie (assets/assignment7/ai-cybersecurity-movie.mp4). ' +
        'Source: dos-ddos-research.html'
    },

    /* ---------- Assignment 8 (this feature) ---------- */
    {
      id: 'a8',
      assignment: 8,
      title: 'Assignment 8 — AI Assistant & Security Dashboard',
      source: 'script.js, assignment-knowledge.js, security-dashboard.html',
      keywords: ['assignment 8', 'this site can', 'what can you do', 'website controls',
        'command the site', 'security dashboard', 'threat level', 'monitored', 'soc'],
      answer:
        'Assignment 8 is the feature you are using: an AI assistant for this existing site. It ' +
        'does three things: (1) natural-language website controls — type commands like "change ' +
        'theme to blue", "increase text size", "go to cybersecurity", "reset appearance", ' +
        '"play the training video", or "play music" and it acts directly; (2) a cybersecurity ' +
        'learning assistant grounded in this project\'s actual assignment materials; (3) a ' +
        'clearly labeled SIMULATED Security Monitoring Dashboard (security-dashboard.html) with ' +
        'sample login attempts, suspicious IPs, detected attacks, and a threat level — plus a ' +
        '"Run Live Demo" button that replays a scripted attack in real time (counters tick, ' +
        'events stream into the table, and the threat level climbs from LOW to HIGH). ' +
        'Source: Assignment 8 (this site)',
      more:
        'Design choices worth knowing: website controls and knowledge answers run locally in your ' +
        'browser (no key in the page), general questions still go through the secure Cloudflare ' +
        'Worker where the Gemini key lives only as a server-side secret, and the dashboard is ' +
        'sample data — it collects no credentials and is not connected to any live system. ' +
        'Source: script.js, worker/worker.js, security-dashboard.html'
    },

    /* ---------- Midterm project ---------- */
    {
      id: 'midterm',
      title: 'Midterm — ML-Based Phishing Website Detection',
      source: 'phishing-detection.html',
      keywords: ['midterm', 'phishing detection', 'decision tree', '81.41', 'web page phishing',
        'kaggle', 'url features', 'machine learning-based'],
      answer:
        'The Midterm project is machine-learning phishing detection from URL characteristics. ' +
        'On the held-out test set: Decision Tree 81.41% accuracy, Random Forest 82.58%. It uses ' +
        'the "Web Page Phishing Dataset" from Kaggle (19 URL-characteristic features such as URL ' +
        'length, dots, hyphens, slashes, @ signs, and embedded redirects) and links to the ' +
        'separate repository joselync12/Phishing-Website-Detection with the notebook, report PDFs, ' +
        'and an interactive docs site. Source: phishing-detection.html',
      more:
        'Related pieces in this project: the exported Random Forest and Decision Tree models are ' +
        'JSON files used by the Midterm docs site\'s in-browser analyzer, and Assignment 6 later ' +
        'built the hybrid AI explanation layer on top of the same Random Forest. ' +
        'Source: phishing-detection.html, Assignment6/README.md'
    },

    /* ---------- Cybersecurity awareness page ---------- */
    {
      id: 'awareness',
      title: 'Cybersecurity Awareness & Phishing Tips',
      source: 'cybersecurity.html',
      keywords: ['phishing', 'social engineering', 'cybersecurity habit', 'awareness',
        'mfa', 'hover over', 'suspicious email', 'verify before', 'urgent', 'cybersecurity mean',
        'why is cybersecurity'],
      answer:
        'The Cybersecurity Awareness page\'s core view: cybersecurity means protecting people and ' +
        'their information — human awareness is the first line of defense, because everyone is a ' +
        'potential target. Its phishing habits: check the sender\'s email address for ' +
        'misspellings, hover over links to preview the URL, be wary of false urgency, never ' +
        'share passwords via email, enable multi-factor authentication, and when in doubt verify ' +
        'through a trusted channel. Source: cybersecurity.html',
      more:
        'The page frames it as "staying vigilant so technology remains a tool for good" — one ' +
        'careless click can lead to stolen passwords, financial loss, or compromised personal ' +
        'information, which is why it compares locking your digital doors to locking your physical ' +
        'ones. It also includes an interactive phishing trivia quiz. Source: cybersecurity.html'
    },

    /* ---------- Digital person ---------- */
    {
      id: 'digital-person',
      title: 'AI Digital Person (Dawn)',
      source: 'digital-person.html, digital-person.js',
      keywords: ['digital person', 'dawn', 'avatar', 'photo upload', 'upload a photo'],
      answer:
        'The AI Digital Person page lets you upload a photo to replace Dawn as your digital ' +
        'person\'s avatar — the image stays in your browser and is never uploaded anywhere. After ' +
        'creating her, you ask a question and she answers out loud, and she appears in the ' +
        'floating panel on every page. She reuses the same Mission Comms AI. ' +
        'Source: digital-person.html, digital-person.js',
      more:
        'Mechanics: the chosen photo is stored as a data URL in localStorage (key "dpAvatar") so ' +
        'the floating panel shows it site-wide, and speech recognition on her mic shares a global ' +
        'guard so only one microphone can be active at a time across the chatbox and panels. ' +
        'Source: digital-person.js'
    },

    /* ---------- Ambient music player ---------- */
    {
      id: 'music-player',
      title: 'Galaxy Radio music player (6 genres)',
      source: 'music.js',
      keywords: ['music', 'song', 'ambient', 'music player', 'background music',
        'galaxy ambient', 'galaxy radio', 'genre', 'skip song', 'next genre',
        'lofi', 'lo-fi', 'synthwave', 'chiptune', 'jazz', 'classical', 'volume slider'],
      answer:
        'The site has a floating 🎵 music player on every page called "Galaxy Radio". Say or ' +
        'type "play music" / "pause music" to control it, "next genre" or "skip" to cycle to the ' +
        'next style, or "play jazz" / "play synthwave" to jump straight to one. You can also pick ' +
        'a genre from the dropdown in the panel. Six genres are available: Ambient, Lo-fi, ' +
        'Synthwave, Chiptune, Jazz and Classical. Everything is synthesized live in your browser ' +
        'with the Web Audio API — no audio files are downloaded or streamed, so there is nothing ' +
        'to break and no copyright issue. Source: music.js',
      more:
        'Details: each genre has its own chord progression, tempo, waveform set, filter cutoff ' +
        'and delay character, so they sound clearly different. The chosen genre and the volume ' +
        'slider are remembered across pages (localStorage), the music ducks quietly while Dawn ' +
        'speaks, goes fully silent while a microphone is listening, and playback stops when you ' +
        'navigate because browsers restart audio on each page load. Source: music.js'
    },

    /* ---------- The assistant itself ---------- */
    {
      id: 'mission-comms',
      title: 'Mission Comms chatbot & how this site works',
      source: 'script.js, worker/worker.js',
      keywords: ['mission comms', 'chatbot', 'chat box', 'chatbox', 'how do you work',
        'who made you', 'gemini', 'cloudflare worker', 'api key'],
      answer:
        'Mission Comms (the 💬 chatbox) and Dawn (the 🧑 panel) send your message to a Cloudflare ' +
        'Worker that calls Gemini and returns the reply — the API key exists only as a Worker ' +
        'secret on the server, never in the site\'s JavaScript. Short-term history is sent along ' +
        'so follow-up questions have context. Website commands and assignment questions are ' +
        'answered locally in your browser instead, so they work even if the AI backend is down. ' +
        'Source: script.js, worker/worker.js',
      more:
        'The Worker also has a separate "explain" mode for Assignment 6: it validates a ' +
        'whitelisted payload of the Random Forest\'s already-computed output (label, probability, ' +
        'per-feature contributions) and asks Gemini only to explain those numbers — it never ' +
        'classifies anything itself. Source: worker/worker.js'
    },

    /* ---------- Dashboard events ---------- */
    {
      id: 'dashboard-flagging',
      title: 'How dashboard events are flagged',
      source: 'security-dashboard.html',
      keywords: ['flagged', 'suspicious', 'threat level', 'login attempt', 'failed login',
        'brute force', 'brute-force', 'tor exit', 'geo', 'normal behavior', 'security event'],
      answer:
        'On the simulated dashboard, an event is NORMAL when it matches expected behavior (right ' +
        'place, right time, right pattern — e.g., a campus login with MFA passed, or a ' +
        'scheduled hourly sync). It is flagged SUSPICIOUS when it breaks a pattern: rapid ' +
        'repeated failures (brute force), a success right after many failures (credential ' +
        'stuffing), an unusual hour, a never-before-seen country for an admin, probing of ' +
        '/admin endpoints, or an SQL-injection payload in a parameter. Every row in the ' +
        'dashboard shows its own "why flagged" reason. Source: security-dashboard.html',
      more:
        'Remember the whole page is clearly labeled SIMULATED: the IPs use reserved ' +
        'documentation ranges (RFC 5737: 192.0.2.x, 198.51.100.x, 203.0.113.x), no real logins ' +
        'are monitored, and no credentials are collected — it exists to demonstrate how a SOC ' +
        'analyst reads normal vs. suspicious behavior. Source: security-dashboard.html'
    },

    /* ---------- CIA triad (covered on the A7 page) ---------- */
    {
      id: 'cia',
      title: 'CIA triad & website availability',
      source: 'dos-ddos-research.html',
      keywords: ['cia triad', 'confidentiality', 'integrity', 'availability',
        'why availability', 'availability matters'],
      answer:
        'The CIA triad is Confidentiality, Integrity, and Availability — availability is the "A" ' +
        'and the focus of Assignment 7: when a site is flooded, legitimate users get timeouts, ' +
        'errors, or impossibly slow pages, meaning lost customers, revenue, and trust. The good ' +
        'news the page notes: attack traffic is not statistically identical to normal traffic — ' +
        'floods produce unusually high packet rates, repetitive packet sizes, and strange flow ' +
        'patterns a detector can learn. Source: dos-ddos-research.html',
      more:
        'That separability is why the defense works: if a detector learns what normal looks ' +
        'like, it can flag abnormal flows early and trigger rate-limiting, blackholing, or ' +
        'scrubbing before real users are locked out. Source: dos-ddos-research.html'
    }
  ];

  /* --- Follow-up detection ------------------------------------- */
  const FOLLOWUP_RE =
    /^(why|how come|how so|tell me more|more details?|why('?s| is| was| are| do you)?\s*(that|this|it)?|what do you mean|go on|elaborate|can you elaborate|and why|but why|like what|such as what|for example|example)\b/;

  /* --- Administrative questions (grades, deadlines) are never in the
         materials — both the KB and the PDF path refuse to guess. --- */
  const ADMIN_RE = /\b(grade|rubric|deadline|due date|due\b|score|points earned)\b/;

  let lastTopic = null;

  function normalize(text) {
    return ' ' + String(text).toLowerCase().replace(/[^a-z0-9.]+/g, ' ').trim() + ' ';
  }

  function scoreTopic(hay, topic) {
    let score = 0;
    for (const kw of topic.keywords) {
      const needle = ' ' + kw + ' ';
      if (hay.includes(needle)) score += kw.includes(' ') ? 3 : 2;
    }
    return score;
  }

  /* Map "assignment N" / "lab 1" mentions to a topic id, or a gap flag. */
  function assignmentLookup(msg) {
    const words = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 };
    if (/\b9\.2\b|\bnine point two\b|\bpart 9\.2\b/.test(msg)) return { gap: '9.2' };
    const m = msg.match(/\bassignment\s*(\d+|one|two|three|four|five|six|seven|eight|nine)\b/);
    if (m) {
      const n = /^\d+$/.test(m[1]) ? parseInt(m[1], 10) : words[m[1]];
      if (n === 1) return { topic: 'lab1' };
      if ([2, 3, 4, 6, 7, 8].includes(n)) return { topic: 'a' + n };
      if (n === 5) return { gap: '5' };
      if (n === 9) return { gap: '9' };
      return { gap: String(n) };
    }
    if (/\blab\s*1\b|\blab1\b/.test(msg)) return { topic: 'lab1' };
    return null;
  }

  function gapAnswer(n) {
    return "I can't answer that one honestly — I couldn't load or find materials for " +
      'Assignment ' + n + ' that I can cite here, and I only answer from what actually ' +
      'exists rather than guessing. What I CAN cite: ' + AVAILABLE + '. Ask me about any of those!';
  }

  /**
   * Resolve a message against the local knowledge base WITHOUT
   * producing final wording. Returns one of:
   *   { kind: 'local',  text }              — honest gap/admin reply: never send to the AI
   *   { kind: 'topic',  topic, detail }     — grounded topic: caller should have the AI
   *                                           answer using topic as source material
   *                                           (detail=true → follow-up on same topic)
   *   { kind: 'none' }                      — not a knowledge question: general AI path
   */
  function kbResolve(message) {
    const msg = normalize(message);
    if (!msg.trim()) return { kind: 'none' };

    /* 0. Administrative questions (grades, deadlines...) are never in the
          materials — say so instead of answering with unrelated content. */
    if (ADMIN_RE.test(msg)) {
      return {
        kind: 'local',
        text: "That's an administrative question about the course, not something the " +
          'project materials answer — I won\'t guess. What I CAN cite: ' + AVAILABLE + '.'
      };
    }

    /* 1. Direct assignment references — honest gaps answer immediately
          and are never sent to the AI (it must not invent details). */
    const direct = assignmentLookup(msg);
    if (direct && direct.gap) return { kind: 'local', text: gapAnswer(direct.gap) };

    /* 2. Best keyword-scored topic (computed early so a real new topic
          wins over a stale follow-up interpretation). */
    let best = null;
    let bestScore = 0;
    for (const topic of TOPICS) {
      const s = scoreTopic(msg, topic);
      if (s > bestScore) { bestScore = s; best = topic; }
    }

    /* 3. Follow-up questions continue with the previous topic — but only
          when the message doesn't clearly match a different topic. */
    const trimmed = String(message).trim().toLowerCase();
    const isShortFollowUp = trimmed.split(/\s+/).length <= 8;
    const isFollowUp = FOLLOWUP_RE.test(trimmed) ||
      (isShortFollowUp && /^(why|how)\b/.test(trimmed));
    if (isFollowUp && lastTopic && bestScore < 2) {
      return { kind: 'topic', topic: lastTopic, detail: true };
    }

    /* 4. Direct assignment reference to available material. */
    if (direct && direct.topic) {
      const t = TOPICS.find((x) => x.id === direct.topic);
      if (t) { lastTopic = t; return { kind: 'topic', topic: t, detail: false }; }
    }

    /* 5. Grounded topic match. */
    if (best && bestScore >= 2) {
      lastTopic = best;
      return { kind: 'topic', topic: best, detail: false };
    }

    /* 6. Assignment-flavored question with no match → honest list, no guessing. */
    if (/\bassignment|homework|lab\s*\d|submit|professor|grade\b/.test(msg)) {
      return {
        kind: 'local',
        text: "I don't have specific materials in this project that answer that, so I won't " +
          'invent details. The available materials I can cite are: ' + AVAILABLE + '.'
      };
    }

    /* 7. Not a knowledge question → general AI backend. */
    return { kind: 'none' };
  }

  /**
   * Offline/local answer: the wording to use when the AI backend is
   * unavailable (or for replies that must never go through the AI).
   * Returns a string, or null when the message is not a knowledge question.
   */
  function kbAnswer(message) {
    const r = kbResolve(message);
    if (r.kind === 'local') return r.text;
    if (r.kind === 'topic') return r.detail ? r.topic.more : r.topic.answer;
    return null;
  }

  /* ============================================================
     Assignment 8 — Assignment PDF grounding.

     pdf-text/assignments.json (generated by tools/extract-pdftext.sh
     from the PDFs in assignments/) holds the per-page text of every
     assignment PDF. It is fetched lazily on the first assignment
     question, cached in memory, and used to pick the pages whose
     text is sent to the AI as <assignment_excerpts> context.

     Retrieval order inside pdfRetrieve():
       1. admin question        -> null (KB answers locally)
       2. follow-up + last excerpts -> reuse them (history keeps context)
       3. named "assignment N[.M]"  -> that PDF's pages (authoritative;
          a named assignment with NO pdf -> null, KB gives the honest gap)
       4. otherwise             -> keyword-score every page of every PDF,
          keep the best matches (>= 4 points and >= half the top score)
     ============================================================ */

  let pdfData = null;    // parsed pdf-text/assignments.json
  let pdfPromise = null; // in-flight fetch
  let lastPdf = null;    // last excerpts, reused for follow-ups

  /* Words that appear on every sheet (or are question boilerplate) —
     they do not help rank pages. */
  const PDF_STOP = new Set([
    'a', 'an', 'the', 'of', 'to', 'in', 'on', 'for', 'and', 'or', 'is', 'are', 'was',
    'were', 'be', 'been', 'do', 'does', 'did', 'what', 'which', 'who', 'whom', 'when',
    'where', 'why', 'how', 'can', 'could', 'would', 'should', 'will', 'it', 'its',
    'this', 'that', 'these', 'those', 'with', 'as', 'at', 'by', 'from', 'you', 'your',
    'me', 'my', 'i', 'we', 'our', 'us', 'if', 'than', 'then', 'about', 'into', 'over',
    'after', 'before', 'between', 'during', 'under', 'there', 'their', 'they', 'them',
    'he', 'she', 'his', 'her', 'not', 'no', 'so', 'very', 'just', 'also', 'any', 'all',
    'each', 'both', 'per', 'via', 'using', 'use', 'used', 'give', 'list', 'define',
    'briefly', 'describe', 'explain', 'consider', 'suppose', 'assignment', 'homework',
    'question', 'questions', 'page', 'pages', 'point', 'points', 'submit', 'submission',
    'canvas', 'tech', '3498'
  ]);

  function pdfTokens(text) {
    return normalize(text).trim().split(' ').filter(
      (t) => t.length >= 3 && !PDF_STOP.has(t)
    );
  }

  function scorePdfPage(tokens, pageText) {
    const hay = ' ' + String(pageText).toLowerCase().replace(/[^a-z0-9.]+/g, ' ') + ' ';
    let score = 0;
    for (const t of tokens) {
      if (hay.includes(' ' + t + ' ')) score += t.length >= 5 ? 2 : 1;
    }
    return score;
  }

  /* Load + cache pdf-text/assignments.json. Never throws: returns null
     when offline / not built (the caller then falls back to the KB). */
  function ensurePdfData() {
    if (pdfData) return Promise.resolve(pdfData);
    if (pdfPromise) return pdfPromise;
    if (typeof fetch !== 'function') return Promise.resolve(null);
    try {
      pdfPromise = fetch('pdf-text/assignments.json')
        .then((r) => {
          if (!r || !r.ok) throw new Error('bad status');
          return r.json();
        })
        .then((data) => {
          if (!data || !Array.isArray(data.docs)) throw new Error('bad shape');
          pdfData = data;
          return data;
        })
        .catch(() => {
          pdfPromise = null; // allow a retry on the next question
          return null;
        });
    } catch (e) {
      return Promise.resolve(null);
    }
    return pdfPromise;
  }

  /* ============================================================
     PRIVACY SCRUB — applied to every excerpt BEFORE it is sent to
     the AI. The chatbot's course material (pdf-text/assignments.json,
     generated from the assignment question sheets in assignments/)
     was reviewed: it contains no email addresses, phone numbers,
     credentials, personal notes, or raw lab logs — the lab logs and
     report PDFs are not part of this knowledge base at all. This
     scrub is a standing safeguard so any private detail that ever
     lands in a regenerated file (contact info, credentials) is
     redacted before it leaves the browser.
     ============================================================ */
  function scrubPrivate(text) {
    return String(text)
      .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[redacted email]')
      .replace(/\(?\b\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}\b/g, '[redacted phone]')
      .replace(/\b(password|passwd|secret|api[\s-]?key|token)\s*[:=]\s*\S+/gi,
        '$1: [redacted]');
  }

  /* Format the selected pages as labeled excerpts + a human-readable
     provenance line for each one (shown under the chat reply). */
  function buildPdfExcerpts(selection) {
    const excerpts = [];
    const sources = [];
    const seen = {};
    for (const sel of selection) {
      const key = sel.doc.file + '#' + sel.page.page;
      if (seen[key]) continue;
      seen[key] = true;
      const label = sel.doc.label + ', page ' + sel.page.page;
      const text = scrubPrivate(String(sel.page.text || '').trim());
      excerpts.push('--- ' + label + ' (' + sel.doc.name + ') ---\n' + text);
      const flat = text.replace(/\s+/g, ' ');
      const preview = flat.length > 100 ? flat.slice(0, 100) + '…' : flat;
      sources.push(label + ' — "' + preview + '"');
    }
    return {
      excerptText: excerpts.join('\n\n'),
      sources: sources,
      followUp: false,
      fallback:
        'I found this in your assignment PDFs (' + (sources[0] || 'see the PDF list on the ' +
        'Cybersecurity page') + "), but I can't reach my AI system to answer it right now — " +
        'try again in a moment, or open the PDF from the Assignment PDFs list on the ' +
        'Cybersecurity page.'
    };
  }

  /**
   * Pick the real assignment-PDF text for a question.
   * Returns { excerptText, sources, followUp, fallback } or null.
   */
  async function pdfRetrieve(message) {
    const msg = normalize(message);
    const trimmed = String(message).trim().toLowerCase();
    const isShort = trimmed.split(/\s+/).length <= 8;
    const isFollowUp = FOLLOWUP_RE.test(trimmed) || (isShort && /^(why|how)\b/.test(trimmed));

    /* Admin questions (grades, deadlines) never use PDF context —
       the knowledge base answers them locally instead of guessing. */
    if (ADMIN_RE.test(msg)) { lastPdf = null; return null; }

    /* Follow-ups reuse the previous excerpts (conversation history in
       the Worker call keeps the actual back-and-forth context). */
    if (isFollowUp && lastPdf) {
      return {
        excerptText: lastPdf.excerptText,
        sources: lastPdf.sources,
        followUp: true,
        fallback: lastPdf.fallback
      };
    }

    const data = await ensurePdfData();
    if (!data) return null; // offline / not built — caller falls back to the KB

    const docs = data.docs;
    let selection = [];

    /* 1. A named assignment ("assignment 9.2") pulls that PDF's pages
          directly — the most reliable match. A named assignment with no
          PDF returns null so the knowledge base can give its honest gap. */
    const named = msg.match(/\bassignment\s*(\d+)(?:\.(\d+))?/);
    if (named) {
      const num = named[1];
      const sub = named[2] || null;
      const hits = docs.filter((d) => d.assignment === num && (!sub || d.subpart === sub));
      if (!hits.length) { lastPdf = null; return null; }
      for (const d of hits) {
        for (const p of d.pages) selection.push({ doc: d, page: p });
      }
    } else {
      /* 2. Otherwise rank every page of every PDF by keyword overlap. */
      const tokens = pdfTokens(msg);
      if (tokens.length < 2) { lastPdf = null; return null; }
      const scored = [];
      for (const d of docs) {
        for (const p of d.pages) {
          const s = scorePdfPage(tokens, p.text);
          if (s > 0) scored.push({ doc: d, page: p, score: s });
        }
      }
      scored.sort((a, b) => b.score - a.score);
      const top = scored.length ? scored[0].score : 0;
      const hits = scored.filter((h) => h.score >= 4 && h.score >= top / 2).slice(0, 3);
      if (!hits.length) { lastPdf = null; return null; }
      selection = hits;
    }

    lastPdf = buildPdfExcerpts(selection);
    return lastPdf;
  }

  /* Expose globally (used by script.js on every page). */
  window.kbResolve = kbResolve;
  window.kbAnswer = kbAnswer;
  window.pdfRetrieve = pdfRetrieve;
  /* Test hooks: inject docs without a fetch, or reset caches. */
  window.__pdfDebug = {
    setDocs: function (docs) { pdfData = { docs: docs || [] }; pdfPromise = null; },
    reset: function () { pdfData = null; pdfPromise = null; lastPdf = null; },
    getLast: function () { return lastPdf; }
  };
})();
