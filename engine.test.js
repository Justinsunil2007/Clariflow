const assert = require("assert");
const Clariflow = require("./engine.js");

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log(`PASS: ${name}`);
  } catch (err) {
    console.error(`FAIL: ${name}\n`, err.message);
    process.exitCode = 1;
  }
}

function checkInvariants(res) {
  assert(res && typeof res === "object", "Result must be an object");
  assert(res.readiness.score >= 0 && res.readiness.score <= 100, `Score out of range: ${res.readiness.score}`);
  for (const f of res.findings) {
    if (f.status === "confirmed") {
      assert(f.quote && f.quote.length > 0, `Confirmed finding ${f.id} lacks a quote`);
    }
    if (f.quote) {
      assert(Clariflow.verifyQuote(f.quote, res.original), `Quote "${f.quote}" not found in original`);
    }
  }
}

test("Input Gate: greetings, noise, empty -> no_request", () => {
  for (const txt of ["hi hello", "hello", "test", "asdf qwer", "", "???"]) {
    const res = Clariflow.analyze(txt);
    assert.strictEqual(res.state, "no_request", `Expected no_request for "${txt}", got ${res.state}`);
  }
});

test("Thin-request mode: gen a website", () => {
  const res = Clariflow.analyze("gen a website");
  checkInvariants(res);
  assert.strictEqual(res.state, "thin");
  assert(res.readiness.score <= 25, `Thin readiness must be <= 25, got ${res.readiness.score}`);
  assert(res.findings.some((f) => f.status === "confirmed" && /website/i.test(f.quote)));
});

test("Generic term: gen a dynamic website -> dynamic is Unclear", () => {
  const res = Clariflow.analyze("gen a dynamic website");
  checkInvariants(res);
  assert(res.findings.some((f) => f.status === "unclear" && /dynamic/i.test(f.quote)));
});

test("Tech mention without role: gen a website with aws", () => {
  const res = Clariflow.analyze("gen a website with aws");
  checkInvariants(res);
  assert(res.findings.some((f) => f.status === "confirmed" && /aws/i.test(f.quote)));
  assert(res.findings.some((f) => f.status === "unclear" && /Role of AWS not stated/i.test(f.title)));
});

test("SaaS audience ambiguity: build me saas product for a coffee shop", () => {
  const res = Clariflow.analyze("build me saas product for a coffee shop");
  checkInvariants(res);
  assert(res.findings.some((f) => f.status === "unclear" && /Used by one business or sold to many/i.test(f.title)));
});

test("Security & generic product: build a product which should contain some high level security", () => {
  const res = Clariflow.analyze("build a product which should contain some high level security");
  checkInvariants(res);
  assert(!res.findings.some((f) => f.status === "confirmed" && f.category === "deliverable"));
  assert(res.findings.some((f) => f.status === "unclear" && /high level security/i.test(f.quote)));
});

test("Verification layer: fabricated quote is demoted, null quote blocked", () => {
  const aiMock = {
    state: "ok",
    project_type: "website",
    findings: [
      { id: "f1", status: "confirmed", category: "deliverable", title: "Website", quote: "website", reason: "stated", priority: "blocker", options: [] },
      { id: "f2", status: "confirmed", category: "feature", title: "Fake AI claim", quote: "blockchain login", reason: "hallucinated", priority: "important", options: [] },
      { id: "f3", status: "confirmed", category: "budget", title: "Null quote claim", quote: null, reason: "hallucinated", priority: "blocker", options: [] }
    ]
  };
  const res = Clariflow.verifyAndBuild(aiMock, "Build a modern website");
  assert.strictEqual(res.verification.passed, false);
  assert.strictEqual(res.verification.removed.length, 2);
  assert(!res.findings.some((f) => f.status === "confirmed" && f.id === "f2"));
  assert(!res.findings.some((f) => f.status === "confirmed" && f.id === "f3"));
});

test("Invariants over 200 random strings", () => {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789 .,!?\n$₹";
  for (let i = 0; i < 200; i++) {
    let s = "";
    const len = Math.floor(Math.random() * 120);
    for (let j = 0; j < len; j++) s += chars[Math.floor(Math.random() * chars.length)];
    checkInvariants(Clariflow.analyze(s));
  }
});

console.log(`\nTotal passed: ${passed}`);
