import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { evaluateManifest, evaluateNetwork, computeTrustScore } from "../lib/oaw-auditor.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");

test("All required Open Agentic Web MVP Profile 0.3 artifacts exist and pass self-audit", () => {
  const requiredFiles = [
    "index.html",
    "agent-manifest.json",
    "agenttrust_desk.hocon",
    "agenttrust_desk.network.json",
    "agent-mcp.json",
    ".well-known/nsdeploy.json",
    ".well-known/nsdeploy-agent.json",
    "bridge/action-bridge.html",
    "runtime/index.js",
    "site.js",
    "site-actions.js",
    "app.js",
    "vercel.json",
    "LICENSE"
  ];
  for (const rel of requiredFiles) {
    assert.ok(fs.existsSync(path.join(ROOT, rel)), `Missing required artifact: ${rel}`);
  }

  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "agent-manifest.json"), "utf8"));
  const network = JSON.parse(fs.readFileSync(path.join(ROOT, "agenttrust_desk.network.json"), "utf8"));

  const mChecks = evaluateManifest(manifest, "agent-manifest.json");
  const { checks: nChecks, topology } = evaluateNetwork(network, manifest);
  const score = computeTrustScore([...mChecks, ...nChecks]);

  assert.equal(score.fail, 0, `Unexpected failures: ${JSON.stringify([...mChecks, ...nChecks].filter(c => c.status === "fail"))}`);
  assert.equal(score.score, 100);
  assert.equal(score.grade, "A+");
  assert.equal(topology.frontMan, "trust_desk_coordinator");
  assert.equal(topology.agents.length, 3); // 3 LLM agents (5 website_* toolbox actions parsed into websiteTools)
  assert.equal(topology.websiteTools.length, 5);
});
