(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.Clariflow = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const MAX_CHARS = 8000;

  function cleanValue(str) {
    return String(str || "").replace(/[.,;:!?]+$/g, "").trim();
  }

  function normalizeForVerify(str) {
    return String(str || "")
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/[\u2013\u2014]/g, "-")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
  }

  function verifyQuote(quote, original) {
    if (!quote || !original) return false;
    return normalizeForVerify(original).includes(normalizeForVerify(quote));
  }

  function computeOffsets(quote, original) {
    if (!quote || !original) return { start: -1, end: -1 };
    const idx = original.toLowerCase().indexOf(quote.toLowerCase());
    return idx !== -1 ? { start: idx, end: idx + quote.length } : { start: -1, end: -1 };
  }

  const DELIVERABLES = [
    { key: "online store", type: "store", synonyms: ["online store", "ecommerce", "e-commerce", "shopify store"] },
    { key: "saas", type: "saas", synonyms: ["saas"] },
    { key: "web app", type: "app", synonyms: ["web app", "webapp", "web application"] },
    { key: "mobile app", type: "app", synonyms: ["mobile app", "ios app", "android app"] },
    { key: "portal", type: "website", synonyms: ["customer portal", "logistics portal", "portal"] },
    { key: "website", type: "website", synonyms: ["website", "web site", "site", "landing page"] },
    { key: "app", type: "app", synonyms: ["app", "application"] },
    { key: "dashboard", type: "app", synonyms: ["dashboard", "admin panel"] },
    { key: "branding", type: "branding", synonyms: ["logo and branding", "branding", "logo"] }
  ];

  function hasRequestSignal(text) {
    if (!/[a-zA-Z]/.test(text)) return false;
    // Reject instructional/recipe/descriptive text
    if (/\b(you will need|step \d+|boil|simmer|tablespoon|teaspoon|ingredients|preheat)\b/i.test(text)) {
      return false;
    }
    const askRe = /\b(i need|we need|we want|we require|i'd like|looking for|can you|please|build|make|create|design|develop|fix|repair|wants?|needs?|would like|help)\b/i;
    const objRe = /\b(website|site|app|portal|platform|logo|store|dashboard|plumber|repair|fix|design|video|content|saas|product|system)\b/i;
    return askRe.test(text) && objRe.test(text);
  }

  function analyze(rawText) {
    try {
      let text = String(rawText || "");
      if (text.length > MAX_CHARS) text = text.slice(0, MAX_CHARS);

      if (!text.trim() || !hasRequestSignal(text)) {
        return {
          state: "no_request",
          status: "no_request",
          mode: "offline",
          project_type: "unknown",
          message: "I couldn't find a project request in this text.",
          original: text,
          findings: [],
          verification: { passed: true, removed: [] },
          readiness: { score: 0, gaps: 0 },
          brief: { sections: {} },
          checklist: [],
          questions: [],
          risks: []
        };
      }

      const rawFindings = [];
      let idCounter = 1;
      const nextId = (p) => `${p}-${idCounter++}`;
      let specificsCount = 0;
      let projectType = "unknown";
      let primaryDeliverable = null;

      // 1. Non-software service job (e.g. "fix my kitchen sink")
      const serviceM = text.match(/\b(?:fix|repair|install|paint|clean)\s+(?:my|the|our)\s+[a-z\s]{3,25}/i);
      if (serviceM && /\b(plumber|electrician|carpenter|sink|pipe|ac|roof)\b/i.test(text)) {
        projectType = "service";
        primaryDeliverable = cleanValue(serviceM[0]);
        specificsCount++;
        rawFindings.push({
          id: nextId("f"),
          status: "confirmed",
          category: "deliverable",
          title: `What to build: ${primaryDeliverable}`,
          value: primaryDeliverable,
          quote: serviceM[0],
          reason: `Client requested "${serviceM[0]}".`,
          priority: "blocker",
          options: [],
          ruleId: "service-job"
        });
      }

      // 2. Software/Design Deliverable
      if (!primaryDeliverable) {
        for (const d of DELIVERABLES) {
          for (const syn of d.synonyms) {
            const m = text.match(new RegExp(`\\b${syn}\\b`, "i"));
            if (m) {
              projectType = d.type;
              primaryDeliverable = cleanValue(m[0]);
              rawFindings.push({
                id: nextId("f"),
                status: "confirmed",
                category: "deliverable",
                title: `What to build: ${primaryDeliverable}`,
                value: primaryDeliverable,
                quote: m[0],
                reason: `Client explicitly requested "${m[0]}".`,
                priority: "blocker",
                options: [],
                ruleId: "deliverable-lexicon"
              });
              break;
            }
          }
          if (primaryDeliverable) break;
        }
      }

      // 3. Business Context
      const ctxM = text.match(/\b(?:dental clinic|gym|logistics company|coffee shop|cafe)\s+(?:in|based in)\s+[A-Z][a-z]+/i);
      if (ctxM) {
        specificsCount++;
        rawFindings.push({
          id: nextId("f"),
          status: "confirmed",
          category: "scope",
          title: `Business context: ${cleanValue(ctxM[0])}`,
          value: cleanValue(ctxM[0]),
          quote: ctxM[0],
          reason: "Business type and location stated.",
          priority: "important",
          options: [],
          ruleId: "business-context"
        });
      }

      // 4. Clause-by-clause Features: (should|must|can|will|needs to|able to|want to|to) <verb> <object>
      const featRe = /\b(?:should|must|can|will|needs to|able to|want to)\s+([a-z]+\s+[a-z]+(?:\s+[a-z]+)?)/gi;
      for (const m of text.matchAll(featRe)) {
        const phrase = cleanValue(m[1]);
        if (/\b(provide|send|handle|be|have)\b/i.test(phrase.split(" ")[0])) continue;
        specificsCount++;
        rawFindings.push({
          id: nextId("f"),
          status: "confirmed",
          category: "feature",
          title: `Feature: ${phrase}`,
          value: phrase,
          quote: m[0],
          reason: "Explicitly requested capability.",
          priority: "important",
          options: [],
          ruleId: "clause-feature"
        });
      }

      // Named Integrations
      for (const tech of ["SAP", "Azure AD", "Stripe", "Razorpay", "SMS", "WhatsApp", "AWS", "Firebase", "WordPress"]) {
        const m = text.match(new RegExp(`\\b${tech}\\b`, "i"));
        if (m) {
          specificsCount++;
          rawFindings.push({
            id: nextId("f"),
            status: "confirmed",
            category: "feature",
            title: `Integration: ${m[0]}`,
            value: cleanValue(m[0]),
            quote: m[0],
            reason: `${m[0]} is explicitly named.`,
            priority: "important",
            options: [],
            ruleId: "integration-named"
          });
        }
      }

      // 5. Quantities & Contradictions (digits or word numbers)
      const qtyMatches = [...text.matchAll(/\b(\d+|two|three|four|five)\s+(pages?|products?|screens?|rounds? of revisions?|revisions?|cafes?)\b/gi)];
      const pageQtys = qtyMatches.filter((m) => /pages?/i.test(m[2]));
      if (pageQtys.length > 1 && pageQtys[0][1].toLowerCase() !== pageQtys[1][1].toLowerCase()) {
        rawFindings.push({
          id: nextId("f"),
          status: "unclear",
          category: "scope",
          title: `Conflicting page counts: "${pageQtys[0][0]}" vs "${pageQtys[1][0]}"`,
          value: "To be confirmed",
          quote: pageQtys[0][0],
          secondQuote: pageQtys[1][0],
          reason: "Client changed this. Please confirm.",
          priority: "blocker",
          options: [pageQtys[0][0], pageQtys[1][0]],
          ruleId: "quantity-conflict"
        });
      } else {
        for (const qm of qtyMatches) {
          specificsCount++;
          rawFindings.push({
            id: nextId("f"),
            status: "confirmed",
            category: /revisions?/i.test(qm[2]) ? "constraint" : "scope",
            title: `Quantity: ${cleanValue(qm[0])}`,
            value: cleanValue(qm[0]),
            quote: qm[0],
            reason: "Explicit quantity stated.",
            priority: "important",
            options: [],
            ruleId: "quantity-confirmed"
          });
        }
      }

      // 6. Process terms
      const procM = text.match(/\b(?:fortnightly reviews|weekly demos)\b/i);
      if (procM) {
        specificsCount++;
        rawFindings.push({
          id: nextId("f"),
          status: "confirmed",
          category: "constraint",
          title: `Process: ${cleanValue(procM[0])}`,
          value: cleanValue(procM[0]),
          quote: procM[0],
          reason: "Review cadence stated.",
          priority: "nice",
          options: [],
          ruleId: "process-cadence"
        });
      }

      // 7. Responsibilities & Assets
      const respM = text.match(/\b([a-z]+)\s+will\s+(?:provide|send|handle)\s+([a-z\s]{3,25})(?:\s+by\s+\d{1,2}\s+[a-z]+)?/i);
      if (respM) {
        specificsCount++;
        rawFindings.push({
          id: nextId("f"),
          status: "confirmed",
          category: "responsibility",
          title: `Who does what: ${cleanValue(respM[0])}`,
          value: cleanValue(respM[0]),
          quote: respM[0],
          reason: "Responsibility is stated.",
          priority: "important",
          options: [],
          ruleId: "responsibility-owner"
        });
      }

      const ownM = text.match(/\b(?:we (?:already )?have|own)\s+[a-z\s]{3,20}/i);
      if (ownM) {
        specificsCount++;
        rawFindings.push({
          id: nextId("f"),
          status: "confirmed",
          category: "constraint",
          title: `Asset owned: ${cleanValue(ownM[0])}`,
          value: cleanValue(ownM[0]),
          quote: ownM[0],
          reason: "Existing asset stated.",
          priority: "important",
          options: [],
          ruleId: "asset-owned"
        });
      }

      const noAssetM = text.match(/\bno\s+(?:hosting|domain|logo|content)\b/i);
      if (noAssetM) {
        rawFindings.push({
          id: nextId("f"),
          status: "confirmed",
          category: "constraint",
          title: `Missing asset stated: ${cleanValue(noAssetM[0])}`,
          value: cleanValue(noAssetM[0]),
          quote: noAssetM[0],
          reason: "Client noted this is not available yet.",
          priority: "important",
          options: [],
          ruleId: "asset-missing"
        });
      }

      // 8. Dates (with roles & conflict detection)
      const dateRe = /\b(?:\d{1,2}\s+(?:jan|january|feb|february|mar|march|apr|april|may|jun|june|jul|july|aug|august|sep|september|oct|october|nov|november|dec|december)(?:\s+\d{4})?|(?:jan|january|feb|february|mar|march|apr|april|may|jun|june|jul|july|aug|august|sep|september|oct|october|nov|november|dec|december)\s+\d{1,2}(?:,?\s+\d{4})?)\b/gi;
      const allDates = [...text.matchAll(dateRe)];
      const launchDates = [];
      for (const dm of allDates) {
        const before = text.slice(Math.max(0, dm.index - 25), dm.index).toLowerCase();
        const isMilestone = /\b(send|provide|share|review|meeting)\b/i.test(before);
        if (isMilestone) {
          rawFindings.push({
            id: nextId("f"),
            status: "confirmed",
            category: "timeline",
            title: `Milestone: ${cleanValue(dm[0])}`,
            value: cleanValue(dm[0]),
            quote: dm[0],
            reason: /\d{4}/.test(dm[0]) ? "Milestone date stated." : "Milestone date stated (year not stated).",
            priority: "important",
            options: [],
            ruleId: "date-milestone"
          });
        } else {
          launchDates.push(dm[0]);
        }
      }

      if (launchDates.length > 1 && launchDates[0].toLowerCase() !== launchDates[1].toLowerCase()) {
        rawFindings.push({
          id: nextId("f"),
          status: "unclear",
          category: "timeline",
          title: `Conflicting deadlines: "${launchDates[0]}" vs "${launchDates[1]}"`,
          value: `Unclear: ${launchDates[0]} vs ${launchDates[1]}`,
          quote: launchDates[0],
          secondQuote: launchDates[1],
          reason: "Client changed this. Please confirm.",
          priority: "blocker",
          options: [launchDates[0], launchDates[1]],
          ruleId: "date-conflict"
        });
      } else if (launchDates.length === 1) {
        specificsCount++;
        rawFindings.push({
          id: nextId("f"),
          status: "confirmed",
          category: "timeline",
          title: `${projectType === "service" ? "Deadline" : "Target launch date"}: ${cleanValue(launchDates[0])}`,
          value: cleanValue(launchDates[0]),
          quote: launchDates[0],
          reason: /\d{4}/.test(launchDates[0]) ? "Calendar date provided." : "Calendar date provided (year not stated).",
          priority: "blocker",
          options: [],
          ruleId: "date-launch"
        });
      } else {
        const durM = text.match(/\b(?:within|in)\s+(\d+\s+(?:days?|weeks?|months?))\b/i);
        if (durM) {
          specificsCount++;
          rawFindings.push({
            id: nextId("f"),
            status: "confirmed",
            category: "timeline",
            title: `Finish in ${durM[1]}`,
            value: `Finish in ${durM[1]}`,
            quote: durM[0],
            reason: "Duration stated.",
            priority: "blocker",
            options: [],
            ruleId: "duration-confirmed"
          });
        } else {
          const relM = text.match(/\b(before\s+[a-z]+|by\s+(?:friday|monday|tuesday|wednesday|thursday|saturday|sunday)|next month)\b/i);
          if (relM) {
            rawFindings.push({
              id: nextId("f"),
              status: "unclear",
              category: "timeline",
              title: `Unclear deadline: "${cleanValue(relM[0])}"`,
              value: `Unclear: ${cleanValue(relM[0])}`,
              quote: relM[0],
              reason: `'${cleanValue(relM[0])}' is relative. Ask for the exact date.`,
              priority: "blocker",
              options: ["Confirm exact calendar date"],
              ruleId: "date-relative"
            });
          }
        }
      }

      // 9. Budget
      const budgetM = text.match(/(?:(?:INR|Rs\.?|[$₹€£])\s?\d[\d,.]*k?|\b(?:maybe|around|roughly)\s+\d[\d,.]*k?(?:\s+or\s+so)?|\bbudget\s+\d[\d,.]*\b)/i);
      if (budgetM) {
        specificsCount++;
        const rawB = cleanValue(budgetM[0]);
        const hasCurr = /(?:INR|Rs|[$₹€£])/i.test(rawB);
        const hasApprox = /\b(maybe|around|roughly|or so)\b/i.test(rawB);
        const isConfirmed = hasCurr && !hasApprox;
        rawFindings.push({
          id: nextId("f"),
          status: isConfirmed ? "confirmed" : "unclear",
          category: "budget",
          title: isConfirmed ? `Budget: ${rawB}` : `Unclear budget: "${rawB}"`,
          value: isConfirmed ? rawB : `Unclear: ${rawB}`,
          quote: budgetM[0],
          reason: isConfirmed ? "Currency budget stated." : "Budget is approximate or missing currency.",
          priority: "blocker",
          options: isConfirmed ? [] : ["Confirm exact budget & currency"],
          ruleId: isConfirmed ? "budget-confirmed" : "budget-unclear"
        });
      }

      // 10. References
      const refM = text.match(/\blike\s+(?:the\s+)?[A-Z][a-zA-Z0-9\s]{2,20}(?:\s+site)?/);
      if (refM) {
        rawFindings.push({
          id: nextId("f"),
          status: "unclear",
          category: "quality",
          title: `Reference only: "${cleanValue(refM[0])}"`,
          value: "To be confirmed",
          quote: refM[0],
          reason: "Reference to another product without specific requirements.",
          priority: "important",
          options: ["List exact features wanted"],
          ruleId: "reference-product"
        });
      }

      // 11. Vague words (skip "soon" if a real launch date exists; skip generic nouns if part of named phrase)
      const hasRealLaunchDate = launchDates.length > 0 || /\bwithin\s+\d+\s+days?\b/i.test(text);
      const vagueStyle = [...text.matchAll(/\b(modern|clean|simple|professional|minimal)\b/gi)].map((m) => m[0]);
      if (vagueStyle.length > 0) {
        rawFindings.push({
          id: nextId("f"),
          status: "unclear",
          category: "quality",
          title: vagueStyle.length > 1 ? `Vague style words (${vagueStyle.length}): ${vagueStyle.join(", ")}` : `'${vagueStyle[0]}' is vague (style)`,
          value: "To be confirmed",
          quote: vagueStyle[0],
          reason: `'${vagueStyle[0]}' can mean many things. Ask the client what style they like.`,
          priority: "important",
          options: ["Clean & minimal", "Bold & animated", "Match reference sites"],
          ruleId: "vague-style"
        });
      }

      if (!hasRealLaunchDate) {
        const timeM = text.match(/\b(quickly|ASAP|soon|urgent)\b/i);
        if (timeM) {
          rawFindings.push({
            id: nextId("f"),
            status: "unclear",
            category: "timeline",
            title: `'${timeM[0]}' is vague (time)`,
            value: "To be confirmed",
            quote: timeM[0],
            reason: `'${timeM[0]}' is not a date. Ask for the real deadline.`,
            priority: "blocker",
            options: ["Within 1 week", "Within 2 weeks", "Specific date"],
            ruleId: "vague-time"
          });
        }
      }

      // 12. Missing items (no contradictions if already Unclear)
      const hasTimeline = rawFindings.some((f) => f.category === "timeline");
      const hasBudget = rawFindings.some((f) => f.category === "budget");
      if (!hasTimeline) {
        rawFindings.push({ id: "dec-deadline", status: "missing", category: "timeline", title: projectType === "service" ? "Deadline" : "Target launch date", value: "To be confirmed", quote: null, reason: "No deadline date given.", priority: "blocker", options: [], ruleId: "missing-deadline" });
      }
      if (!hasBudget) {
        rawFindings.push({ id: "dec-budget", status: "missing", category: "budget", title: "Budget range", value: "To be confirmed", quote: null, reason: "No budget stated.", priority: "blocker", options: [], ruleId: "missing-budget" });
      }
      if (!rawFindings.some((f) => f.category === "responsibility")) {
        rawFindings.push({ id: "dec-owner", status: "missing", category: "responsibility", title: projectType === "service" ? "Who buys the parts" : "Content & asset owner", value: "To be confirmed", quote: null, reason: "Not stated in the request.", priority: "important", options: [], ruleId: "missing-owner" });
      }
      rawFindings.push({ id: "dec-dod", status: "missing", category: "quality", title: "Definition of done", value: "To be confirmed", quote: null, reason: "No acceptance criteria stated.", priority: "blocker", options: [], ruleId: "missing-dod" });

      const state = specificsCount < 2 ? "thin" : "ok";
      const findings = rawFindings.map((f) => (f.quote ? { ...f, ...computeOffsets(f.quote, text), verified: true } : { ...f, start: -1, end: -1 }));

      const weights = { blocker: 10, important: 5, nice: 2 };
      let earned = 0, totalWeight = 0, unclearCount = 0, missingCount = 0;
      for (const f of findings) {
        const w = weights[f.priority] || 5;
        totalWeight += w;
        if (f.status === "confirmed") earned += w;
        else if (f.status === "unclear") { earned += w * 0.5; unclearCount++; }
        else missingCount++;
      }
      let score = totalWeight > 0 ? Math.round((100 * earned) / totalWeight) : 0;
      if (state === "thin") score = Math.min(25, score);

      const confirmedItems = findings.filter((f) => f.status === "confirmed");
      const unresolvedItems = findings.filter((f) => f.status !== "confirmed");

      return {
        state,
        status: state,
        mode: "offline",
        project_type: projectType,
        original: text,
        findings,
        verification: { passed: true, removed: [] },
        readiness: { score, gaps: unclearCount + missingCount },
        brief: {
          sections: {
            Overview: `"${text.split(/[.!?\n]/)[0].trim()}"`,
            Deliverables: confirmedItems.filter((f) => f.category === "deliverable" || f.category === "feature").map((f) => `- ${f.value}`).join("\n") || "To be confirmed",
            Timeline: findings.find((f) => f.category === "timeline")?.value || "To be confirmed",
            Budget: findings.find((f) => f.category === "budget")?.value || "To be confirmed"
          }
        },
        checklist: [
          ...confirmedItems.filter((f) => f.category === "deliverable" || f.category === "feature").map((f) => ({ label: f.value, status: "confirmed", checked: false })),
          ...unresolvedItems.slice(0, 5).map((f) => ({ label: `${f.title} (To be confirmed)`, status: "unresolved", checked: false }))
        ],
        questions: unresolvedItems.slice(0, state === "thin" ? 6 : 10).map((f) => ({
          id: `q-${f.id}`,
          priority: f.priority,
          friendly: `Could you clarify ${f.title.toLowerCase()}?`,
          formal: `Please confirm ${f.title.toLowerCase()}.`
        })),
        risks: unresolvedItems.sort((a, b) => (weights[b.priority] || 5) - (weights[a.priority] || 5)).slice(0, 3).map((f) => ({ title: f.title, reason: f.reason }))
      };
    } catch (err) {
      return { state: "error", status: "error", mode: "offline", message: "Analysis error.", original: String(rawText || ""), findings: [], verification: { passed: true, removed: [] }, readiness: { score: 0, gaps: 0 }, brief: { sections: {} }, checklist: [], questions: [], risks: [] };
    }
  }

  function analyzeConversation(originalText, addedMessages = []) {
    const orig = String(originalText || "");
    const cleanAdded = (addedMessages || []).map((m) => String(m || "").trim()).filter(Boolean);
    const combinedText = cleanAdded.length ? `${orig}\n\n${cleanAdded.join("\n\n")}` : orig;
    const res = analyze(combinedText);
    const origLower = orig.toLowerCase();
    res.findings = res.findings.map((f) => ({
      ...f,
      source: f.quote && !origLower.includes(f.quote.toLowerCase()) ? "added" : "original"
    }));
    res.originalOnly = orig;
    res.addedMessages = cleanAdded;
    return res;
  }

  function verifyAndBuild(aiJson, originalText) {
    if (!aiJson || typeof aiJson !== "object" || !Array.isArray(aiJson.findings)) {
      return analyze(originalText);
    }
    if (aiJson.state === "no_request") {
      return analyze("");
    }
    const removed = [];
    const findings = [];
    for (const f of aiJson.findings) {
      if (f.status === "missing") {
        findings.push({ ...f, quote: null, start: -1, end: -1 });
      } else if (f.quote && verifyQuote(f.quote, originalText)) {
        findings.push({ ...f, ...computeOffsets(f.quote, originalText), verified: true });
      } else {
        removed.push({ id: f.id, title: f.title, quote: f.quote });
        if (f.status === "confirmed") {
          findings.push({ ...f, status: "missing", quote: null, start: -1, end: -1, reason: "Demoted: quote not found in original." });
        }
      }
    }

    const weights = { blocker: 10, important: 5, nice: 2 };
    let earned = 0, totalWeight = 0, unclearCount = 0, missingCount = 0;
    for (const f of findings) {
      const w = weights[f.priority] || 5;
      totalWeight += w;
      if (f.status === "confirmed") earned += w;
      else if (f.status === "unclear") { earned += w * 0.5; unclearCount++; }
      else missingCount++;
    }
    let score = totalWeight > 0 ? Math.round((100 * earned) / totalWeight) : 0;
    if (aiJson.state === "thin") score = Math.min(25, score);

    const confirmedItems = findings.filter((f) => f.status === "confirmed");
    const unresolvedItems = findings.filter((f) => f.status !== "confirmed");

    return {
      state: aiJson.state || "ok",
      status: aiJson.state || "ok",
      mode: "AI",
      project_type: aiJson.project_type || "unknown",
      original: originalText,
      findings,
      verification: { passed: removed.length === 0, removed },
      readiness: { score, gaps: unclearCount + missingCount },
      brief: {
        sections: {
          Overview: `"${originalText.split(/[.!?\n]/)[0].trim()}"`,
          Deliverables: confirmedItems.filter((f) => f.category === "deliverable" || f.category === "feature").map((f) => `- ${f.quote}`).join("\n") || "To be confirmed",
          Timeline: findings.find((f) => f.category === "timeline")?.quote || "To be confirmed",
          Budget: findings.find((f) => f.category === "budget")?.quote || "To be confirmed"
        }
      },
      checklist: [
        ...confirmedItems.filter((f) => f.category === "deliverable" || f.category === "feature").map((f) => ({ label: f.quote, status: "confirmed", checked: false })),
        ...unresolvedItems.slice(0, 5).map((f) => ({ label: `${f.title} (To be confirmed)`, status: "unresolved", checked: false }))
      ],
      questions: (aiJson.questions || []).slice(0, aiJson.state === "thin" ? 6 : 10),
      risks: unresolvedItems.sort((a, b) => (weights[b.priority] || 5) - (weights[a.priority] || 5)).slice(0, 3).map((f) => ({ title: f.title, reason: f.reason }))
    };
  }

  async function analyzeAsync(text, options = {}) {
    const fetchFn = options.fetchFn || (typeof fetch !== "undefined" ? fetch : null);
    if (!fetchFn) return analyze(text);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), options.timeoutMs || 6000);
    try {
      const resp = await fetchFn("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
        signal: controller.signal
      });
      clearTimeout(timer);
      if (!resp.ok) return analyze(text);
      const json = await resp.json();
      return verifyAndBuild(json, text);
    } catch {
      clearTimeout(timer);
      return analyze(text);
    }
  }

  async function analyzeConversationAsync(originalText, addedMessages = [], options = {}) {
    const orig = String(originalText || "");
    const cleanAdded = (addedMessages || []).map((m) => String(m || "").trim()).filter(Boolean);
    const combinedText = cleanAdded.length ? `${orig}\n\n${cleanAdded.join("\n\n")}` : orig;
    const res = await analyzeAsync(combinedText, options);
    const origLower = orig.toLowerCase();
    res.findings = res.findings.map((f) => ({
      ...f,
      source: f.quote && !origLower.includes(f.quote.toLowerCase()) ? "added" : "original"
    }));
    res.originalOnly = orig;
    res.addedMessages = cleanAdded;
    return res;
  }

  return { analyze, analyzeAsync, analyzeConversation, analyzeConversationAsync, verifyAndBuild, verifyQuote };
});
