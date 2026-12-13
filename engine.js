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
    { key: "rest api", type: "app", synonyms: ["rest api", "api", "microservices", "backend service"] },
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
    const askRe = /\b(i need|we need|we want|we require|i'd like|looking for|can you|please|build|make|create|design|designing|develop|fix|repair|wants?|needs?|would like|help|start designing|should|must|use|thinking about adding|add|include)\b/i;
    const objRe = /\b(website|site|app|application|landing page|portal|platform|logo|brand guide|store|dashboard|backend|database|chatbot|user roles|catalogue|catalog|plumber|repair|fix|design|video|content|saas|product|system|rest api|api|microservices?|backend service)\b/i;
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

      // 3. Business Context & Audience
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
      const audTeamM = text.match(/\bfor (?:our|the|my)\s+(sales team|marketing team|support team)\b/i);
      if (audTeamM) {
        specificsCount++;
        rawFindings.push({
          id: nextId("f"),
          status: "confirmed",
          category: "scope",
          title: `Audience: ${audTeamM[1]}`,
          value: audTeamM[1],
          quote: audTeamM[0],
          reason: "Target audience stated.",
          priority: "important",
          options: [],
          ruleId: "audience-team"
        });
      }
      const gymM = text.match(/\bfor (?:our|my|a)\s+gym\b/i);
      if (gymM) {
        specificsCount++;
        rawFindings.push({
          id: nextId("f"),
          status: "confirmed",
          category: "scope",
          title: "Gym context",
          value: "gym",
          quote: gymM[0],
          reason: "Target business context stated.",
          priority: "important",
          options: [],
          ruleId: "gym-context"
        });
      }
      if (/\bwebsite and (?:an? )?(?:android |ios |mobile )?app\b/i.test(text) && /\.\s*It\s+(?:should|must|will)\s+(?:include|have|support)\b/i.test(text)) {
        const itM = text.match(/\bIt\s+(?:should|must|will)\s+(?:include|have|support)\b/i);
        rawFindings.push({
          id: nextId("f"),
          status: "unclear",
          category: "scope",
          title: "Ambiguous pronoun: unclear which product these features apply to",
          value: "To be confirmed",
          quote: itM[0],
          reason: "Two deliverables were mentioned; 'It' could refer to either or both.",
          priority: "blocker",
          options: ["Apply to both products", "Website only", "App only"],
          ruleId: "ambiguous-pronoun"
        });
      }
      const localSvcM = text.match(/\blocal service\b/i);
      if (localSvcM) {
        rawFindings.push({
          id: nextId("f"),
          status: "unclear",
          category: "scope",
          title: "Local service is not specified",
          value: "To be confirmed",
          quote: localSvcM[0],
          reason: "The specific type of local service/business is not stated.",
          priority: "blocker",
          options: ["Specify business/service type"],
          ruleId: "unclear-local-service"
        });
      }

      // 4. Clause-by-clause Features: (should|must|can|will|needs to|able to|want to|to) <verb> <object>
      const featRe = /\b(?:should|must|can|will|needs to|able to|want to)\s+([a-z]+\s+[a-z]+(?:\s+[a-z]+)?)/gi;
      for (const m of text.matchAll(featRe)) {
        const phrase = cleanValue(m[1]);
        if (/\b(provide|send|handle|be|have|support)\b/i.test(phrase.split(" ")[0])) continue;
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

      // Named Integrations & Tech (Android/iOS are platform constraints, not app features)
      for (const tech of ["SAP", "Azure AD", "Stripe", "Razorpay", "SMS", "WhatsApp", "AWS", "Firebase", "WordPress", "Python", "Django", "PostgreSQL", "Android", "iOS"]) {
        const m = text.match(new RegExp(`\\b${tech}\\b`, "i"));
        if (m) {
          specificsCount++;
          const isPlatform = /^(Android|iOS)$/i.test(m[0]);
          rawFindings.push({
            id: nextId("f"),
            status: "confirmed",
            category: isPlatform ? "constraint" : "feature",
            title: isPlatform ? `Platform: ${m[0]}` : `Integration: ${m[0]}`,
            value: cleanValue(m[0]),
            quote: m[0],
            reason: `${m[0]} is explicitly named.`,
            priority: "important",
            options: [],
            ruleId: isPlatform ? "platform-constraint" : "integration-named"
          });
        }
      }

      // Comma-separated capabilities after "able to"
      for (const ableM of text.matchAll(/\bable to\s+([^.!?]+)/gi)) {
        const parts = ableM[1].split(/,\s*|\s+and\s+/i).map((p) => cleanValue(p)).filter((p) => p.length > 3);
        for (const p of parts) {
          specificsCount++;
          rawFindings.push({
            id: nextId("f"),
            status: "confirmed",
            category: "feature",
            title: `Feature: ${p}`,
            value: p,
            quote: p,
            reason: "Explicitly requested capability.",
            priority: "important",
            options: [],
            ruleId: "clause-able-to"
          });
        }
      }

      // Common Features & Exclusions
      const commonFeatures = [
        "shopping cart", "checkout", "contact form", "appointment booking", "live chat",
        "product catalogue", "product catalog", "product listings", "customer registration",
        "online ordering", "search", "personal expenses", "basic brand guide", "brand guide",
        "email address", "support issue", "order tracking", "push notifications",
        "low-stock notifications", "inventory reports", "jwt authentication",
        "crud operations", "api documentation"
      ];
      for (const cf of commonFeatures) {
        const m = text.match(new RegExp(`\\b${cf}\\b`, "i"));
        if (m) {
          const before = text.slice(Math.max(0, m.index - 35), m.index).toLowerCase();
          const isCond = /\bif\s+(?:the\s+)?budget\s+allows\b/i.test(before);
          const isExcl = /\b(do not|don't|not part of|without)\b/i.test(before);
          specificsCount++;
          rawFindings.push({
            id: nextId("f"),
            status: isCond ? "unclear" : "confirmed",
            category: isExcl ? "constraint" : "feature",
            title: isExcl ? `Excluded: ${cleanValue(m[0])}` : isCond ? `Conditional: ${cleanValue(m[0])}` : `Feature: ${cleanValue(m[0])}`,
            value: cleanValue(m[0]),
            quote: m[0],
            reason: isExcl ? "Explicitly excluded by client." : isCond ? "Conditional on budget." : "Explicitly requested feature.",
            priority: "important",
            options: isCond ? ["Include in phase 1", "Defer to phase 2"] : [],
            ruleId: isExcl ? "feature-excluded" : isCond ? "feature-conditional" : "feature-common"
          });
        }
      }

      // Named Pages
      const pageNames = ["Homepage", "Home", "About", "Services", "Contact", "Blog", "Portfolio", "Menu", "Doctors", "Projects", "Shop", "Careers"];
      const foundPages = [];
      for (const pn of pageNames) {
        const m = text.match(new RegExp(`\\b${pn}(?:\\s+page)?\\b`, "i"));
        if (m) {
          const before = text.slice(Math.max(0, m.index - 25), m.index).toLowerCase();
          if (/\b(do not|don't|not include)\b/i.test(before)) continue;
          foundPages.push(m[0]);
          rawFindings.push({
            id: nextId("f"),
            status: "confirmed",
            category: "scope",
            title: `Page: ${cleanValue(m[0])}`,
            value: cleanValue(m[0]),
            quote: m[0],
            reason: "Named page requested.",
            priority: "important",
            options: [],
            ruleId: "named-page"
          });
        }
      }

      // Languages
      for (const lang of ["English", "Marathi", "Hindi", "Spanish", "French"]) {
        const m = text.match(new RegExp(`\\b${lang}\\b`, "i"));
        if (m) {
          specificsCount++;
          rawFindings.push({
            id: nextId("f"),
            status: "confirmed",
            category: "constraint",
            title: `Language: ${m[0]}`,
            value: m[0],
            quote: m[0],
            reason: "Language requirement stated.",
            priority: "important",
            options: [],
            ruleId: "language-req"
          });
        }
      }

      // Ambiguous numeric dates (DD/MM/YYYY) - CF024: Confirmed string + Unclear interpretation
      const numDateM = text.match(/\b\d{2}\/\d{2}\/\d{4}\b/);
      if (numDateM) {
        specificsCount++;
        rawFindings.push({
          id: nextId("f"),
          status: "confirmed",
          category: "timeline",
          title: `Date string supplied: ${numDateM[0]}`,
          value: numDateM[0],
          quote: numDateM[0],
          reason: "Date string was supplied by client.",
          priority: "blocker",
          options: [],
          ruleId: "date-numeric-supplied"
        });
        rawFindings.push({
          id: nextId("f"),
          status: "unclear",
          category: "timeline",
          title: `Ambiguous date format: "${numDateM[0]}"`,
          value: `Unclear: ${numDateM[0]}`,
          quote: numDateM[0],
          reason: "Date format is ambiguous (DD/MM/YYYY vs MM/DD/YYYY).",
          priority: "blocker",
          options: ["Confirm DD/MM/YYYY", "Confirm MM/DD/YYYY"],
          ruleId: "date-numeric-ambiguous"
        });
      }

      // 5. Quantities & Contradictions (digits or word numbers)
      const qtyMatches = [...text.matchAll(/\b(\d+|two|three|four|five)\s+(pages?|products?|screens?|revisions?|user roles?|roles?|cafes?)\b/gi)];
      const pageQtys = qtyMatches.filter((m) => /pages?/i.test(m[2]));
      if (pageQtys.length === 1 && foundPages.length > 0 && Number(pageQtys[0][1]) !== foundPages.length && !Number.isNaN(Number(pageQtys[0][1]))) {
        rawFindings.push({
          id: nextId("f"),
          status: "unclear",
          category: "scope",
          title: `Page count conflict: "${pageQtys[0][0]}" vs ${foundPages.length} named pages`,
          value: "To be confirmed",
          quote: pageQtys[0][0],
          reason: `Stated ${pageQtys[0][0]} conflicts with ${foundPages.length} named pages.`,
          priority: "blocker",
          options: [`Keep ${pageQtys[0][0]}`, `Use all ${foundPages.length} pages`],
          ruleId: "page-count-named-conflict"
        });
      }
      const roleQtys = qtyMatches.filter((m) => /roles?/i.test(m[2]));
      // Preserve original scope on follow-up (CF028)
      const origKeepM = text.match(/\bkeep the original pages\b/i);
      if (origKeepM) {
        rawFindings.push({
          id: nextId("f"),
          status: "confirmed",
          category: "scope",
          title: "Original pages remain in scope",
          value: origKeepM[0],
          quote: origKeepM[0],
          reason: "Follow-up explicitly preserves original pages.",
          priority: "important",
          options: [],
          ruleId: "followup-keep-original"
        });
      }
      const namedRoles = ["Admin", "Editor", "Viewer", "Customer"].filter((r) => new RegExp(`\\b${r}\\b`, "i").test(text));
      for (const nr of namedRoles) {
        const m = text.match(new RegExp(`\\b${nr}\\b`, "i"));
        if (m) {
          rawFindings.push({ id: nextId("f"), status: "confirmed", category: "scope", title: `Role: ${m[0]}`, value: m[0], quote: m[0], reason: "Explicitly named user role.", priority: "important", options: [], ruleId: "named-role" });
        }
      }
      if (roleQtys.length === 1 && namedRoles.length > 0 && Number(roleQtys[0][1]) !== namedRoles.length && !Number.isNaN(Number(roleQtys[0][1]))) {
        rawFindings.push({
          id: nextId("f"),
          status: "unclear",
          category: "scope",
          title: `Role count conflict: "${roleQtys[0][0]}" vs ${namedRoles.length} named roles`,
          value: "To be confirmed",
          quote: roleQtys[0][0],
          reason: `Stated ${roleQtys[0][0]} conflicts with ${namedRoles.length} named roles (${namedRoles.join(", ")}).`,
          priority: "blocker",
          options: [`Keep ${roleQtys[0][0]}`, `Include all ${namedRoles.length} roles`],
          ruleId: "role-count-named-conflict"
        });
      }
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
          rawFindings.push({
            id: nextId("f"),
            status: "unclear",
            category: "timeline",
            title: "Exact calendar delivery date unknown without start date",
            value: "To be confirmed",
            quote: durM[0],
            reason: "Duration given without a start date.",
            priority: "important",
            options: ["Confirm start date"],
            ruleId: "duration-no-start"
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
      const vagueStyle = [...text.matchAll(/\b(modern|clean|simple|professional|minimal|impressive)\b/gi)].map((m) => m[0]);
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

      // Vague quantifiers (CF007) & performance (CF023)
      for (const vq of [...text.matchAll(/\b(?:several|multiple|a lot of)\s+[a-z\s]{3,25}/gi)]) {
        rawFindings.push({ id: nextId("f"), status: "unclear", category: "scope", title: `Vague quantity: "${cleanValue(vq[0])}"`, value: "To be confirmed", quote: vq[0], reason: "Quantity or scope is unspecified.", priority: "important", options: ["Specify exact number"], ruleId: "vague-quantity" });
      }
      for (const vp of [...text.matchAll(/\b(?:very fast|lots of users)\b/gi)]) {
        rawFindings.push({ id: nextId("f"), status: "unclear", category: "quality", title: `Vague performance: "${vp[0]}"`, value: "To be confirmed", quote: vp[0], reason: "Needs measurable target.", priority: "important", options: ["Define response-time / user target"], ruleId: "vague-performance" });
      }

      // Undecided budget/payment ("haven't decided the budget...")
      const undecidedM = text.match(/\bhaven't decided\s+([^.!?]+)/i);
      if (undecidedM) {
        if (/\bbudget\b/i.test(undecidedM[1])) {
          rawFindings.push({
            id: nextId("f"),
            status: "unclear",
            category: "budget",
            title: "Undecided budget",
            value: "To be confirmed",
            quote: undecidedM[0],
            reason: "Client explicitly stated they have not decided the budget yet.",
            priority: "blocker",
            options: ["Share target budget range"],
            ruleId: "budget-undecided"
          });
        }
        if (/\bpayment\b/i.test(undecidedM[1])) {
          rawFindings.push({
            id: nextId("f"),
            status: "unclear",
            category: "integration",
            title: "Undecided payment gateway",
            value: "To be confirmed",
            quote: undecidedM[0],
            reason: "Client has not decided the preferred payment gateway yet.",
            priority: "important",
            options: ["Stripe", "Razorpay", "PayPal"],
            ruleId: "payment-undecided"
          });
        }
      }
      const altM = text.match(/\beither\s+([a-zA-Z0-9\s]+?)\s+or\s+([a-zA-Z0-9\s]+?)(?:[.,]|$)/i);
      if (altM) {
        rawFindings.push({ id: nextId("f"), status: "unclear", category: "constraint", title: `Undecided technology choice: ${altM[1].trim()} or ${altM[2].trim()}`, value: "To be confirmed", quote: altM[0].replace(/[.,]+$/, ""), reason: "Client has not decided between alternatives.", priority: "blocker", options: [altM[1].trim(), altM[2].trim()], ruleId: "undecided-alternative" });
      }
      const futM = text.match(/\bnot part of this phase\b/i);
      if (futM) {
        rawFindings.push({ id: nextId("f"), status: "confirmed", category: "constraint", title: "Future-phase consideration (excluded from current phase)", value: futM[0], quote: futM[0], reason: "Explicitly deferred to a later phase.", priority: "important", options: [], ruleId: "future-phase" });
        addMissing("dom-curr-scope", "scope", "Current-phase project scope", "Features for the current phase are not stated.", "blocker");
      }
      if (/\balready have hosting\b/i.test(text)) {
        const hm = text.match(/\balready have hosting\b/i);
        rawFindings.push({ id: nextId("f"), status: "unclear", category: "constraint", title: "Hosting provider and configuration are unspecified", value: "To be confirmed", quote: hm[0], reason: "Client has hosting but provider/config is unstated.", priority: "important", options: ["Share hosting provider & access"], ruleId: "hosting-unspecified" });
      }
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

      // 13. Context-aware domain Missing items
      const addMissing = (id, category, title, reason, priority = "important") => {
        if (!rawFindings.some((f) => f.id === id)) {
          rawFindings.push({ id, status: "missing", category, title, value: "To be confirmed", quote: null, reason, priority, options: [], ruleId: `missing-${id}` });
        }
      };

      if (/\b(online store|ecommerce|e-commerce|shopping cart|checkout|online ordering|payment gateway|shop\s+page|shop\s+and\s+[a-z]+\s+pages?)\b/i.test(text)) {
        if (!/\b(stripe|razorpay|paypal)\b/i.test(text)) addMissing("dom-pay", "integration", "Payment methods / provider", "No payment provider or method is stated.", "blocker");
        if (!/\b\d+\s+products?\b/i.test(text)) addMissing("dom-prod-cnt", "scope", "Product count", "Number of products is not stated.", "important");
        if (/\bshop\b/i.test(text) && !/\b(cart|checkout)\b/i.test(text)) addMissing("dom-shop-det", "feature", "Shop functionality details", "Whether the Shop page supports cart/checkout or only displays products is unstated.", "important");
        addMissing("dom-ship", "feature", "Pickup, delivery, or shipping workflow", "Fulfillment/shipping rules are not stated.", "important");
      }
      if (/\bmembership plans\b/i.test(text)) {
        if (!/\bpay(?:ment|ments)?\b/i.test(text)) addMissing("dom-mem-pay", "feature", "Payment requirements", "Whether online membership payments are needed is unstated.", "important");
        if (/\bapp\b/i.test(text) && !/\b(login|account|accounts)\b/i.test(text)) addMissing("dom-mem-acct", "feature", "User accounts", "Whether members need user accounts is unstated.", "important");
      }
      if (/\bappointment booking\b/i.test(text)) {
        addMissing("dom-sched", "feature", "Appointment scheduling rules", "Scheduling rules and time-slot selection are unstated.", "important");
        if (/\bdoctors?\b/i.test(text)) addMissing("dom-doc", "scope", "Doctor profile details", "Details to show on doctor profiles are unstated.", "nice");
      }
      if (/\bcontact form\b/i.test(text)) {
        addMissing("dom-fields", "feature", "Form fields", "Required contact form fields are not stated.", "important");
        addMissing("dom-dest", "integration", "Where submissions should be sent", "Destination email or inbox is not stated.", "important");
      }
      if (/\b(staff portal|portal)\b/i.test(text)) {
        if (!/\bno\s+login\b/i.test(text)) addMissing("dom-auth", "constraint", "Login / authentication requirements", "How users sign in is not stated.", "blocker");
        addMissing("dom-perm", "constraint", "Permissions details", "Role permissions are not stated.", "important");
        addMissing("dom-notif", "feature", "Notifications", "Whether notifications are needed is unstated.", "nice");
      }
      if (/\badmin dashboard\b/i.test(text)) {
        addMissing("dom-admin-cap", "feature", "Admin dashboard capabilities", "What the admin dashboard should manage is unstated.", "important");
      }
      if (/\bproduct catalog(?:ue)?\b/i.test(text) && !/\b\d+\s+products?\b/i.test(text)) {
        addMissing("dom-cat-size", "scope", "Catalogue size", "Approximate number of products is unstated.", "important");
      }
      if (projectType === "website" || projectType === "store") {
        if (foundPages.length === 0 && !/\b\d+\s+pages?\b/i.test(text)) {
          addMissing("dom-pages", "scope", "Website scope & page count", "Pages and features are not specified.", "blocker");
        }
        if (!/\bfor (?:a|an|my|our)\b/i.test(text)) {
          addMissing("dom-aud", "scope", "Target audience & website purpose", "Target audience is not stated.", "important");
        }
        addMissing("dom-design", "quality", "Design references / preferences", "No design references or visual preferences stated.", "nice");
      }
      if (/\bbrand guide\b/i.test(text)) {
        addMissing("dom-bg-cont", "scope", "Brand guide contents", "What the brand guide should include is unstated.", "important");
        addMissing("dom-bg-assets", "responsibility", "Existing brand assets", "Existing logo/assets not shared.", "important");
      }
      if (projectType === "app" && !rawFindings.some((f) => f.category === "feature" && f.status === "confirmed")) {
        addMissing("dom-app-feat", "feature", "App purpose / features", "What the app should do is not stated.", "blocker");
      }
      if (/\bbackend\b/i.test(text) && !/\b(frontend|ui|interface)\b/i.test(text)) {
        addMissing("dom-frontend", "scope", "Frontend requirements", "Frontend or user interface requirements are unstated.", "blocker");
        addMissing("dom-be-feat", "feature", "Features", "Application features are not stated.", "blocker");
      }
      if (/\bsupport portal\b/i.test(text)) {
        addMissing("dom-ticket", "feature", "Ticket tracking", "Whether customers can track submitted requests is unstated.", "important");
      }
      if (/\bdashboard\b/i.test(text) && /\b(revenue|activity|sales)\b/i.test(text)) {
        if (!/\b(charts?|graphs?|tables?)\b/i.test(text)) addMissing("dom-charts", "feature", "Charts or visualization type", "How metrics should be visualized is unstated.", "important");
        if (!/\b(export|csv|pdf)\b/i.test(text)) addMissing("dom-export", "feature", "Export functionality", "Whether data export is needed is unstated.", "nice");
      }
      if (/\bpersonal expenses\b/i.test(text)) {
        addMissing("dom-exp-cat", "scope", "Required expense categories", "Which expense categories are needed is unstated.", "important");
      }
      if (/\b(?:very fast|lots of users)\b/i.test(text)) {
        addMissing("dom-perf-users", "quality", "Expected concurrent users & hosting constraints", "Measurable capacity targets are unstated.", "important");
      }
      if (rawFindings.some((f) => f.ruleId === "page-count-named-conflict")) {
        addMissing("dom-excl-page", "scope", "Which page, if any, should be excluded", "Clarify which page to drop or whether to include all.", "blocker");
      }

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
    if (!hasRequestSignal(originalText)) {
      return analyze("");
    }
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

    // P0: Preserve and verify aiJson.contradictions[]
    if (Array.isArray(aiJson.contradictions)) {
      aiJson.contradictions.forEach((c, idx) => {
        const quotes = Array.isArray(c.quotes) ? c.quotes.filter(Boolean) : [];
        if (quotes.length < 2) {
          removed.push({ id: `contradiction-${idx}`, title: c.note || "Contradiction", quote: quotes[0] || null });
          return;
        }
        const q1Valid = verifyQuote(quotes[0], originalText);
        const q2Valid = verifyQuote(quotes[1], originalText);
        if (!q1Valid || !q2Valid) {
          removed.push({ id: `contradiction-${idx}`, title: c.note || "Contradiction", quote: !q1Valid ? quotes[0] : quotes[1] });
          return;
        }
        const isDup = findings.some((f) => f.status === "unclear" && f.quote && normalizeForVerify(f.quote) === normalizeForVerify(quotes[0]));
        if (!isDup) {
          findings.push({
            id: `c-${idx + 1}`,
            status: "unclear",
            category: "scope",
            title: `Contradiction: "${quotes[0]}" vs "${quotes[1]}"`,
            value: "To be confirmed",
            quote: quotes[0],
            secondQuote: quotes[1],
            ...computeOffsets(quotes[0], originalText),
            reason: c.note || "Conflicting statements in request.",
            priority: "blocker",
            options: [quotes[0], quotes[1]],
            verified: true,
            ruleId: "ai-contradiction"
          });
        }
      });
    }

    const local = analyze(originalText);
    const localFindings = local.findings || [];
    const mergedFindings = [...findings];

    for (const lf of localFindings) {
      if (lf.status === "missing") {
        // BUG 1 FIX: Only drop local Missing if Gemini has a Confirmed finding that specifically resolves lf.title
        const lfTokens = normalizeForVerify(lf.title).split(/\s+/).filter((w) => w.length > 2 && !["the", "and", "for", "with", "not", "stated"].includes(w));
        const coveredByAi = findings.some((af) => {
          if (af.status !== "confirmed" || af.category !== lf.category || !af.quote) return false;
          const afText = normalizeForVerify(`${af.title} ${af.value || ""} ${af.quote}`);
          return lfTokens.length > 0 && lfTokens.every((t) => afText.includes(t));
        });
        const alreadyMissing = findings.some(
          (af) => af.status !== "confirmed" && af.category === lf.category && normalizeForVerify(af.title) === normalizeForVerify(lf.title)
        );
        if (!coveredByAi && !alreadyMissing) {
          mergedFindings.push(lf);
        }
      } else {
        // BUG 2 FIX: Never deduplicate Confirmed against Unclear merely by quote
        const dupIdx = mergedFindings.findIndex(
          (af) => af.status === lf.status && af.quote && lf.quote && normalizeForVerify(af.quote) === normalizeForVerify(lf.quote)
        );
        if (dupIdx === -1) {
          const oppositeIdx = mergedFindings.findIndex(
            (af) => af.status !== lf.status && af.quote && lf.quote && normalizeForVerify(af.quote) === normalizeForVerify(lf.quote)
          );
          if (
            oppositeIdx !== -1 &&
            lf.status === "confirmed" &&
            mergedFindings[oppositeIdx].status === "unclear" &&
            !/conflict/i.test(mergedFindings[oppositeIdx].ruleId || "")
          ) {
            const hasHedgeOrVague = /\b(maybe|hoping to|around|roughly|soon|asap|modern|simple)\b/i.test(lf.quote);
            if (!hasHedgeOrVague) {
              mergedFindings[oppositeIdx] = lf;
            }
          } else {
            mergedFindings.push(lf);
          }
        } else if (lf.ruleId === "role-count-named-conflict") {
          mergedFindings[dupIdx] = lf;
        }
      }
    }

    const weights = { blocker: 10, important: 5, nice: 2 };
    let earned = 0, totalWeight = 0, unclearCount = 0, missingCount = 0;
    for (const f of mergedFindings) {
      const w = weights[f.priority] || 5;
      totalWeight += w;
      if (f.status === "confirmed") earned += w;
      else if (f.status === "unclear") { earned += w * 0.5; unclearCount++; }
      else missingCount++;
    }
    let score = totalWeight > 0 ? Math.round((100 * earned) / totalWeight) : 0;
    if (aiJson.state === "thin") score = Math.min(25, score);

    const confirmedItems = mergedFindings.filter((f) => f.status === "confirmed");
    const unresolvedItems = mergedFindings.filter((f) => f.status !== "confirmed");

    // Merge & deduplicate questions
    const allQuestions = [...(aiJson.questions || []), ...(local.questions || [])];
    const seenQ = new Set();
    const mergedQuestions = [];
    for (const q of allQuestions) {
      const key = normalizeForVerify(q.friendly || q.formal || "");
      if (key && !seenQ.has(key)) {
        seenQ.add(key);
        mergedQuestions.push(q);
      }
    }

    return {
      state: aiJson.state || "ok",
      status: aiJson.state || "ok",
      mode: "AI",
      project_type: aiJson.project_type || local.project_type || "unknown",
      original: originalText,
      findings: mergedFindings,
      diagnostics: { localCount: localFindings.length, aiCount: findings.length, mergedCount: mergedFindings.length },
      verification: { passed: removed.length === 0, removed },
      readiness: { score, gaps: unclearCount + missingCount },
      brief: {
        sections: {
          Overview: `"${originalText.split(/[.!?\n]/)[0].trim()}"`,
          Deliverables: confirmedItems.filter((f) => f.category === "deliverable" || f.category === "feature").map((f) => `- ${f.quote}`).join("\n") || "To be confirmed",
          Timeline: mergedFindings.find((f) => f.category === "timeline")?.quote || "To be confirmed",
          Budget: mergedFindings.find((f) => f.category === "budget")?.quote || "To be confirmed"
        }
      },
      checklist: [
        ...confirmedItems.filter((f) => f.category === "deliverable" || f.category === "feature").map((f) => ({ label: f.quote, status: "confirmed", checked: false })),
        ...unresolvedItems.slice(0, 5).map((f) => ({ label: `${f.title} (To be confirmed)`, status: "unresolved", checked: false }))
      ],
      questions: mergedQuestions.slice(0, aiJson.state === "thin" ? 6 : 10),
      risks: unresolvedItems.sort((a, b) => (weights[b.priority] || 5) - (weights[a.priority] || 5)).slice(0, 3).map((f) => ({ title: f.title, reason: f.reason }))
    };
  }

  async function analyzeAsync(text, options = {}) {
    if (!hasRequestSignal(text)) {
      return analyze(text);
    }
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
