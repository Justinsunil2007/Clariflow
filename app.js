(() => {
  const SAMPLES = {
    website: "Build a modern website quickly",
    clinic:
      "Hi! We need a modern website for our local physiotherapy clinic as soon as possible. It should look clean and simple on mobile and desktop, with a homepage, services page, and an easy booking form so patients can request appointments. We also want a blog section we can update ourselves. Please make sure it loads quickly and connects to our existing clinic email. Let me know how fast you can get this done ASAP — we're hoping to launch before next month's community health fair.",
    uber:
      "Need an app like Uber for local pet grooming. It should be super modern, fast, and easy to use with live tracking and payments. Need it ASAP.",
    cafe:
      "Logo and branding for my cafe. Something warm, modern, and minimal."
  };

  const CATEGORY_MAP = {
    deliverable: "What to build",
    feature: "Features",
    timeline: "Timeline",
    budget: "Budget",
    responsibility: "Who does what",
    constraint: "Rules and limits",
    scope: "Size of the work",
    quality: "Other",
    integration: "Features"
  };

  const STORAGE_KEY = "clariflow:v1";
  const SCHEMA_VERSION = 1;
  const MAX_SAVE_BYTES = 300 * 1024;

  let introTimer = null;
  let saveTimer = null;
  let storageBlocked = false;
  let autosaveBlocked = false;
  let hasUnsavedEdits = false;
  let sizeNoticeShown = false;
  let originalText = "";
  let addedMessages = [];
  let currentResult = null;
  let prevFindings = [];
  let resolvedHistory = [];
  let editedBriefFields = {};
  let chosenOptions = {};
  let currentFilter = "all";
  let currentSearch = "";
  let blockersOnly = false;
  let currentTone = "friendly";
  let activeTab = "analysis";

  const pages = {
    intro: document.getElementById("page-intro"),
    input: document.getElementById("page-input"),
    output: document.getElementById("page-output")
  };

  const wordmarkSpans = document.querySelectorAll("#burst-wordmark span");
  const brandHome = document.getElementById("brand-home");
  const outputBrandHome = document.getElementById("output-brand-home");
  const requestInput = document.getElementById("client-request-input");
  const charCounter = document.getElementById("char-counter");
  const inputFeedback = document.getElementById("input-feedback");
  const btnAnalyze = document.getElementById("btn-analyze");
  const btnTrySample = document.getElementById("btn-try-sample");
  const btnHeroSample = document.getElementById("btn-hero-sample");
  const btnClearInput = document.getElementById("btn-clear-input");
  const sampleChips = document.querySelectorAll(".sample-chip");
  const transitionOverlay = document.getElementById("transition-overlay");
  const tSteps = document.querySelectorAll(".t-step");
  const verifiedBanner = document.getElementById("verified-banner");
  const deltaBanner = document.getElementById("delta-banner");
  const btnNewRequest = document.getElementById("btn-new-request");
  const tabBtns = document.querySelectorAll(".tab-btn");
  const outputSections = document.querySelectorAll(".output-section");
  const toastEl = document.getElementById("toast");

  // ==================== INTRO AUTO-ADVANCE ====================
  const scatterOffsets = [
    { sx: -34, sy: -26, sr: -18 }, { sx: -18, sy: 28, sr: 14 }, { sx: -10, sy: -30, sr: -10 },
    { sx: 6, sy: 24, sr: 12 }, { sx: 14, sy: -22, sr: -14 }, { sx: 22, sy: 26, sr: 16 },
    { sx: 30, sy: -24, sr: -12 }, { sx: 38, sy: 20, sr: 10 }, { sx: 44, sy: -18, sr: -16 }
  ];
  wordmarkSpans.forEach((span, i) => {
    const off = scatterOffsets[i % scatterOffsets.length];
    span.style.setProperty("--i", i);
    span.style.setProperty("--sx", `${off.sx}px`);
    span.style.setProperty("--sy", `${off.sy}px`);
    span.style.setProperty("--sr", `${off.sr}deg`);
  });

  function startIntroAutoAdvance() {
    clearTimeout(introTimer);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    introTimer = setTimeout(() => {
      if (pages.intro.classList.contains("active")) showPage("input");
    }, reduced ? 500 : 1800);
  }
  startIntroAutoAdvance();

  function showPage(name) {
    clearTimeout(introTimer);
    Object.values(pages).forEach((p) => p.classList.remove("active"));
    pages[name].classList.add("active");
    if (name === "input" && window.location.hash) {
      history.replaceState(null, "", window.location.pathname + window.location.search);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  brandHome.addEventListener("click", () => { showPage("intro"); startIntroAutoAdvance(); });
  outputBrandHome.addEventListener("click", () => showPage("input"));

  // ==================== INPUT PAGE ====================
  function updateCharCount() {
    const len = requestInput.value.length;
    charCounter.textContent = `${len} character${len === 1 ? "" : "s"}`;
    if (inputFeedback) inputFeedback.hidden = true;
  }

  function loadSample(key) {
    requestInput.value = SAMPLES[key] || SAMPLES.website;
    updateCharCount();
    requestInput.focus();
  }

  requestInput.addEventListener("input", updateCharCount);
  btnTrySample.addEventListener("click", () => loadSample("clinic"));
  btnHeroSample.addEventListener("click", () => {
    loadSample("website");
    document.getElementById("input-card-anchor").scrollIntoView({ behavior: "smooth" });
  });
  btnClearInput.addEventListener("click", () => { requestInput.value = ""; updateCharCount(); });
  sampleChips.forEach((chip) => chip.addEventListener("click", () => loadSample(chip.dataset.sample)));

  // ==================== ANALYZE ====================
  btnAnalyze.addEventListener("click", async () => {
    const text = requestInput.value;
    transitionOverlay.classList.add("active");
    tSteps.forEach((s) => s.classList.remove("done"));
    tSteps.forEach((step, idx) => setTimeout(() => step.classList.add("done"), 130 * (idx + 1)));

    const res = await window.Clariflow.analyzeConversationAsync(text, []);
    transitionOverlay.classList.remove("active");

    if (res.state === "no_request" || res.state === "error") {
      inputFeedback.textContent = `${res.message} Try one of the sample requests below.`;
      inputFeedback.hidden = false;
      requestInput.focus();
      return;
    }

    inputFeedback.hidden = true;
    autosaveBlocked = false;
    originalText = text;
    addedMessages = [];
    prevFindings = [];
    resolvedHistory = [];
    editedBriefFields = {};
    deltaBanner.hidden = true;

    currentResult = res;
    switchTab("analysis");
    renderResult(currentResult);
    showPage("output");
  });

  // ==================== ADD & RE-CHECK / REMOVE ====================
  document.getElementById("btn-update-brief").addEventListener("click", () => {
    const replyEl = document.getElementById("client-reply-input");
    const replyHint = document.getElementById("reply-hint");
    const reply = replyEl.value.trim();

    if (!reply) {
      replyHint.textContent = "Please paste a message before adding.";
      replyHint.hidden = false;
      return;
    }
    replyHint.hidden = true;
    prevFindings = currentResult ? currentResult.findings : [];
    addedMessages.push(reply);
    replyEl.value = "";
    rerunConversationAnalysis();
  });

  async function rerunConversationAnalysis() {
    const newRes = await window.Clariflow.analyzeConversationAsync(originalText, addedMessages);
    const prevUnresolved = prevFindings.filter((f) => f.status !== "confirmed");
    const newResolved = prevUnresolved.filter((pf) => !newRes.findings.some((nf) => nf.id === pf.id && nf.status !== "confirmed"));
    resolvedHistory = newResolved;

    const newCount = newRes.findings.filter((nf) => !prevFindings.some((pf) => pf.title === nf.title)).length;
    if (newCount > 0 || newResolved.length > 0) {
      deltaBanner.textContent = `+${newCount} new, ${newResolved.length} resolved`;
      deltaBanner.classList.remove("fade-out");
      deltaBanner.hidden = false;
      setTimeout(() => deltaBanner.classList.add("fade-out"), 3800);
      setTimeout(() => { deltaBanner.hidden = true; }, 4200);
    } else {
      deltaBanner.hidden = true;
    }

    currentResult = newRes;
    renderResult(currentResult);
  }

  // ==================== RENDER RESULT ====================
  function renderResult(res) {
    // Tab counts
    document.getElementById("tab-count-analysis").textContent = res.findings.length;
    document.getElementById("tab-count-brief").textContent = res.checklist.length;
    document.getElementById("tab-count-questions").textContent = res.questions.length;

    // Verified banner
    const isDebug = new URLSearchParams(window.location.search).get("debug") === "1";
    const engineTag = isDebug ? ` [Engine: ${res.mode === "AI" ? "AI" : "offline"}]` : "";
    if (res.verification.removed.length > 0) {
      verifiedBanner.classList.add("error");
      verifiedBanner.innerHTML = `<span>⚠ ${res.verification.removed.length} item(s) removed: unsupported quote${engineTag}</span>`;
    } else {
      verifiedBanner.classList.remove("error");
      verifiedBanner.innerHTML = `<span>✅ All quotes checked against the client's words${engineTag}</span>`;
    }

    // Left: Client's words (Original + Added blocks)
    renderMessageBlocks(res);

    // At a glance
    const pickVal = (f) => (f ? f.value || f.quote || f.title : null);
    const what =
      pickVal(
        res.findings.find(
          (f) => f.status === "confirmed" && (f.category === "deliverable" || f.ruleId === "deliverable-lexicon")
        )
      ) || "Not stated";
    const when =
      pickVal(
        res.findings.find(
          (f) =>
            f.status === "confirmed" &&
            (f.category === "timeline" || f.category === "deadline" || /date|deadline|timeline|completion/i.test(f.title))
        )
      ) || "Not stated";
    const budget =
      pickVal(
        res.findings.find(
          (f) => f.status === "confirmed" && (f.category === "budget" || /budget/i.test(f.title))
        )
      ) || "Not stated";
    const biggestRisk = res.risks[0]?.title || "None";

    document.getElementById("at-a-glance-card").innerHTML = `
      <div class="glance-row"><span class="glance-label">What they want built</span><span class="glance-value ${what === "Not stated" ? "muted" : ""}">${escapeHtml(what)}</span></div>
      <div class="glance-row"><span class="glance-label">When</span><span class="glance-value ${when === "Not stated" ? "muted" : ""}">${escapeHtml(when)}</span></div>
      <div class="glance-row"><span class="glance-label">Budget</span><span class="glance-value ${budget === "Not stated" ? "muted" : ""}">${escapeHtml(budget)}</span></div>
      <div class="glance-row"><span class="glance-label">Biggest risk</span><span class="glance-value">${escapeHtml(biggestRisk)}</span></div>
    `;

    // Summary line (only when > 40 words)
    const wordCount = res.original.trim().split(/\s+/).filter(Boolean).length;
    const cConf = res.findings.filter((f) => f.status === "confirmed").length;
    const cUnc = res.findings.filter((f) => f.status === "unclear").length;
    const cMiss = res.findings.filter((f) => f.status === "missing").length;
    const summaryRow = document.getElementById("summary-line-row");

    if (wordCount > 40) {
      summaryRow.hidden = false;
      summaryRow.innerHTML = `
        <span>Your request has ${wordCount} words. We found ${res.findings.length} points: ${cConf} confirmed, ${cUnc} unclear, ${cMiss} missing.</span>
        <button id="btn-see-top-q" class="btn-outline btn-sm" type="button">See the top questions</button>
      `;
      document.getElementById("btn-see-top-q").addEventListener("click", () => switchTab("questions"));
    } else {
      summaryRow.hidden = true;
    }

    // Filter counts
    document.getElementById("count-all").textContent = res.findings.length;
    document.getElementById("count-confirmed").textContent = cConf;
    document.getElementById("count-unclear").textContent = cUnc;
    document.getElementById("count-missing").textContent = cMiss;

    // Grouped findings
    renderGroupedFindings(res.findings);

    // Right: Risk preview
    document.getElementById("risk-list").innerHTML = res.risks.length
      ? res.risks.map((r) => `<li><strong>${escapeHtml(r.title)}</strong> — ${escapeHtml(r.reason)}</li>`).join("")
      : `<li><strong>Low rework risk</strong> — key details are stated.</li>`;

    // Right: Readiness card (ring gauge + status pill + 3-part counts strip)
    const scoreEl = document.getElementById("readiness-big");
    const arcEl = document.getElementById("readiness-ring-arc");
    const wordEl = document.getElementById("readiness-status-word");
    const score = res.readiness.score;
    const circumference = 238.76;

    scoreEl.textContent = `${score}`;
    if (arcEl) arcEl.style.strokeDashoffset = `${circumference - (score / 100) * circumference}`;

    if (score >= 70) {
      wordEl.innerHTML = `✓ Ready to start`;
      wordEl.style.background = "#d1fae5";
      wordEl.style.color = "#047857";
      if (arcEl) arcEl.style.stroke = "#10b981";
    } else if (score >= 40) {
      wordEl.innerHTML = `! Needs answers`;
      wordEl.style.background = "#fef3c7";
      wordEl.style.color = "#92400e";
      if (arcEl) arcEl.style.stroke = "#f59e0b";
    } else {
      wordEl.innerHTML = `⚠ Not ready`;
      wordEl.style.background = "#fee2e2";
      wordEl.style.color = "#b91c1c";
      if (arcEl) arcEl.style.stroke = "#ef4444";
    }

    document.getElementById("readiness-counts").innerHTML = `
      <div class="rc-part"><i class="dot-green"></i><span class="rc-num">${cConf}</span><span class="rc-lbl">Confirmed</span></div>
      <div class="rc-part"><i class="dot-amber"></i><span class="rc-num">${cUnc}</span><span class="rc-lbl">Unclear</span></div>
      <div class="rc-part"><i class="dot-red"></i><span class="rc-num">${cMiss}</span><span class="rc-lbl">Missing</span></div>
    `;

    // Brief & Checklist (preserve hand-edited fields)
    renderBrief(res.brief.sections);
    renderChecklist(res.checklist);
    renderQuestions(res.questions);
    saveSessionDebounced();
  }

  function renderMessageBlocks(res) {
    const container = document.getElementById("highlighted-request-body");
    const blocks = [{ label: "Original request", text: res.originalOnly ?? res.original, idx: -1 }];
    (res.addedMessages || []).forEach((txt, i) => blocks.push({ label: `Added message ${i + 1}`, text: txt, idx: i }));

    container.innerHTML = blocks
      .map((blk) => {
        const header =
          blk.idx === -1
            ? ""
            : `<div class="msg-chip"><span>${blk.label}</span> · <button class="btn-remove-msg" data-idx="${blk.idx}" type="button">Remove</button></div>`;
        return `<div class="msg-block">${header}<div class="msg-text">${highlightTextBlock(blk.text, res.findings)}</div></div>`;
      })
      .join("");

    container.querySelectorAll(".btn-remove-msg").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.idx);
        prevFindings = currentResult.findings;
        addedMessages.splice(idx, 1);
        rerunConversationAnalysis();
      });
    });

    container.querySelectorAll("[data-card-id]").forEach((el) => {
      el.addEventListener("click", () => {
        const card = document.querySelector(`.ev-card[data-card-id="${el.dataset.cardId}"]`);
        if (card) {
          card.classList.add("expanded", "highlight-active");
          card.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      });
    });
  }

  function highlightTextBlock(text, findings) {
    const spans = [];
    for (const f of findings) {
      if (!f.quote) continue;
      const idx = text.toLowerCase().indexOf(f.quote.toLowerCase());
      if (idx !== -1) spans.push({ start: idx, end: idx + f.quote.length, id: f.id, status: f.status });
    }
    spans.sort((a, b) => a.start - b.start);

    let html = "";
    let cursor = 0;
    for (const s of spans) {
      if (s.start < cursor) continue;
      html += escapeHtml(text.slice(cursor, s.start));
      const cls = s.status === "confirmed" ? "confirmed-phrase" : "vague-word";
      html += `<span class="${cls}" data-card-id="${escapeHtml(s.id)}">${escapeHtml(text.slice(s.start, s.end))}</span>`;
      cursor = s.end;
    }
    html += escapeHtml(text.slice(cursor));
    return html;
  }

  function renderGroupedFindings(findings) {
    const container = document.getElementById("grouped-findings");
    let list = findings.filter((f) => {
      if (currentFilter !== "all" && f.status !== currentFilter) return false;
      if (blockersOnly && f.priority !== "blocker") return false;
      if (currentSearch && !`${f.title} ${f.reason} ${f.quote || ""}`.toLowerCase().includes(currentSearch.toLowerCase())) return false;
      return true;
    });

    const mainList = list.filter((f) => f.priority !== "nice");
    const niceList = list.filter((f) => f.priority === "nice");

    const groups = {};
    for (const f of mainList) {
      const gName = CATEGORY_MAP[f.category] || "Other";
      if (!groups[gName]) groups[gName] = [];
      groups[gName].push(f);
    }

    let html = Object.entries(groups)
      .map(([gName, items]) => {
        const c = items.filter((i) => i.status === "confirmed").length;
        const u = items.filter((i) => i.status === "unclear").length;
        const m = items.filter((i) => i.status === "missing").length;
        const hasBlocker = items.some((i) => i.priority === "blocker" && i.status !== "confirmed");
        const onlyConfirmed = u === 0 && m === 0;
        const collapsed = !hasBlocker && onlyConfirmed ? "collapsed" : "";

        const visibleItems = items.slice(0, 6);
        const extraCount = items.length - visibleItems.length;

        return `
          <div class="cat-group ${collapsed}">
            <button class="cat-group-header" type="button">
              <span>${escapeHtml(gName)}</span>
              <span class="cat-group-right">
                <span>(${items.length})</span>
                <svg class="cat-chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="m6 9 6 6 6-6"/></svg>
              </span>
            </button>
            <div class="cat-group-body">
              ${visibleItems.map(renderCompactCard).join("")}
              ${extraCount > 0 ? `<button class="btn-outline btn-sm btn-show-more" type="button">Show ${extraCount} more</button>` : ""}
            </div>
          </div>
        `;
      })
      .join("");

    if (niceList.length > 0) {
      html += `
        <div class="cat-group collapsed">
          <button class="cat-group-header" type="button"><span>Show nice-to-know (${niceList.length})</span></button>
          <div class="cat-group-body">${niceList.map(renderCompactCard).join("")}</div>
        </div>
      `;
    }

    if (resolvedHistory.length > 0) {
      html += `
        <div class="cat-group collapsed">
          <button class="cat-group-header" type="button"><span>Resolved (${resolvedHistory.length})</span></button>
          <div class="cat-group-body">${resolvedHistory.map(renderCompactCard).join("")}</div>
        </div>
      `;
    }

    container.innerHTML = html || `<p class="panel-helper">No findings match the current filter.</p>`;

    container.querySelectorAll(".cat-group-header").forEach((hdr) => {
      hdr.addEventListener("click", () => hdr.parentElement.classList.toggle("collapsed"));
    });

    container.querySelectorAll(".ev-card").forEach((cardEl) => {
      cardEl.addEventListener("click", (e) => {
        if (e.target.closest(".t-chip")) return;
        cardEl.classList.toggle("expanded");
        const phrase = document.querySelector(`#highlighted-request-body [data-card-id="${cardEl.dataset.cardId}"]`);
        if (phrase) {
          phrase.classList.remove("pulse-highlight");
          void phrase.offsetWidth;
          phrase.classList.add("pulse-highlight");
          phrase.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      });
    });

    container.querySelectorAll(".t-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        chip.parentElement.querySelectorAll(".t-chip").forEach((c) => c.classList.remove("selected"));
        chip.classList.add("selected");
        showToast(`Selected "${chip.textContent}"`);
      });
    });
  }

  function renderCompactCard(f) {
    const badgeLabel = f.status === "confirmed" ? "✓ Confirmed" : f.status === "unclear" ? "? Unclear" : "! Missing";
    const addedTag = f.source === "added" ? `<span class="added-tag">From added message</span>` : "";
    const quoteHtml = f.quote ? `<div class="ev-quote">"${escapeHtml(f.quote)}"${f.secondQuote ? ` vs "${escapeHtml(f.secondQuote)}"` : ""}</div>` : "";
    const chipsHtml =
      f.options && f.options.length
        ? `<div class="translator-box"><span class="translator-label">Pick what the client means:</span><div class="translator-chips">${f.options
            .map((ch) => `<button class="t-chip" type="button">${escapeHtml(ch)}</button>`)
            .join("")}</div></div>`
        : "";
    return `
      <div class="ev-card ${f.status}" data-card-id="${escapeHtml(f.id)}">
        <div class="ev-card-top">
          <span class="ev-badge ${f.status}">${badgeLabel}</span>
          ${addedTag}
        </div>
        <h4>${escapeHtml(f.title)}</h4>
        <p class="ev-desc ev-desc-clamp">${escapeHtml(f.reason)}</p>
        <div class="ev-expandable">${quoteHtml}${chipsHtml}</div>
      </div>
    `;
  }

  function renderBrief(sections) {
    const briefFields = document.getElementById("brief-fields");
    briefFields.innerHTML = Object.entries(sections)
      .filter(([, val]) => val && val.trim() !== "")
      .map(([label, val]) => {
        const displayVal = editedBriefFields[label] !== undefined ? editedBriefFields[label] : val;
        return `<div class="brief-field"><label>${escapeHtml(label)}</label><textarea data-label="${escapeHtml(label)}" rows="2">${escapeHtml(displayVal)}</textarea></div>`;
      })
      .join("");
    briefFields.querySelectorAll("textarea").forEach((ta) => {
      ta.classList.toggle("is-unresolved", /to be confirmed/i.test(ta.value));
      ta.addEventListener("input", () => {
        editedBriefFields[ta.dataset.label] = ta.value;
        ta.classList.toggle("is-unresolved", /to be confirmed/i.test(ta.value));
        autoGrow(ta);
        saveSessionDebounced();
      });
    });
    autoGrowAllBriefFields();
  }

  function autoGrowAllBriefFields() {
    requestAnimationFrame(() => {
      document.querySelectorAll("#brief-fields textarea").forEach(autoGrow);
    });
  }

  window.addEventListener("resize", autoGrowAllBriefFields);

  function renderChecklist(items) {
    const container = document.getElementById("checklist-items");
    const confirmedItems = items.filter((i) => i.status === "confirmed");
    const updateProgress = () => {
      const done = confirmedItems.filter((i) => i.checked).length;
      document.getElementById("checklist-progress").textContent = `Confirmed ${done} of ${items.length}`;
    };
    updateProgress();

    container.innerHTML = items
      .map((item, idx) =>
        item.status === "confirmed"
          ? `<label class="chk-item"><input type="checkbox" data-idx="${idx}" ${item.checked ? "checked" : ""} /><div><div class="chk-title">${escapeHtml(item.label)}</div><span class="chk-tag confirmed">Confirmed</span></div></label>`
          : `<div class="chk-item unresolved"><span class="chk-ask-badge">Ask client</span><div><div class="chk-title">${escapeHtml(item.label)}</div></div></div>`
      )
      .join("");

    container.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
      cb.addEventListener("change", (e) => {
        items[e.target.dataset.idx].checked = e.target.checked;
        updateProgress();
        saveSessionDebounced();
      });
    });
  }

  function renderQuestions(questions) {
    const top5 = questions.slice(0, 5);
    const more = questions.slice(5);
    const qText = (q) => (currentTone === "friendly" ? q.friendly : q.formal);

    document.getElementById("questions-container").innerHTML = `
      <h4 style="margin-bottom:8px;color:var(--navy);">Ask these first</h4>
      <div class="q-list" style="margin-bottom:16px;">${top5.map((q) => `<textarea class="q-card q-top5" rows="2">${escapeHtml(qText(q))}</textarea>`).join("")}</div>
      ${
        more.length
          ? `<div class="cat-group collapsed">
               <button class="cat-group-header" type="button"><span>More questions (${more.length})</span></button>
               <div class="cat-group-body"><div class="q-list">${more.map((q) => `<textarea class="q-card" rows="2">${escapeHtml(qText(q))}</textarea>`).join("")}</div></div>
             </div>`
          : ""
      }
    `;

    document.querySelectorAll("#questions-container .cat-group-header").forEach((hdr) => {
      hdr.addEventListener("click", () => hdr.parentElement.classList.toggle("collapsed"));
    });
  }

  function switchTab(tab) {
    activeTab = tab;
    tabBtns.forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
    outputSections.forEach((sec) => sec.classList.toggle("hidden", sec.dataset.section !== tab));
    if (pages.output.classList.contains("active")) {
      history.replaceState(null, "", `#${tab}`);
    }
    if (tab === "brief") autoGrowAllBriefFields();
    if (currentResult) saveSessionDebounced();
  }

  tabBtns.forEach((btn) => btn.addEventListener("click", () => switchTab(btn.dataset.tab)));
  document.getElementById("btn-go-top-questions").addEventListener("click", () => switchTab("questions"));

  document.getElementById("filter-pills").addEventListener("click", (e) => {
    const btn = e.target.closest(".filter-pill");
    if (!btn) return;
    document.querySelectorAll(".filter-pill").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    currentFilter = btn.dataset.filter;
    if (currentResult) renderGroupedFindings(currentResult.findings);
  });

  let searchTimer = null;
  document.getElementById("search-findings").addEventListener("input", (e) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      currentSearch = e.target.value;
      if (currentResult) renderGroupedFindings(currentResult.findings);
    }, 150);
  });

  document.getElementById("toggle-blockers").addEventListener("change", (e) => {
    blockersOnly = e.target.checked;
    if (currentResult) renderGroupedFindings(currentResult.findings);
  });

  let allExpanded = false;
  document.getElementById("btn-expand-all").addEventListener("click", (e) => {
    allExpanded = !allExpanded;
    e.target.textContent = allExpanded ? "Collapse all" : "Expand all";
    document.querySelectorAll("#grouped-findings .cat-group").forEach((g) => g.classList.toggle("collapsed", !allExpanded));
  });

  document.querySelectorAll(".tone-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tone-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      currentTone = btn.dataset.tone;
      if (currentResult) renderQuestions(currentResult.questions);
    });
  });

  function resetApp(showMsg = false) {
    clearTimeout(saveTimer);
    autosaveBlocked = true;
    hasUnsavedEdits = false;
    originalText = "";
    addedMessages = [];
    currentResult = null;
    prevFindings = [];
    resolvedHistory = [];
    editedBriefFields = {};
    chosenOptions = {};
    currentFilter = "all";
    currentSearch = "";
    blockersOnly = false;
    requestInput.value = "";
    updateCharCount();
    const replyEl = document.getElementById("client-reply-input");
    if (replyEl) replyEl.value = "";
    const searchEl = document.getElementById("search-findings");
    if (searchEl) searchEl.value = "";
    const blockersEl = document.getElementById("toggle-blockers");
    if (blockersEl) blockersEl.checked = false;
    const rc = document.getElementById("resume-card");
    if (rc) rc.hidden = true;
    try { localStorage.removeItem(STORAGE_KEY); } catch { storageBlocked = true; }
    switchTab("analysis");
    history.replaceState(null, "", window.location.pathname + window.location.search);
    window.scrollTo({ top: 0, behavior: "smooth" });
    if (showMsg) showToast("Saved data cleared");
  }

  function clearSavedData(showMsg = true) {
    resetApp(showMsg);
  }

  function saveSessionDebounced() {
    hasUnsavedEdits = true;
    const statusEl = document.getElementById("save-status");
    if (statusEl && !storageBlocked) statusEl.textContent = "Saving...";
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      if (!currentResult || autosaveBlocked) return;
      try {
        const payload = JSON.stringify({
          version: SCHEMA_VERSION,
          lastSaved: Date.now(),
          originalText,
          addedMessages,
          result: currentResult,
          editedBriefFields,
          chosenOptions,
          tone: currentTone,
          activeTab
        });
        if (payload.length > MAX_SAVE_BYTES) {
          if (!sizeNoticeShown) {
            sizeNoticeShown = true;
            showToast("Too big to save on this device. Copy your brief before you leave.");
          }
          if (statusEl) statusEl.textContent = "";
          return;
        }
        localStorage.setItem(STORAGE_KEY, payload);
        hasUnsavedEdits = false;
        if (statusEl) statusEl.textContent = "Saved on this device ✓";
      } catch {
        storageBlocked = true;
        if (statusEl) statusEl.textContent = "Saving off";
        showToast("Saving is turned off in your browser. Copy your brief before you leave.");
      }
    }, 500);
  }

  function loadSavedSession() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const data = JSON.parse(raw);
      if (!data || data.version !== SCHEMA_VERSION || !data.result) {
        localStorage.removeItem(STORAGE_KEY);
        return null;
      }
      // Re-run quote check on restore
      const combined = data.addedMessages?.length
        ? `${data.originalText}\n\n${data.addedMessages.join("\n\n")}`
        : data.originalText;
      data.result.findings = (data.result.findings || []).filter(
        (f) => f.status === "missing" || window.Clariflow.verifyQuote(f.quote, combined)
      );
      return data;
    } catch {
      try { localStorage.removeItem(STORAGE_KEY); } catch { storageBlocked = true; }
      return null;
    }
  }

  function initResumeCard() {
    const saved = loadSavedSession();
    const rc = document.getElementById("resume-card");
    if (!saved || !rc) return;
    const mins = Math.max(1, Math.round((Date.now() - saved.lastSaved) / 60000));
    document.getElementById("resume-time").textContent = `(last saved ${mins} minute${mins === 1 ? "" : "s"} ago)`;
    rc.hidden = false;

    document.getElementById("btn-resume-continue").onclick = () => {
      originalText = saved.originalText || "";
      addedMessages = saved.addedMessages || [];
      currentResult = saved.result;
      editedBriefFields = saved.editedBriefFields || {};
      chosenOptions = saved.chosenOptions || {};
      currentTone = saved.tone || "friendly";
      activeTab = saved.activeTab || "analysis";
      switchTab(activeTab);
      renderResult(currentResult);
      showPage("output");
      const statusEl = document.getElementById("save-status");
      if (statusEl) statusEl.textContent = "Saved on this device ✓";
    };

    document.getElementById("btn-resume-fresh").onclick = () => clearSavedData(true);
  }

  initResumeCard();

  window.addEventListener("storage", (e) => {
    if (e.key === STORAGE_KEY && e.newValue) initResumeCard();
  });

  window.addEventListener("beforeunload", (e) => {
    if (storageBlocked && hasUnsavedEdits) {
      e.preventDefault();
      e.returnValue = "";
    }
  });

  document.getElementById("btn-clear-saved-footer")?.addEventListener("click", () => clearSavedData(true));
  document.getElementById("btn-clear-saved-output")?.addEventListener("click", () => clearSavedData(true));

  btnNewRequest.addEventListener("click", () => {
    if (currentResult && !confirm("Start a new request? Your current one will be removed from this device.")) return;
    clearSavedData(false);
    showPage("input");
  });

  function downloadBlob(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  document.getElementById("btn-download-md")?.addEventListener("click", () => {
    const fields = Array.from(document.querySelectorAll("#brief-fields .brief-field"))
      .map((f) => `## ${f.querySelector("label").textContent}\n${f.querySelector("textarea").value}`)
      .join("\n\n");
    const chk = Array.from(document.querySelectorAll(".chk-title"))
      .map((el) => `- [ ] ${el.textContent}`)
      .join("\n");
    const qs = Array.from(document.querySelectorAll(".q-card"))
      .map((el, i) => `${i + 1}. ${el.value}`)
      .join("\n");
    downloadBlob("clariflow-brief.md", `# Project Brief\n\n${fields}\n\n## Checklist\n${chk}\n\n## Questions\n${qs}`, "text/markdown");
    showToast("Downloaded clariflow-brief.md");
  });

  document.getElementById("btn-download-txt")?.addEventListener("click", () => {
    const fields = Array.from(document.querySelectorAll("#brief-fields .brief-field"))
      .map((f) => `${f.querySelector("label").textContent}:\n${f.querySelector("textarea").value}`)
      .join("\n\n");
    downloadBlob("clariflow-brief.txt", `PROJECT BRIEF\n\n${fields}`, "text/plain");
    showToast("Downloaded clariflow-brief.txt");
  });

  document.getElementById("btn-copy-brief").addEventListener("click", () => {
    const fields = Array.from(document.querySelectorAll("#brief-fields .brief-field"));
    navigator.clipboard?.writeText(fields.map((f) => `${f.querySelector("label").textContent}:\n${f.querySelector("textarea").value}`).join("\n\n"));
    showToast("Copied Brief");
  });
  document.getElementById("btn-copy-md").addEventListener("click", () => {
    const fields = Array.from(document.querySelectorAll("#brief-fields .brief-field"));
    navigator.clipboard?.writeText("# Project Brief\n\n" + fields.map((f) => `## ${f.querySelector("label").textContent}\n${f.querySelector("textarea").value}`).join("\n\n"));
    showToast("Copied Markdown");
  });
  document.getElementById("btn-copy-email").addEventListener("click", () => {
    const fields = Array.from(document.querySelectorAll("#brief-fields .brief-field"));
    const body = fields.map((f) => `${f.querySelector("label").textContent}:\n${f.querySelector("textarea").value}`).join("\n\n");
    navigator.clipboard?.writeText(`Subject: Project Brief Confirmation\n\nHi,\n\nHere is a summary of what we confirmed:\n\n${body}\n\nBest regards,`);
    showToast("Copied Email");
  });
  document.getElementById("btn-copy-checklist").addEventListener("click", () => {
    const items = Array.from(document.querySelectorAll(".chk-title")).map((el) => `- [ ] ${el.textContent}`).join("\n");
    navigator.clipboard?.writeText(items);
    showToast("Copied Checklist");
  });
  document.getElementById("btn-copy-top5").addEventListener("click", () => {
    const text = Array.from(document.querySelectorAll(".q-top5")).map((el, i) => `${i + 1}. ${el.value}`).join("\n");
    navigator.clipboard?.writeText(text);
    showToast("Copied Top 5 Questions");
  });
  document.getElementById("btn-copy-questions").addEventListener("click", () => {
    const text = Array.from(document.querySelectorAll(".q-card")).map((el, i) => `${i + 1}. ${el.value}`).join("\n");
    navigator.clipboard?.writeText(text);
    showToast("Copied All Questions");
  });

  function autoGrow(el) {
    el.style.height = "auto";
    el.style.height = el.scrollHeight + "px";
  }

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    setTimeout(() => toastEl.classList.remove("show"), 2400);
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  }
})();
