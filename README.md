# AgentTrust Desk

**Open Agentic Web Directory, Live MVP Profile 0.3 Spec Auditor, and SHA-256 Trust Verifier.**

- **Live Deployment:** https://agenttrust-desk.vercel.app/
- **Open Agentic Web Manifest:** https://agenttrust-desk.vercel.app/agent-manifest.json
- **Resolved Agent Network:** https://agenttrust-desk.vercel.app/agenttrust_desk.network.json
- **Well-Known Discovery:** https://agenttrust-desk.vercel.app/.well-known/nsdeploy.json
- **License:** MIT

---

## Why AgentTrust Desk?

The Open Agentic Web lets browsers execute portable multi-agent networks published by any website—and lets one agentic website call another across origins. Before a visitor or an autonomous agent trusts an unfamiliar peer site, it needs a fast, verifiable way to answer:

1. **Does this site conform to Open Agentic Web MVP Profile 0.3?** (Public manifest, resolved data-only `.network.json`, CORS headers, BYOK router, explicit `peer_policy`, action bridge, zero embedded API keys.)
2. **What is its agent graph topology?** (Front-man agent, specialist sub-agents, and website/peer tools.)
3. **Has its published manifest or agent graph silently changed since I last verified it?** (Tamper detection via deterministic SHA-256 fingerprints and exportable Verification Receipts.)

**AgentTrust Desk** solves all three **100% in the browser** with zero server-side proxy, zero host-paid LLM calls, and a reusable zero-dependency open-source library + CLI for the entire Open Agentic Web community.

---

## Key Features

- **Live Browser Spec Auditor (Zero Server Proxy):** Fetches and validates `/.well-known/nsdeploy.json`, `/agent-manifest.json`, the resolved `.network.json`, and `/bridge/action-bridge.html` directly from the visitor's browser over CORS, producing a deterministic **0–100 Trust & Conformance Score (Grade A+–F)** with per-check PASS/WARN/FAIL evidence and remediation steps.
- **Agent Network Topology Inspector:** Visualizes the audited site's front-man agent, sub-agents, and declared `website_*` / peer tools.
- **SHA-256 Trust Watchlist & Tamper Detection:** Pin audited sites locally in the browser with canonicalized SHA-256 hashes of their manifest and network JSON; re-verify at any time to detect silent drift.
- **Exportable Verification Receipts:** Mint timestamped, SHA-256-hashed `agenttrust-receipt/v1` JSON snapshots (gated by an explicit browser confirmation dialog when invoked by the AI agent).
- **Curated Open Agentic Web Directory:** Search and filter real public Open Agentic Web sites (sourced from `cognizant-ai-labs/agentic-web/docs/agentic_websites.md`) and audit any entry live in one click.
- **3-Agent Open Agentic Web Network (BYOK):** Powered by the official Cognizant Open Agentic Web browser runtime (`runtime/`):
  - `trust_desk_coordinator` (front-man) — routes requests, invokes 5 schema-validated `website_*` actions, and delegates to specialist agents.
  - `spec_auditor_agent` — analyzes MVP Profile 0.3 audit findings and provides concrete remediation steps.
  - `directory_matcher_agent` — ranks peer-callable directory sites for a stated capability need.
- **Reusable Community Library & CLI (`lib/oaw-auditor.mjs` & `bin/oaw-audit.mjs`):** Zero-dependency ES module usable in both modern browsers and Node.js (>=20), plus a CLI tool for CI pipelines and local development.

---

## Architecture

```
agenttrust-desk/
├── index.html                    # Main Open Agentic Web app + assistant mount
├── styles.css                    # Self-contained developer-grade dark UI
├── app.js                        # Browser UI controller (auditor, directory, watchlist, receipts)
├── site.js                       # Official Open Agentic Web browser runtime mount + confirmation dialog
├── site-actions.js               # 5 schema-validated website_* actions (read / write / irreversible)
├── agenttrust_desk.hocon         # 3-agent network source definition
├── agenttrust_desk.network.json  # Resolved data-only network JSON (built via build_network.mjs)
├── agent-manifest.json           # Public Open Agentic Web manifest
├── agent-mcp.json                # Generated MCP metadata
├── .well-known/                  # nsdeploy.json & nsdeploy-agent.json discovery endpoints
├── bridge/                       # Cross-origin action-bridge.html & manifest
├── runtime/                      # Official Cognizant Open Agentic Web browser runtime (unchanged)
├── lib/oaw-auditor.mjs           # Reusable zero-dependency browser + Node.js auditor library
├── bin/oaw-audit.mjs             # Community CLI auditor (oaw-audit <url> [--json])
├── data/directory.js             # Curated directory of public Open Agentic Web sites
├── tests/                        # Automated Node.js test suite (node --test)
└── vercel.json                   # Static hosting with Access-Control-Allow-Origin: *
```

---

## Quick Start & Community CLI

Requirements: Node.js >= 20 (zero external npm dependencies).

```bash
# Run the automated test suite
npm test

# Audit any live Open Agentic Web site from the terminal
node bin/oaw-audit.mjs https://agenttrust-desk.vercel.app/
node bin/oaw-audit.mjs https://guildstreet.site/ --json

# Serve locally with CORS headers (or any static server)
npx serve . --cors
```

### Programmatic Usage (Browser or Node.js)

```js
import { auditAgenticSite, createVerificationReceipt } from "./lib/oaw-auditor.mjs";

const report = await auditAgenticSite("https://agenttrust-desk.vercel.app/");
console.log(report.summary); // { score: 100, grade: "A+", pass: 14, warn: 0, fail: 0, total: 14 }

const receipt = await createVerificationReceipt(report, "Verified before peer delegation");
console.log(receipt.receiptId, receipt.receiptSha256);
```

---

## Verification & Conformance Results

All checks verified on Dec 19, 2026:

- **Automated Unit & Artifact Tests (`npm test`):** 6/6 passing (`node --test tests/*.test.mjs`).
- **Official Cognizant Open Agentic Web Conformance Checker (`conformance/check_site.mjs --local-site --scripted-only`):** **PASS** across all Stage 1 published-file and headless Chrome browser criteria:
  - Published files: `S1`, `M1–M5`, `L1`, `N1–N12`, `F1`, `R1` — **PASS**
  - Browser runtime & actions: `P1`, `P3`, `P4` (irreversible confirmation dialog verified), `P5`, `P6` (visitor key sent only to model router) — **PASS**
- **Live Production Audit (`node bin/oaw-audit.mjs https://agenttrust-desk.vercel.app/`):** **100/100 (Grade A+)** — 14 pass, 0 warn, 0 fail, `HTTP/2 200`, `Access-Control-Allow-Origin: *`.
- **Live External Peer Audit (`node bin/oaw-audit.mjs https://guildstreet.site/`):** **100/100 (Grade A+)** — 14 pass, 0 warn, 0 fail.
