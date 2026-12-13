# Clariflow

**"Clariflow doesn't guess. It asks."**

Clariflow is an evidence-locked project brief review platform for freelancers and small teams. It takes raw, unstructured client messages—from chat, email, or notes—and separates what is explicitly confirmed from what is unclear or missing, without ever inventing client requirements.

## Live Demo

**[Try Clariflow Live](https://clariflow-app-orpin.vercel.app/)**

---

## Table of Contents

- [The Problem](#the-problem)
- [The Solution](#the-solution)
- [Key Features](#key-features)
- [How Clariflow Works](#how-clariflow-works)
- [Technology Stack](#technology-stack)
- [System Architecture](#system-architecture)
- [AI Analysis and Fallback Mechanism](#ai-analysis-and-fallback-mechanism)
- [Benchmarking and Evaluation](#benchmarking-and-evaluation)
- [User Guide — How to Use Clariflow](#user-guide--how-to-use-clariflow)
- [Project Structure](#project-structure)
- [Limitations](#limitations)
- [License](#license)

---

## The Problem

Clients rarely send complete specifications. Instead, project requests arrive as informal messages or emails containing:

- **Vague descriptions** (*"make it modern, clean, and impressive"*)
- **Missing functionality** (no mention of payment methods, user roles, or content ownership)
- **Unclear responsibilities** (who provides copy, images, domain, or hosting)
- **Unspecified deadlines** (*"ASAP"*, *"quickly"*, *"next month"*)
- **Contradictory requirements** (*"exactly 5 pages"* followed by 6 named pages)
- **Undefined expectations** (reference products like *"an app like Uber"* without a feature list)

Acting on assumptions leads to scope creep, inaccurate estimates, and costly rework.

---

## The Solution

Clariflow converts an unstructured client request into a structured, editable project brief while enforcing a strict **Assumption Firewall**:

- **Separate Confirmed from Unclear:** Only explicitly stated, unhedged details are marked `Confirmed`.
- **Identify Missing Requirements:** Surfaces domain-relevant gaps (e.g., budget, deadline, payment provider, platform targets).
- **Preserve Exact Evidence:** Every `Confirmed` and `Unclear` finding is tied to a verbatim quote from the client's words.
- **Ask Targeted Questions:** Generates prioritized clarification questions (`Blocker`, `Important`, `Nice-to-know`) in both Friendly and Formal tones.
- **Never Invent Scope:** Unsupported claims or paraphrased quotes are blocked or demoted before reaching the brief.

---

## Key Features

- **Natural-Language Request Analysis:** Accepts pasted emails, chat threads, or multi-paragraph messages up to 8,000 characters.
- **Confirmed / Unclear / Missing Classification:** Categorizes every extracted point with exact status badges and counts.
- **Source-Quote Verification (Assumption Firewall):** Checks every quote character-for-character against the original text; unsupported quotes are removed or demoted.
- **Vague-Language Detection & Translator:** Flags subjective terms (*modern*, *simple*, *ASAP*, *quickly*, *impressive*) and offers concrete options to propose to the client.
- **Contradiction & Exclusion Handling:** Detects conflicting quantities/dates (e.g., *"3 user roles"* with 4 named roles) and preserves explicit exclusions (*"Do not include a blog"*) as constraints rather than deliverables.
- **At-a-Glance Summary & Readiness Score:** Displays *What they want built*, *When*, *Budget*, and *Biggest risk*, alongside a `0–100` Readiness ring gauge (`Not ready`, `Needs answers`, `Ready to start`).
- **Risk Preview:** Highlights the top 3 open gaps that could cause rework if development starts immediately.
- **Editable Project Brief & Checklist:** Auto-growing document fields for the brief and an interactive checklist where only `Confirmed` items can be ticked.
- **Tone-Switched Clarification Questions:** Prioritized client questions with a `Friendly` / `Formal` toggle and one-click `Copy top 5` or `Copy all`.
- **Iterative Follow-Up Analysis:** Paste client replies under *"Client sent more? Add it here"* to re-run the full analysis, resolve gaps, and detect new contradictions.
- **On-Device Persistence & Export:** Automatically saves the active session in `localStorage` (`clariflow:v1`) and supports copying as plain text, Markdown, or email, or downloading `.md` / `.txt` files.
- **Silent Offline Fallback:** If the AI service is unavailable or times out, Clariflow seamlessly falls back to its local rule-based engine.

---

## How Clariflow Works

1. **Input & Relevance Gate:** `Clariflow.analyzeAsync()` validates length and runs `hasRequestSignal()` to reject greetings, recipes, or gibberish before any API call.
2. **Gemini Extraction:** Valid requests are sent to `/api/analyze`, which calls the Gemini API (`temperature: 0`, structured JSON schema) to extract findings, contradictions, and questions.
3. **Local Rule Engine:** `Clariflow.analyze()` runs deterministically in the browser to extract deliverables, features, dates, budgets, negations, and domain-specific Missing items.
4. **Verification & Hybrid Merge:** `Clariflow.verifyAndBuild()` verifies every Gemini quote against the original text, preserves `contradictions[]`, and merges Gemini and local findings without letting unsupported claims become `Confirmed`.
5. **Generation & Presentation:** Deterministically computes the Readiness score, Risk preview, Project Brief, Checklist, and Questions, then renders them in the 3-tab workspace (`Analysis`, `Brief & Checklist`, `Questions`).

```mermaid
flowchart TD
    A["Client Request"] --> B{"Relevance Gate<br/>hasRequestSignal()"}
    B -- "No request" --> C["Empty State (no_request)"]
    B -- "Valid request" --> D["/api/analyze (Gemini API)"]
    B --> E["Local Rule Engine<br/>Clariflow.analyze()"]
    D -- "JSON response" --> F["Verification & Hybrid Merge<br/>verifyAndBuild()"]
    D -- "Timeout / Error" --> E
    E --> F
    F --> G["Assumption Firewall<br/>verifyQuote()"]
    G --> H["Readiness Score, Brief,<br/>Checklist & Questions"]
```

---

## Technology Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | HTML5, CSS3, Vanilla JavaScript (ES6+) |
| **Analysis Engine** | Hybrid: Rule-based JS engine (`engine.js`) + Google Gemini REST API |
| **Production Model** | `gemini-3.1-flash-lite` (configured via `GEMINI_MODEL`) |
| **Serverless API** | Vercel Serverless Functions (`api/analyze.js`, Node.js) |
| **Data Persistence** | Browser `localStorage` (`clariflow:v1`, on-device only) |
| **Hosting & Deployment** | Vercel |
| **Testing** | Node.js custom evaluation runner (`tests/run-tests.js`) & `engine.test.js` |

---

## System Architecture

```mermaid
flowchart LR
    UI["index.html + styles.css + app.js"] --> ENG["engine.js<br/>(Gate, Local Rules, Firewall, Merge)"]
    ENG -- "POST /api/analyze" --> API["api/analyze.js<br/>(Rate Limit, Timeout, Schema)"]
    API -- "x-goog-api-key" --> GEM["Google Gemini API"]
    UI -- "Autosave" --> LS["Browser localStorage (clariflow:v1)"]
```

- **[index.html](index.html) & [styles.css](styles.css):** Three-stage interface (Intro splash screen, Input page, and 3-tab Output workspace).
- **[app.js](app.js):** Manages state, DOM rendering from the verified `Result` object, offset-based phrase highlighting, follow-up message blocks, `localStorage` persistence, and `.md`/`.txt` Blob exports.
- **[engine.js](engine.js):** Pure-function analysis engine (`analyze`, `analyzeAsync`, `analyzeConversationAsync`, `verifyAndBuild`, `verifyQuote`).
- **[api/analyze.js](api/analyze.js):** `POST`-only serverless endpoint with per-IP rate limiting (10 req/min, 100 req/day), control-character stripping, 15-second timeout, and structured JSON output.
- **[tests/](tests/):** Automated 30-case evaluation suite (`run-tests.js`) and saved benchmark reports.

---

## AI Analysis and Fallback Mechanism

Clariflow uses a **hybrid AI + deterministic verification** model:

1. **Gemini API Integration:** `/api/analyze.js` sends the client's text to Google's Gemini `generateContent` endpoint using the model specified in `GEMINI_MODEL` at `temperature: 0` with a strict `responseSchema`. The API key is read exclusively on the server from `GEMINI_API_KEY`.
2. **Assumption Firewall:** `verifyAndBuild()` checks every `quote` returned by Gemini against the original text (`verifyQuote()`). Any paraphrased or fabricated quote is dropped or demoted.
3. **Hybrid Merge:** Verified Gemini findings are merged with `engine.js` deterministic findings—preserving genuine contradictions, explicit exclusions, and domain-specific `Missing` items.
4. **Offline Fallback:** If `/api/analyze` times out, hits a rate limit, or returns an error/invalid JSON, `analyzeAsync()` silently falls back to `Clariflow.analyze(text)`. Because the offline engine is rule-based, it may extract fewer nuanced semantic details than Gemini, but it still enforces the same quote-verification and zero-assumption rules.

---

## Benchmarking and Evaluation

Clariflow is evaluated against **`clariflow-dataset-v1.json`**, a 30-case regression dataset covering basic websites, vague requests, contradictions, negations, follow-up messages, prompt injection, ambiguous dates/pronouns, and non-project inputs.

- **Local Mode (`--mode=local`):** Tests `Clariflow.analyze()` with zero API calls (`23/30`, `76.7%`).
- **Gemini Hybrid Mode (`--mode=gemini`):** Calls `/api/analyze` + `Clariflow.verifyAndBuild()`. API errors, timeouts, and offline fallbacks are strictly counted as **failures**.

**Production Model (`gemini-3.1-flash-lite`) Benchmark Results:**
- **Passed:** `30 / 30` (`100%`)
- **API Errors:** `0`
- **Offline Fallbacks:** `0`
- **Regressions:** `0` (verified in `tests/report-standard-lite.json` and `tests/report-post-fixes-lite.json`)

*(The `gemini-3.1-flash-lite-preview` model also previously achieved `30/30` in `tests/report-30-30.json`; `gemini-3.1-flash-lite` is the current production model.)*

> **Note:** These results reflect performance on the 30-case evaluation dataset and do not guarantee 100% accuracy on every possible real-world request.

---

## User Guide — How to Use Clariflow

1. **Open Clariflow:** Visit **[https://clariflow-app-orpin.vercel.app/](https://clariflow-app-orpin.vercel.app/)**. After the brief intro animation, the Input page opens automatically.
2. **Enter a Request:** Paste your client's email or chat message into the text box, or click one of the sample chips to try it out.
3. **Analyze:** Click **Analyze request →**.
4. **Review Analysis:**
   - Check **At a glance** for *What they want built*, *When*, *Budget*, and *Biggest risk*.
   - Use the **All / Confirmed / Unclear / Missing** filters, search bar, or **Blockers only** toggle to inspect findings.
   - Click any finding card to jump to its exact highlighted quote in **Client's words**, or click a vague term to pick a concrete option.
5. **Check Readiness & Risks:** Review the **Readiness** score (`0–100`) and **Risk preview** in the right column.
6. **Add Follow-Up Replies:** If the client sends more details, paste them into **Client sent more? Add it here** and click **Add and re-check**.
7. **Edit & Export:** Switch to **Brief & Checklist** to edit the brief inline and tick off confirmed items, or **Questions** to switch between `Friendly` and `Formal` tones and copy/download your outputs (`.md` or `.txt`).

---

## Project Structure

```text
Clariflow/
├── api/
│   └── analyze.js                  # Vercel serverless function (Gemini REST API)
├── assets/
│   └── logo.png                    # Clariflow logo
├── tests/
│   ├── run-tests.js                # 30-case evaluation runner (local & gemini modes)
│   ├── report-30-30.json           # Preview model 30/30 baseline report
│   ├── report-standard-lite.json   # Standard Lite 30/30 baseline report
│   └── report-post-fixes-lite.json # Post-fixes Standard Lite 30/30 report
├── .env.example                    # Environment variable template (no secrets)
├── .gitignore
├── clariflow-dataset-v1.json       # 30-case evaluation dataset
├── engine.js                       # Core rule engine, Assumption Firewall & hybrid merge
├── engine.test.js                  # Unit & invariant tests
├── index.html                      # Application markup
├── styles.css                      # Application styling
├── vercel.json                     # Vercel static root configuration
└── README.md
```

---

## Limitations

- **Gemini API Dependence:** Full semantic extraction (such as subtle implicit requirements) relies on the Gemini API; when offline or rate-limited, Clariflow falls back to deterministic rules.
- **Rule-Based Fallback Limits:** The local engine cannot infer domain-specific nuances outside its defined patterns and lexicons.
- **Ambiguity Requires Human Confirmation:** Clariflow intentionally leaves vague, hedged, or contradictory items as `Unclear` rather than guessing.
- **Dataset Scope:** The 30-case benchmark covers common freelance scenarios and does not exhaustively represent all industries.

---

## License

No `LICENSE` file is currently included in this repository. All rights reserved by the project owner unless a license is added.
