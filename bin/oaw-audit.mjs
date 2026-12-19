#!/usr/bin/env node
/**
 * oaw-audit — Open Agentic Web MVP Profile 0.3 CLI Auditor
 * Usage: node bin/oaw-audit.mjs <https://site-url> [--json]
 */
import { auditAgenticSite } from "../lib/oaw-auditor.mjs";

const args = process.argv.slice(2);
const jsonMode = args.includes("--json");
const target = args.find((a) => !a.startsWith("-"));

if (!target) {
  console.error("Usage: oaw-audit <url> [--json]");
  process.exit(2);
}

try {
  const report = await auditAgenticSite(target);
  if (jsonMode) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(`\nAgentTrust Desk · Open Agentic Web Auditor (${report.specVersion})`);
    console.log(`Target: ${report.baseUrl}`);
    console.log(`Brand:  ${report.brand}`);
    console.log(`Score:  ${report.summary.score}/100 (Grade ${report.summary.grade}) — ${report.summary.pass} pass, ${report.summary.warn} warn, ${report.summary.fail} fail`);
    console.log(`Manifest SHA-256: ${report.hashes.manifestSha256 || "n/a"}`);
    console.log(`Network  SHA-256: ${report.hashes.networkSha256 || "n/a"}\n`);
    for (const c of report.checks) {
      const icon = c.status === "pass" ? "PASS" : c.status === "warn" ? "WARN" : "FAIL";
      console.log(`  [${icon}] (${c.category}) ${c.title}: ${c.detail}`);
      if (c.remediation) console.log(`         -> Fix: ${c.remediation}`);
    }
    console.log("");
  }
  process.exit(report.summary.fail > 0 ? 1 : 0);
} catch (err) {
  console.error("Audit error:", err?.message || err);
  process.exit(2);
}
