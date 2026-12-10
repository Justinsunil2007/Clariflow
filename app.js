(() => {
  // ==================== STATE & SAMPLES ====================
  const SAMPLES = {
    website:
      "Hey! Can you help us build a modern website quickly? We want something simple that looks great, works on mobile, and includes a working contact form. Hoping to launch next month, ASAP!",
    clinic:
      "Hi! We need a modern website for our local physiotherapy clinic as soon as possible. It should look clean and simple on mobile and desktop, with a homepage, services page, and an easy booking form so patients can request appointments. We also want a blog section we can update ourselves. Please make sure it loads quickly and connects to our existing clinic email. Let me know how fast you can get this done ASAP — we're hoping to launch before next month's community health fair.",
    uber:
      "We need an app like Uber for local pet grooming. It should be super modern, fast, and easy to use with live tracking and payments. Need it ASAP.",
    cafe:
      "Looking for a logo and branding for my new neighborhood cafe. Something warm, modern, and minimal. Also maybe a simple 1-page website if budget allows."
  };

  let currentRequest = SAMPLES.clinic;
  let currentFilter = 'all';
  let currentTone = 'friendly';
  let currentAnalysis = null;

  // ==================== DOM ELEMENTS ====================
  const pages = {
    intro: document.getElementById('page-intro'),
    input: document.getElementById('page-input'),
    output: document.getElementById('page-output')
  };

  const wordmarkSpans = document.querySelectorAll('#burst-wordmark span');
  const btnContinue = document.getElementById('btn-continue');
  const btnSkipIntro = document.getElementById('btn-skip-intro');
  const brandHome = document.getElementById('brand-home');
  const outputBrandHome = document.getElementById('output-brand-home');

  const requestInput = document.getElementById('client-request-input');
  const charCounter = document.getElementById('char-counter');
  const btnAnalyze = document.getElementById('btn-analyze');
  const btnTrySample = document.getElementById('btn-try-sample');
  const btnHeroSample = document.getElementById('btn-hero-sample');
  const btnClearInput = document.getElementById('btn-clear-input');
  const btnFocusInput = document.getElementById('btn-focus-input');
  const btnScrollReview = document.getElementById('btn-scroll-review');
  const sampleChips = document.querySelectorAll('.sample-chip');

  const transitionOverlay = document.getElementById('transition-overlay');
  const tSteps = document.querySelectorAll('.t-step');

  const btnNewRequest = document.getElementById('btn-new-request');
  const btnToggleFullReq = document.getElementById('btn-toggle-full-req');
  const outputReqPreview = document.getElementById('output-request-preview');
  const tabBtns = document.querySelectorAll('.tab-btn');
  const outputSections = document.querySelectorAll('.output-section');

  const toastEl = document.getElementById('toast');

  // ==================== INIT BURST ANIMATION ====================
  const scatterOffsets = [
    { sx: -34, sy: -26, sr: -18 },
    { sx: -18, sy: 28, sr: 14 },
    { sx: -10, sy: -30, sr: -10 },
    { sx: 6, sy: 24, sr: 12 },
    { sx: 14, sy: -22, sr: -14 },
    { sx: 22, sy: 26, sr: 16 },
    { sx: 30, sy: -24, sr: -12 },
    { sx: 38, sy: 20, sr: 10 },
    { sx: 44, sy: -18, sr: -16 }
  ];

  wordmarkSpans.forEach((span, i) => {
    const off = scatterOffsets[i % scatterOffsets.length];
    span.style.setProperty('--i', i);
    span.style.setProperty('--sx', `${off.sx}px`);
    span.style.setProperty('--sy', `${off.sy}px`);
    span.style.setProperty('--sr', `${off.sr}deg`);
  });

  // ==================== NAVIGATION ====================
  function showPage(name) {
    Object.values(pages).forEach((p) => p.classList.remove('active'));
    pages[name].classList.add('active');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  btnContinue.addEventListener('click', () => showPage('input'));
  btnSkipIntro.addEventListener('click', () => showPage('input'));
  brandHome.addEventListener('click', () => showPage('intro'));
  outputBrandHome.addEventListener('click', () => showPage('intro'));

  // ==================== INPUT PAGE LOGIC ====================
  function updateCharCount() {
    const len = requestInput.value.length;
    charCounter.textContent = `${len} character${len === 1 ? '' : 's'}`;
  }

  function loadSample(key) {
    requestInput.value = SAMPLES[key] || SAMPLES.clinic;
    updateCharCount();
    requestInput.focus();
  }

  requestInput.addEventListener('input', updateCharCount);
  btnTrySample.addEventListener('click', () => loadSample('clinic'));
  btnHeroSample.addEventListener('click', () => {
    loadSample('website');
    document.getElementById('input-card-anchor').scrollIntoView({ behavior: 'smooth' });
  });
  btnClearInput.addEventListener('click', () => {
    requestInput.value = '';
    updateCharCount();
  });
  btnFocusInput.addEventListener('click', () => {
    document.getElementById('input-card-anchor').scrollIntoView({ behavior: 'smooth' });
    setTimeout(() => requestInput.focus(), 300);
  });
  btnScrollReview.addEventListener('click', () => {
    document.getElementById('input-card-anchor').scrollIntoView({ behavior: 'smooth' });
    setTimeout(() => requestInput.focus(), 300);
  });

  sampleChips.forEach((chip) => {
    chip.addEventListener('click', () => loadSample(chip.dataset.sample));
  });

  // ==================== TRANSITION & ANALYSIS ====================
  btnAnalyze.addEventListener('click', () => {
    const text = requestInput.value.trim();
    if (!text) {
      showToast('Please paste a client request or click a sample first.');
      requestInput.focus();
      return;
    }
    currentRequest = text;
    runTransitionAndAnalyze(text);
  });

  function runTransitionAndAnalyze(text) {
    transitionOverlay.classList.add('active');
    tSteps.forEach((s) => s.classList.remove('done'));

    tSteps.forEach((step, idx) => {
      setTimeout(() => {
        step.classList.add('done');
      }, 220 * (idx + 1));
    });

    setTimeout(() => {
      currentAnalysis = analyzeRequest(text);
      renderOutput(currentAnalysis);
      transitionOverlay.classList.remove('active');
      showPage('output');
    }, 1350);
  }

  // ==================== LIGHTWEIGHT CLIENT-SIDE ANALYZER ====================
  function analyzeRequest(text) {
    const lower = text.toLowerCase();
    const vagueWords = ['modern', 'quickly', 'simple', 'asap', 'fast', 'easy', 'great', 'clean', 'super'];
    const foundVague = vagueWords.filter((w) => lower.includes(w));

    const cards = [];
    // Confirmed
    if (lower.includes('website') || lower.includes('app') || lower.includes('logo')) {
      const deliverable = lower.includes('app') ? 'Mobile/Web Application' : lower.includes('logo') ? 'Logo & Brand Identity' : 'Website';
      cards.push({
        id: 'c1',
        type: 'confirmed',
        title: `Deliverable: ${deliverable}`,
        quote: extractSnippet(text, ['website', 'app', 'logo']),
        desc: 'Core deliverable is explicitly stated in the client request.'
      });
    }
    if (lower.includes('mobile') || lower.includes('desktop')) {
      cards.push({
        id: 'c2',
        type: 'confirmed',
        title: 'Responsive mobile & desktop support',
        quote: extractSnippet(text, ['mobile', 'desktop']),
        desc: 'Device compatibility requirement is explicitly mentioned.'
      });
    }
    if (lower.includes('contact form') || lower.includes('booking form')) {
      const formType = lower.includes('booking') ? 'Appointment booking form' : 'Contact form';
      cards.push({
        id: 'c3',
        type: 'confirmed',
        title: `Feature: ${formType}`,
        quote: extractSnippet(text, ['booking form', 'contact form']),
        desc: 'Interactive form submission is explicitly requested.'
      });
    }

    // Unclear
    if (lower.includes('modern') || lower.includes('simple') || lower.includes('clean')) {
      cards.push({
        id: 'u1',
        type: 'unclear',
        title: `'modern' / 'simple' visual style is subjective`,
        quote: extractSnippet(text, ['modern', 'simple', 'clean']),
        desc: 'Visual direction is not defined. Pick a concrete direction to confirm with the client:',
        chips: ['Clean & minimal', 'Bold & animated', 'Match competitor sites']
      });
    }
    if (lower.includes('quickly') || lower.includes('asap') || lower.includes('fast') || lower.includes('next month')) {
      cards.push({
        id: 'u2',
        type: 'unclear',
        title: `'quickly' / 'ASAP' has no exact deadline`,
        quote: extractSnippet(text, ['quickly', 'asap', 'fast', 'next month']),
        desc: 'No calendar launch date or review milestones are specified.',
        chips: ['1 week', '2 weeks', '1 month', 'Specific date']
      });
    }

    // Missing
    cards.push(
      {
        id: 'm1',
        type: 'missing',
        title: 'Number of pages & sitemap',
        quote: null,
        desc: 'Could be a 1-page launch site or a multi-page site.'
      },
      {
        id: 'm2',
        type: 'missing',
        title: 'Who provides the content & photos',
        quote: null,
        desc: 'Unclear whether the client supplies final copy/assets or expects copywriting.'
      },
      {
        id: 'm3',
        type: 'missing',
        title: 'Budget range or engagement model',
        quote: null,
        desc: 'No budget range or pricing expectation is stated.'
      },
      {
        id: 'm4',
        type: 'missing',
        title: 'Definition of done & hosting handoff',
        quote: null,
        desc: 'No mention of hosting setup, domain connection, or launch sign-off criteria.'
      }
    );

    const confirmedCount = cards.filter((c) => c.type === 'confirmed').length;
    const missingCount = cards.filter((c) => c.type === 'missing').length;
    const readiness = Math.min(88, Math.max(24, Math.round((confirmedCount / (cards.length)) * 100) + 12));

    return {
      text,
      foundVague,
      cards,
      readiness,
      gaps: missingCount + cards.filter((c) => c.type === 'unclear').length,
      checklist: [
        { label: 'Core deliverable structure & layout', status: 'confirmed', checked: false },
        { label: 'Responsive mobile & desktop QA', status: 'confirmed', checked: false },
        { label: 'Primary form / interactive flow', status: 'confirmed', checked: false },
        { label: 'Visual brand guidelines & photography (To be confirmed)', status: 'unresolved', checked: false },
        { label: 'Exact launch deadline & hosting setup (To be confirmed)', status: 'unresolved', checked: false }
      ]
    };
  }

  function extractSnippet(text, keywords) {
    const sentences = text.split(/(?<=[.!?])\s+/);
    for (const kw of keywords) {
      const match = sentences.find((s) => s.toLowerCase().includes(kw));
      if (match) return match.trim();
    }
    return text.slice(0, 90) + (text.length > 90 ? '…' : '');
  }

  // ==================== RENDER OUTPUT PAGE ====================
  function renderOutput(data) {
    // Readiness & Preview
    document.getElementById('readiness-text').textContent = `Readiness: ${data.readiness}/100 · ${data.gaps} gaps to resolve`;
    const gauge = document.getElementById('readiness-gauge');
    gauge.style.background = data.readiness >= 70 ? '#10b981' : data.readiness >= 45 ? '#f59e0b' : '#ef4444';

    const shortReq = data.text.length > 110 ? data.text.slice(0, 110) + '…' : data.text;
    outputReqPreview.innerHTML = `<strong>Your request:</strong> "${escapeHtml(shortReq)}"`;
    let expanded = false;
    btnToggleFullReq.onclick = () => {
      expanded = !expanded;
      outputReqPreview.innerHTML = `<strong>Your request:</strong> "${escapeHtml(expanded ? data.text : shortReq)}"`;
      btnToggleFullReq.textContent = expanded ? 'Collapse ⌃' : 'Expand ⌄';
    };

    // Highlighted Original Request
    let highlighted = escapeHtml(data.text);
    data.foundVague.forEach((word) => {
      const regex = new RegExp(`\\b(${word})\\b`, 'gi');
      highlighted = highlighted.replace(regex, `<span class="vague-word" title="Vague expression: click to review">$1</span>`);
    });
    ['website', 'booking form', 'contact form', 'mobile', 'desktop'].forEach((phrase) => {
      const regex = new RegExp(`(${phrase})`, 'gi');
      highlighted = highlighted.replace(regex, `<span class="confirmed-phrase">$1</span>`);
    });
    document.getElementById('highlighted-request-body').innerHTML = highlighted;

    // Counts
    const cConf = data.cards.filter((c) => c.type === 'confirmed').length;
    const cUnc = data.cards.filter((c) => c.type === 'unclear').length;
    const cMiss = data.cards.filter((c) => c.type === 'missing').length;
    document.getElementById('count-all').textContent = data.cards.length;
    document.getElementById('count-confirmed').textContent = cConf;
    document.getElementById('count-unclear').textContent = cUnc;
    document.getElementById('count-missing').textContent = cMiss;

    renderEvidenceCards(data.cards);

    // Risk Preview
    const riskList = document.getElementById('risk-list');
    riskList.innerHTML = `
      <li><strong>Page count unknown</strong> — building 1 page vs. 5 pages changes scope 3×.</li>
      <li><strong>"Modern" is undefined</strong> — high risk of visual direction mismatch.</li>
      <li><strong>Content owner missing</strong> — waiting on copy often stalls launch.</li>
    `;

    // Categories
    document.getElementById('categories-grid').innerHTML = `
      <div class="cat-card"><h5>Deliverables</h5><ul><li>Core deliverable from client request</li><li>Pages & navigation: <em>To be confirmed</em></li></ul></div>
      <div class="cat-card"><h5>Features</h5><ul><li>Requested form / interactive flow</li><li>Additional integrations: <em>To be confirmed</em></li></ul></div>
      <div class="cat-card"><h5>Constraints</h5><ul><li>Mobile & desktop responsiveness</li><li>Visual style & budget: <em>To be confirmed</em></li></ul></div>
      <div class="cat-card"><h5>Timeline & Dates</h5><ul><li>Target window mentioned</li><li>Exact launch deadline: <em>To be confirmed</em></li></ul></div>
      <div class="cat-card"><h5>Responsibilities</h5><ul><li>Copywriting & brand assets: <em>To be confirmed</em></li><li>Hosting & domain setup: <em>To be confirmed</em></li></ul></div>
    `;

    // Project Brief
    document.getElementById('brief-fields').innerHTML = `
      <div class="brief-field"><label>Project Overview</label><textarea rows="2">Build the requested digital product based on client message: "${data.text.slice(0, 120)}..."</textarea></div>
      <div class="brief-field"><label>Confirmed Deliverables</label><textarea rows="2">- Core deliverable as stated\n- Responsive mobile & desktop support</textarea></div>
      <div class="brief-field"><label>Constraints & Visual Direction</label><textarea rows="2">Visual style ("modern", "simple"): To be confirmed\nBudget range: To be confirmed</textarea></div>
      <div class="brief-field"><label>Timeline & Definition of Done</label><textarea rows="2">Exact launch deadline: To be confirmed\nLaunch sign-off & hosting handoff: To be confirmed</textarea></div>
    `;

    // Checklist
    renderChecklist(data.checklist);

    // Questions
    renderQuestions();
  }

  function renderEvidenceCards(cards) {
    const container = document.getElementById('evidence-cards');
    const filtered = currentFilter === 'all' ? cards : cards.filter((c) => c.type === currentFilter);

    container.innerHTML = filtered
      .map((card) => {
        const badgeLabel = card.type === 'confirmed' ? '✓ Confirmed' : card.type === 'unclear' ? '? Unclear' : '! Missing';
        const rightTag =
          card.type === 'missing'
            ? '<span class="ev-missing-note">Not mentioned — no quote fabricated</span>'
            : '<span class="ev-verified">✓ Verified in original</span>';
        const quoteHtml = card.quote ? `<div class="ev-quote">from the request: "${escapeHtml(card.quote)}"</div>` : '';
        const chipsHtml = card.chips
          ? `<div class="translator-box">
               <span class="translator-label">Vagueness Translator — pick what to confirm:</span>
               <div class="translator-chips">
                 ${card.chips.map((ch) => `<button class="t-chip" type="button">${ch}</button>`).join('')}
               </div>
             </div>`
          : '';
        return `
          <div class="ev-card ${card.type}">
            <div class="ev-card-top">
              <span class="ev-badge ${card.type}">${badgeLabel}</span>
              ${rightTag}
            </div>
            <h4>${escapeHtml(card.title)}</h4>
            ${quoteHtml}
            <p class="ev-desc">${escapeHtml(card.desc)}</p>
            ${chipsHtml}
          </div>
        `;
      })
      .join('');

    container.querySelectorAll('.t-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        chip.parentElement.querySelectorAll('.t-chip').forEach((c) => c.classList.remove('selected'));
        chip.classList.add('selected');
        showToast(`Selected "${chip.textContent}" to confirm with client`);
      });
    });
  }

  function renderChecklist(items) {
    const container = document.getElementById('checklist-items');
    const updateProgress = () => {
      const done = items.filter((i) => i.checked).length;
      document.getElementById('checklist-progress').textContent = `${done} of ${items.length} completed`;
    };
    updateProgress();

    container.innerHTML = items
      .map(
        (item, idx) => `
        <label class="chk-item ${item.status === 'unresolved' ? 'unresolved' : ''}">
          <input type="checkbox" data-idx="${idx}" ${item.checked ? 'checked' : ''} />
          <div>
            <div class="chk-title">${escapeHtml(item.label)}</div>
            <span class="chk-tag ${item.status}">${item.status === 'confirmed' ? 'Confirmed deliverable' : 'Unresolved'}</span>
          </div>
        </label>
      `
      )
      .join('');

    container.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
      cb.addEventListener('change', (e) => {
        items[e.target.dataset.idx].checked = e.target.checked;
        updateProgress();
      });
    });
  }

  function renderQuestions() {
    const qData =
      currentTone === 'friendly'
        ? {
            blocker: [
              'What exact launch date are you aiming for so we can plan backwards?',
              'Do you have a target budget range in mind so I can recommend the right setup?'
            ],
            important: [
              'Will your team provide the text and photos, or would you like help preparing them?',
              'How many pages do you envision for the site (e.g., 1-page launch vs. multi-page)?'
            ],
            nice: ['Are there 2 or 3 websites whose look and feel you really like?']
          }
        : {
            blocker: [
              'Please confirm the exact target launch date and key review milestones.',
              'Please specify the approved budget range or engagement model for this scope.'
            ],
            important: [
              'Please confirm ownership of copywriting, photography, and brand assets.',
              'Please provide the required page count and navigation structure.'
            ],
            nice: ['Please share 2–3 reference websites that align with your visual direction.']
          };

    document.getElementById('questions-columns').innerHTML = `
      <div>
        <span class="q-col-badge blocker">Blocker</span>
        <p class="q-col-sub">Essential before work can safely begin</p>
        <div class="q-list">${qData.blocker.map((q) => `<textarea class="q-card" rows="3">${q}</textarea>`).join('')}</div>
      </div>
      <div>
        <span class="q-col-badge important">Important</span>
        <p class="q-col-sub">Significantly affects scope or implementation</p>
        <div class="q-list">${qData.important.map((q) => `<textarea class="q-card" rows="3">${q}</textarea>`).join('')}</div>
      </div>
      <div>
        <span class="q-col-badge nice">Nice-to-know</span>
        <p class="q-col-sub">Improves clarity without blocking start</p>
        <div class="q-list">${qData.nice.map((q) => `<textarea class="q-card" rows="3">${q}</textarea>`).join('')}</div>
      </div>
    `;
  }

  // ==================== OUTPUT INTERACTIONS ====================
  document.getElementById('filter-pills').addEventListener('click', (e) => {
    const btn = e.target.closest('.filter-pill');
    if (!btn) return;
    document.querySelectorAll('.filter-pill').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    currentFilter = btn.dataset.filter;
    if (currentAnalysis) renderEvidenceCards(currentAnalysis.cards);
  });

  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      tabBtns.forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      const tab = btn.dataset.tab;
      outputSections.forEach((sec) => {
        if (tab === 'all' || sec.dataset.section === tab) {
          sec.classList.remove('hidden');
        } else {
          sec.classList.add('hidden');
        }
      });
    });
  });

  document.querySelectorAll('.tone-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tone-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      currentTone = btn.dataset.tone;
      renderQuestions();
    });
  });

  document.getElementById('btn-update-brief').addEventListener('click', () => {
    const reply = document.getElementById('client-reply-input').value.trim();
    if (!reply) {
      showToast('Paste the client reply first.');
      return;
    }
    currentRequest += ' ' + reply;
    currentAnalysis = analyzeRequest(currentRequest);
    currentAnalysis.readiness = Math.min(95, currentAnalysis.readiness + 22);
    renderOutput(currentAnalysis);
    document.getElementById('client-reply-input').value = '';
    showToast('Brief updated with client reply!');
  });

  btnNewRequest.addEventListener('click', () => showPage('input'));

  // Copy buttons
  document.getElementById('btn-copy-brief').addEventListener('click', () => copyTextFrom('#brief-fields textarea', 'Project Brief copied!'));
  document.getElementById('btn-copy-md').addEventListener('click', () => copyTextFrom('#brief-fields textarea', 'Markdown Brief copied!'));
  document.getElementById('btn-copy-email').addEventListener('click', () => copyTextFrom('#brief-fields textarea', 'Email Brief copied!'));
  document.getElementById('btn-copy-checklist').addEventListener('click', () => {
    const items = Array.from(document.querySelectorAll('.chk-title')).map((el) => `- [ ] ${el.textContent}`).join('\n');
    navigator.clipboard?.writeText(items);
    showToast('Deliverables Checklist copied!');
  });
  document.getElementById('btn-copy-questions').addEventListener('click', () => copyTextFrom('.q-card', 'Client questions copied!'));

  function copyTextFrom(selector, msg) {
    const text = Array.from(document.querySelectorAll(selector)).map((el) => el.value).join('\n\n');
    navigator.clipboard?.writeText(text);
    showToast(msg);
  }

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    setTimeout(() => toastEl.classList.remove('show'), 2600);
  }

  function escapeHtml(str) {
    return str.replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }
})();
