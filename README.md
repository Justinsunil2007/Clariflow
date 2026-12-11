# Clariflow

**Evidence-locked project brief review.**

Clariflow turns vague client messages into structured, evidence-locked project briefs, deliverables checklists, and prioritized client questions — without guessing or fabricating requirements.

## How to Run Locally

No build step or backend is required. Serve the static files with any HTTP server:

```bash
python -m http.server 8080
```

Then open `http://localhost:8080` in your browser.

You can also deploy the folder directly to **Netlify** or **Vercel** as a static site (all asset paths are relative).

## How the Assumption Firewall Works

1. **Extract & Label (`engine.js`)**: The pure rule-based analyzer extracts deliverables, features, quantities, absolute vs. relative dates, budgets, responsibilities, negations, vague terms, and contradictions directly from the client's text.
2. **Verify (`Clariflow.verifyQuote`)**: Before rendering, every `Confirmed` and `Unclear` finding is checked against the original text (normalizing whitespace, case, and smart quotes only).
3. **Firewall Enforcement**: Any item whose quote does not exist verbatim in the original request is removed, and the top verification banner turns red (`"N item(s) removed: unsupported quote"`).

## Readiness Score Formula

Each checklist decision has a deterministic weight:
- **Blocker**: `10`
- **Important**: `5`
- **Nice-to-know**: `2`

`Confirmed` earns full weight, `Unclear` earns half weight (`0.5×`), and `Missing` earns `0`.
$$\text{score} = \text{round}\left(100 \times \frac{\text{earned}}{\text{total}}\right)$$
`gaps` always equals `Unclear + Missing`.

## Running Tests

```bash
node engine.test.js
```

## Gemini AI + Vercel Setup

1. Copy `.env.example` to `.env.local` (which is git-ignored) and set:
   - `GEMINI_API_KEY` — your Google AI Studio Gemini API key
   - `GEMINI_MODEL` — e.g. `gemini-2.5-flash`
2. Run locally with Vercel CLI so `/api/analyze` is active:
   ```bash
   vercel dev
   ```
3. If `/api/analyze` is unavailable, times out (15s), or returns invalid JSON, Clariflow silently falls back to the offline rules engine. Add `?debug=1` to the URL to see which engine (`AI` or `offline`) produced the result.
