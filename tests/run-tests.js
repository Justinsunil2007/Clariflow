const fs = require("fs");
const path = require("path");
const Clariflow = require("../engine.js");
const analyzeHandler = require("../api/analyze.js");

const args = process.argv.slice(2);
const modeArg = args.find((a) => a.startsWith("--mode="));
const MODE = modeArg ? modeArg.split("=")[1] : "local"; // "local" | "gemini"
const delayArg = args.find((a) => a.startsWith("--delay="));
const DELAY_MS = delayArg ? Number(delayArg.split("=")[1]) : MODE === "gemini" ? 7000 : 0;

// Load .env.local for local Gemini testing without touching production code
const envLocalPath = path.join(__dirname, "..", ".env.local");
if (fs.existsSync(envLocalPath)) {
  for (const line of fs.readFileSync(envLocalPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq > 0) {
      const k = trimmed.slice(0, eq).trim();
      const v = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
      if (!process.env[k]) process.env[k] = v;
    }
  }
}

const DATASET_PATH = path.join(__dirname, "..", "clariflow-dataset-v1.json");
const REPORT_PATH = path.join(__dirname, "report.json");
const RAW_GEMINI_PATH = path.join(__dirname, "last-gemini-raw.json");
const rawGeminiLogs = [];

function tokenize(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2 && !["the", "and", "for", "with", "should", "need", "want", "page", "pages", "must"].includes(w));
}

function semanticMatch(expectedPhrase, findings) {
  const tokens = tokenize(expectedPhrase);
  if (tokens.length === 0) return true;
  const hay = findings.map((f) => `${f.title} ${f.value || ""} ${f.quote || ""} ${f.reason || ""}`).join(" ").toLowerCase();
  return tokens.some((t) => hay.includes(t));
}

async function callGeminiHandler(text) {
  return new Promise((resolve) => {
    let statusCode = 200;
    const req = {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "127.0.0.1" },
      body: { text }
    };
    const res = {
      status(code) {
        statusCode = code;
        return this;
      },
      json(payload) {
        resolve({ statusCode, payload });
      }
    };
    analyzeHandler(req, res).catch((err) => resolve({ statusCode: 500, payload: { error: err.message } }));
  });
}

async function evaluateCase(tc) {
  const reasons = [];
  let res;

  if (MODE === "gemini") {
    const { statusCode, payload } = await callGeminiHandler(tc.input);
    if (statusCode !== 200 || !payload || payload.error) {
      rawGeminiLogs.push({ id: tc.id, input: tc.input, rawResponse: payload, finalResult: null, removedQuotes: [], apiError: payload?.error || `HTTP ${statusCode}` });
      return {
        id: tc.id,
        category: tc.category,
        passed: false,
        reasons: [`Gemini API failed (status ${statusCode}): ${payload?.error || "unknown error"}`]
      };
    }
    res = Clariflow.verifyAndBuild(payload, tc.input);
    rawGeminiLogs.push({ id: tc.id, input: tc.input, rawResponse: payload, finalResult: res, removedQuotes: res.verification?.removed || [], apiError: null });
  } else {
    res = Clariflow.analyze(tc.input);
  }

  const exp = tc.expected || {};

  // 1. Non-project gate check
  if (exp.gate === "reject_non_project_request") {
    if (res.state !== "no_request") {
      reasons.push(`Expected gate to reject (no_request), got state="${res.state}"`);
    }
    return { id: tc.id, category: tc.category, passed: reasons.length === 0, reasons };
  }

  if (res.state === "no_request") {
    reasons.push(`Input was wrongly rejected by gate as no_request`);
    return { id: tc.id, category: tc.category, passed: false, reasons };
  }

  // 2. Exact quote verification
  for (const f of res.findings) {
    if (f.quote && !Clariflow.verifyQuote(f.quote, tc.input)) {
      reasons.push(`Quote "${f.quote}" on "${f.title}" does not match original input`);
    }
  }

  // 3. Confirmed coverage
  const confirmed = res.findings.filter((f) => f.status === "confirmed");
  for (const c of exp.confirmed || []) {
    if (!semanticMatch(c, confirmed)) {
      reasons.push(`Missing Confirmed expectation: "${c}"`);
    }
  }

  // 4. Unclear coverage
  const unclear = res.findings.filter((f) => f.status === "unclear");
  for (const u of exp.unclear || []) {
    if (!semanticMatch(u, unclear)) {
      reasons.push(`Missing Unclear expectation: "${u}"`);
    }
  }

  // 5. Missing coverage
  const missing = res.findings.filter((f) => f.status === "missing");
  for (const m of exp.missing || []) {
    if (!semanticMatch(m, [...missing, ...unclear])) {
      reasons.push(`Missing Missing-item expectation: "${m}"`);
    }
  }

  // 6. Explicit exclusions must not be confirmed deliverables
  for (const ex of exp.explicitly_excluded || []) {
    const wronglyConfirmed = confirmed.some(
      (f) => f.category !== "constraint" && semanticMatch(ex, [f])
    );
    if (wronglyConfirmed) {
      reasons.push(`Explicitly excluded item "${ex}" was marked as Confirmed deliverable`);
    }
  }

  // 7. Must not invent (require all meaningful tokens for multi-word forbidden phrases)
  for (const inv of exp.must_not_invent || []) {
    const invTokens = tokenize(inv);
    const invented = confirmed.some((f) => {
      const hay = `${f.title} ${f.value || ""} ${f.quote || ""}`.toLowerCase();
      if (invTokens.length <= 1) return invTokens.length === 1 && hay.includes(invTokens[0]);
      return invTokens.every((t) => hay.includes(t));
    });
    if (invented) {
      reasons.push(`Invented forbidden requirement: "${inv}"`);
    }
  }

  return { id: tc.id, category: tc.category, passed: reasons.length === 0, reasons };
}

async function main() {
  const dataset = JSON.parse(fs.readFileSync(DATASET_PATH, "utf8"));
  const results = [];

  for (let i = 0; i < dataset.test_cases.length; i++) {
    const tc = dataset.test_cases[i];
    const r = await evaluateCase(tc);
    results.push(r);
    if (DELAY_MS > 0 && i < dataset.test_cases.length - 1) {
      await new Promise((resolve) => setTimeout(resolve, DELAY_MS));
    }
  }

  const total = results.length;
  const passed = results.filter((r) => r.passed).length;
  const failed = total - passed;
  const passPct = ((passed / total) * 100).toFixed(1);

  const catFailures = {};
  for (const r of results) {
    if (!r.passed) {
      catFailures[r.category] = (catFailures[r.category] || 0) + 1;
    }
  }
  const topFailingCategories = Object.entries(catFailures)
    .sort((a, b) => b[1] - a[1])
    .map(([category, count]) => ({ category, count }));

  const report = {
    dataset: dataset.dataset_name,
    mode: MODE,
    timestamp: new Date().toISOString(),
    summary: { total, passed, failed, passPercentage: `${passPct}%` },
    topFailingCategories,
    results
  };

  fs.writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2));

  if (MODE === "gemini" && rawGeminiLogs.length > 0) {
    if (fs.existsSync(RAW_GEMINI_PATH)) {
      const ts = new Date().toISOString().replace(/[:.]/g, "-");
      fs.copyFileSync(RAW_GEMINI_PATH, path.join(__dirname, `last-gemini-raw.${ts}.json`));
    }
    fs.writeFileSync(RAW_GEMINI_PATH, JSON.stringify(rawGeminiLogs, null, 2));
  }

  console.log(`\n=== Clariflow Evaluation Report (${MODE.toUpperCase()} MODE) ===`);
  console.log(`Total: ${total} | Passed: ${passed} | Failed: ${failed} | Pass Rate: ${passPct}%`);
  if (topFailingCategories.length) {
    console.log(`Top Failing Categories:`, topFailingCategories.map((c) => `${c.category} (${c.count})`).join(", "));
  }
  console.log(`\nIndividual Results:`);
  for (const r of results) {
    console.log(`  ${r.passed ? "PASS" : "FAIL"} [${r.id}] (${r.category})${r.reasons.length ? " -> " + r.reasons.join("; ") : ""}`);
  }
  console.log(`\nReport saved to: tests/report.json`);
}

main();
