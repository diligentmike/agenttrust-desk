/**
 * AgentTrust Desk — Open Agentic Web MVP Profile 0.3 Spec Auditor & Trust Verifier
 * Zero-dependency ES module usable in both modern browsers and Node.js (>=20).
 */

export const SPEC_VERSION = "MVP Profile 0.3";

/**
 * Normalize and validate an http(s) site URL.
 * Returns a clean origin+basePath URL ending with "/".
 */
export function normalizeSiteUrl(rawUrl) {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) {
    throw new Error("URL must be a non-empty string.");
  }
  let candidate = rawUrl.trim();
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(candidate)) {
    candidate = "https://" + candidate;
  }
  const parsed = new URL(candidate);
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("Only http:// and https:// URLs are supported.");
  }
  parsed.hash = "";
  parsed.search = "";
  if (!parsed.pathname.endsWith("/")) {
    // If pathname looks like a file (e.g. /agent-manifest.json), strip filename
    const lastSegment = parsed.pathname.split("/").pop() || "";
    if (lastSegment.includes(".")) {
      parsed.pathname = parsed.pathname.slice(0, parsed.pathname.lastIndexOf("/") + 1);
    } else {
      parsed.pathname += "/";
    }
  }
  return parsed.href;
}

/**
 * Compute deterministic SHA-256 hex digest using Web Crypto (works in browsers & Node >=20).
 */
export async function computeSha256Hex(text) {
  const input = typeof text === "string" ? text : JSON.stringify(text);
  const bytes = new TextEncoder().encode(input);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Canonicalize a JSON value with sorted keys for deterministic hashing.
 */
export function canonicalJson(value) {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return "[" + value.map(canonicalJson).join(",") + "]";
  }
  const keys = Object.keys(value).sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalJson(value[k])).join(",") + "}";
}

function check(id, category, title, status, weight, detail, remediation = "") {
  return { id, category, title, status, weight, detail, remediation };
}

const SECRET_PATTERNS = [
  /sk-[A-Za-z0-9_-]{20,}/,
  /ghp_[A-Za-z0-9]{20,}/,
  /AIza[0-9A-Za-z-_]{25,}/,
  /xox[baprs]-[0-9A-Za-z-]{10,}/
];

/**
 * Evaluate an agent-manifest.json object against Open Agentic Web MVP Profile 0.3.
 */
export function evaluateManifest(manifest, sourceUrl = "") {
  const checks = [];
  if (!manifest || typeof manifest !== "object" || Array.isArray(manifest)) {
    checks.push(check("manifest_json", "Manifest", "Valid JSON object", "fail", 15, "agent-manifest.json is missing or not a JSON object.", "Publish a valid JSON object at /agent-manifest.json and /.well-known/agent-manifest.json."));
    return checks;
  }

  checks.push(check("manifest_json", "Manifest", "Valid agent-manifest.json", "pass", 10, `Parsed manifest from ${sourceUrl || "target site"}.`));

  // Brand
  if (typeof manifest.brand === "string" && manifest.brand.trim().length > 0) {
    checks.push(check("manifest_brand", "Manifest", "Site brand declared", "pass", 5, `Brand: "${manifest.brand.trim()}".`));
  } else {
    checks.push(check("manifest_brand", "Manifest", "Site brand declared", "warn", 5, "Missing top-level 'brand' string.", "Add a human-readable 'brand' field to agent-manifest.json."));
  }

  // Networks array
  const networks = Array.isArray(manifest.networks) ? manifest.networks : [];
  if (networks.length > 0 && networks.every((n) => n && typeof n.name === "string" && typeof n.front_man === "string" && typeof n.hocon === "string")) {
    checks.push(check(
      "manifest_networks",
      "Manifest",
      "Networks & front-man declared",
      "pass",
      15,
      `Declares ${networks.length} network(s): ${networks.map((n) => `${n.name} (front: ${n.front_man})`).join(", ")}.`
    ));
  } else {
    checks.push(check(
      "manifest_networks",
      "Manifest",
      "Networks & front-man declared",
      "fail",
      15,
      "networks[] is missing or lacks name, front_man, or hocon path.",
      "Define at least one entry in networks[] with name, front_man, and hocon pointing to your .network.json."
    ));
  }

  // BYOK / LLM Router posture
  const router = manifest.llm_router;
  const deployment = manifest.deployment || {};
  if (router && typeof router === "object" && (router.byok_router || router.base_url || deployment.direct_byok)) {
    checks.push(check(
      "byok_control",
      "Privacy & Control",
      "Visitor BYOK / LLM router configured",
      "pass",
      10,
      `Router: ${router.byok_router || router.base_url || "direct BYOK"}; mock=${Boolean(router.mock)}.`
    ));
  } else {
    checks.push(check(
      "byok_control",
      "Privacy & Control",
      "Visitor BYOK / LLM router configured",
      "warn",
      10,
      "No llm_router or direct_byok declaration found.",
      "Add llm_router with base_url/byok_router so visitors control which LLM provider and key they use."
    ));
  }

  // Peer policy
  const peerPolicy = manifest.peer_policy;
  if (peerPolicy && typeof peerPolicy === "object" && (peerPolicy.mode === "closed" || peerPolicy.mode === "open")) {
    const allowedCount = Array.isArray(manifest.allowed_peers) ? manifest.allowed_peers.length : 0;
    checks.push(check(
      "peer_policy",
      "Safety",
      "Explicit peer_policy declared",
      "pass",
      10,
      `Peer policy mode="${peerPolicy.mode}", allowed_peers=${allowedCount}.`
    ));
  } else {
    checks.push(check(
      "peer_policy",
      "Safety",
      "Explicit peer_policy declared",
      "warn",
      10,
      "Missing peer_policy.mode ('closed' or 'open').",
      "Declare peer_policy ({ mode: 'closed', deny_origins: [] }) to make cross-origin calls explicit."
    ));
  }

  // Browser-side static runtime
  if (deployment.self_contained_runtime === true || deployment.mode === "static") {
    checks.push(check(
      "browser_runtime",
      "Architecture",
      "Browser-executed static runtime",
      "pass",
      10,
      `Deployment mode="${deployment.mode || "static"}", self_contained_runtime=${Boolean(deployment.self_contained_runtime)}.`
    ));
  } else {
    checks.push(check(
      "browser_runtime",
      "Architecture",
      "Browser-executed static runtime",
      "warn",
      10,
      "deployment.self_contained_runtime / mode='static' not explicitly set.",
      "Set deployment: { mode: 'static', self_contained_runtime: true }."
    ));
  }

  // Actions & bridge metadata
  const actions = manifest.actions;
  if (actions && typeof actions === "object" && Array.isArray(actions.agentTools) && actions.agentTools.length > 0) {
    checks.push(check(
      "actions_declared",
      "Capabilities",
      "Site actions & bridge declared",
      "pass",
      10,
      `Exposes ${actions.agentTools.length} agent tool(s): ${actions.agentTools.join(", ")}.`
    ));
  } else {
    checks.push(check(
      "actions_declared",
      "Capabilities",
      "Site actions & bridge declared",
      "warn",
      10,
      "No manifest.actions.agentTools declared (read-only/chat-only network).",
      "Register website actions via site-actions.js and list them under actions.agentTools."
    ));
  }

  // Secret leak scan
  const rawStr = JSON.stringify(manifest);
  const leaked = SECRET_PATTERNS.some((re) => re.test(rawStr));
  if (!leaked) {
    checks.push(check("no_secrets_manifest", "Safety", "No embedded API keys in manifest", "pass", 10, "Scanned manifest JSON; no secret token patterns detected."));
  } else {
    checks.push(check("no_secrets_manifest", "Safety", "No embedded API keys in manifest", "fail", 10, "Detected a string matching an API key pattern in public manifest!", "Remove all credentials from public JSON artifacts immediately."));
  }

  return checks;
}

/**
 * Evaluate a resolved .network.json artifact against MVP Profile 0.3.
 */
export function evaluateNetwork(network, manifest = null) {
  const checks = [];
  if (!network || typeof network !== "object" || Array.isArray(network)) {
    checks.push(check("network_json", "Network Graph", "Valid resolved .network.json", "fail", 15, "Resolved network definition is missing or not a JSON object.", "Build your HOCON file into a resolved .network.json with build_network.mjs."));
    return { checks, topology: { agents: [], edges: [], websiteTools: [], peerUrls: [] } };
  }

  const tools = Array.isArray(network.tools) ? network.tools : [];
  if (tools.length === 0) {
    checks.push(check("network_tools", "Network Graph", "Agent nodes defined", "fail", 15, "network.tools[] is empty.", "Define at least one front-man agent node inside tools[]."));
    return { checks, topology: { agents: [], edges: [], websiteTools: [], peerUrls: [] } };
  }

  const llmNodes = tools.filter((t) => t && !t.toolbox && !(typeof t.name === "string" && t.name.startsWith("website_")));
  const agentNames = new Set(llmNodes.map((t) => t?.name).filter(Boolean));
  const frontMan = manifest?.networks?.[0]?.front_man || llmNodes[0]?.name || tools[0]?.name;
  const frontPresent = agentNames.has(frontMan);

  checks.push(check(
    "network_front_man",
    "Network Graph",
    "Front-man agent present in graph",
    frontPresent ? "pass" : "fail",
    10,
    frontPresent
      ? `Front-man "${frontMan}" verified among ${llmNodes.length} LLM agent node(s) (plus ${tools.length - llmNodes.length} toolbox action(s)).`
      : `Declared front_man "${frontMan}" not found in network.tools[].`,
    frontPresent ? "" : "Ensure manifest networks[0].front_man matches a tool name in .network.json."
  ));

  const edges = [];
  const websiteTools = new Set();
  const peerUrls = new Set();
  const agents = llmNodes.map((node) => {
    const childTools = Array.isArray(node.tools) ? node.tools : [];
    for (const child of childTools) {
      if (typeof child !== "string") continue;
      if (child.startsWith("website_")) {
        websiteTools.add(child);
      } else if (/^https?:\/\//i.test(child)) {
        peerUrls.add(child);
      } else if (agentNames.has(child)) {
        edges.push({ from: node.name, to: child });
      }
    }
    return {
      name: node.name || "unnamed",
      isFrontMan: node.name === frontMan,
      description: node.function?.description || "",
      toolCount: childTools.length,
      tools: childTools
    };
  });

  const hasInstructions = llmNodes.length > 0 && llmNodes.every((t) => typeof t.instructions === "string" && t.instructions.trim().length > 20);
  checks.push(check(
    "network_instructions",
    "Network Graph",
    "Data-only grounded agent instructions",
    hasInstructions ? "pass" : "warn",
    5,
    hasInstructions
      ? `All ${llmNodes.length} LLM agent node(s) carry non-empty declarative instructions.`
      : "One or more LLM agent nodes have missing or very short instructions.",
    hasInstructions ? "" : "Give every agent node clear grounding rules and scope boundaries in instructions."
  ));

  const rawNet = JSON.stringify(network);
  const netSecretLeak = SECRET_PATTERNS.some((re) => re.test(rawNet));
  checks.push(check(
    "no_secrets_network",
    "Safety",
    "No embedded secrets in network JSON",
    netSecretLeak ? "fail" : "pass",
    5,
    netSecretLeak
      ? "Detected a string matching an API key pattern in .network.json!"
      : "Scanned .network.json; data-only graph with no embedded credentials.",
    netSecretLeak ? "Strip all API keys from .network.json." : ""
  ));

  return {
    checks,
    topology: {
      frontMan,
      agents,
      edges,
      websiteTools: Array.from(websiteTools),
      peerUrls: Array.from(peerUrls)
    }
  };
}

/**
 * Compute deterministic 0-100 Trust & Conformance Score from checks.
 */
export function computeTrustScore(checks) {
  let maxWeight = 0;
  let earned = 0;
  let pass = 0;
  let warn = 0;
  let fail = 0;

  for (const c of checks) {
    maxWeight += c.weight;
    if (c.status === "pass") {
      earned += c.weight;
      pass += 1;
    } else if (c.status === "warn") {
      earned += c.weight * 0.5;
      warn += 1;
    } else {
      fail += 1;
    }
  }

  const score = maxWeight > 0 ? Math.round((earned / maxWeight) * 100) : 0;
  let grade = "F";
  if (score >= 95 && fail === 0) grade = "A+";
  else if (score >= 88 && fail === 0) grade = "A";
  else if (score >= 75) grade = "B";
  else if (score >= 60) grade = "C";
  else if (score >= 40) grade = "D";

  return { score, grade, pass, warn, fail, total: checks.length };
}

async function fetchJsonSafe(url, fetchImpl) {
  try {
    const res = await fetchImpl(url, { headers: { Accept: "application/json" } });
    const acao = res.headers?.get ? res.headers.get("access-control-allow-origin") : null;
    if (!res.ok) {
      return { ok: false, status: res.status, acao, data: null, error: `HTTP ${res.status}` };
    }
    const text = await res.text();
    const data = JSON.parse(text);
    return { ok: true, status: res.status, acao, data, rawText: text, error: null };
  } catch (err) {
    return { ok: false, status: 0, acao: null, data: null, error: err?.message || String(err) };
  }
}

/**
 * Live browser/Node auditor for any public Open Agentic Web site.
 */
export async function auditAgenticSite(rawUrl, fetchImpl = globalThis.fetch) {
  const baseUrl = normalizeSiteUrl(rawUrl);
  const startedAt = new Date().toISOString();
  const checks = [];

  // 1. Try /agent-manifest.json and /.well-known/nsdeploy.json (plus /.well-known/agent-manifest.json)
  const rootManifestUrl = new URL("agent-manifest.json", baseUrl).href;
  const nsdeployUrl = new URL(".well-known/nsdeploy.json", baseUrl).href;
  const wellKnownManifestUrl = new URL(".well-known/agent-manifest.json", baseUrl).href;

  const [rootRes, nsRes, wkRes] = await Promise.all([
    fetchJsonSafe(rootManifestUrl, fetchImpl),
    fetchJsonSafe(nsdeployUrl, fetchImpl),
    fetchJsonSafe(wellKnownManifestUrl, fetchImpl)
  ]);

  const manifestRes = rootRes.ok ? rootRes : wkRes;
  const manifestUrl = rootRes.ok ? rootManifestUrl : wellKnownManifestUrl;

  if (nsRes.ok || wkRes.ok) {
    const foundUrl = nsRes.ok ? nsdeployUrl : wellKnownManifestUrl;
    checks.push(check("well_known", "Discovery", ".well-known discovery endpoint reachable", "pass", 10, `Fetched ${foundUrl} (HTTP 200).`));
  } else if (rootRes.ok) {
    checks.push(check("well_known", "Discovery", ".well-known discovery endpoint reachable", "warn", 10, `Neither /.well-known/nsdeploy.json nor /.well-known/agent-manifest.json was reachable; fell back to /agent-manifest.json.`, "Generate .well-known/nsdeploy.json using build_network.mjs."));
  } else {
    checks.push(check("well_known", "Discovery", "Agent manifest reachable over CORS", "fail", 10, `Could not fetch /agent-manifest.json (${rootRes.error}) or .well-known discovery files.`, "Host agent-manifest.json and .well-known/nsdeploy.json with Access-Control-Allow-Origin: *."));
  }

  // CORS check
  const acaoHeader = manifestRes.acao;
  if (manifestRes.ok) {
    if (acaoHeader === "*" || (acaoHeader && acaoHeader.length > 0)) {
      checks.push(check("cors_header", "Interoperability", "CORS Access-Control-Allow-Origin enabled", "pass", 10, `Header Access-Control-Allow-Origin: ${acaoHeader}.`));
    } else {
      checks.push(check("cors_header", "Interoperability", "CORS Access-Control-Allow-Origin enabled", "warn", 10, "Manifest fetched, but Access-Control-Allow-Origin header was not exposed (same-origin or restricted CORS).", "Add Access-Control-Allow-Origin: * to public agent files so peer sites can call your agents."));
    }
  }

  const manifest = manifestRes.data;
  checks.push(...evaluateManifest(manifest, manifestUrl));

  // 2. Fetch resolved network JSON if declared
  let network = null;
  let networkUrl = null;
  let topology = { frontMan: null, agents: [], edges: [], websiteTools: [], peerUrls: [] };

  const hoconRef = manifest?.networks?.[0]?.hocon;
  if (hoconRef) {
    networkUrl = new URL(hoconRef, baseUrl).href;
    const netRes = await fetchJsonSafe(networkUrl, fetchImpl);
    if (netRes.ok) {
      network = netRes.data;
      const evalNet = evaluateNetwork(network, manifest);
      checks.push(...evalNet.checks);
      topology = evalNet.topology;
    } else {
      checks.push(check("network_fetch", "Network Graph", "Resolved .network.json reachable", "fail", 15, `Failed to fetch ${networkUrl}: ${netRes.error}.`, "Ensure the hocon path in agent-manifest.json resolves to a public JSON file with CORS."));
    }
  }

  // 3. Probe cross-origin action bridge if declared
  const bridgeRef = manifest?.actions?.bridge;
  let bridgeReachable = false;
  if (bridgeRef) {
    const bridgeUrl = new URL(bridgeRef, baseUrl).href;
    try {
      const bRes = await fetchImpl(bridgeUrl, { method: "GET" });
      bridgeReachable = bRes.ok;
      checks.push(check(
        "action_bridge",
        "Interoperability",
        "Cross-origin action bridge reachable",
        bRes.ok ? "pass" : "warn",
        5,
        bRes.ok ? `Bridge page reachable at ${bridgeUrl} (HTTP ${bRes.status}).` : `Bridge page returned HTTP ${bRes.status}.`,
        bRes.ok ? "" : "Generate bridge/action-bridge.html with build_network.mjs."
      ));
    } catch (err) {
      checks.push(check("action_bridge", "Interoperability", "Cross-origin action bridge reachable", "warn", 5, `Could not probe bridge: ${err?.message || err}.`, "Ensure bridge/action-bridge.html is hosted with CORS."));
    }
  }

  // 4. Compute deterministic SHA-256 hashes for tamper-evident verification
  const manifestSha256 = manifest ? await computeSha256Hex(canonicalJson(manifest)) : null;
  const networkSha256 = network ? await computeSha256Hex(canonicalJson(network)) : null;
  const bundleSha256 = manifest
    ? await computeSha256Hex(canonicalJson({ baseUrl, manifestSha256, networkSha256 }))
    : null;

  const summary = computeTrustScore(checks);

  return {
    specVersion: SPEC_VERSION,
    auditedAt: startedAt,
    baseUrl,
    brand: manifest?.brand || new URL(baseUrl).hostname,
    manifestUrl: manifestRes.ok ? manifestUrl : null,
    networkUrl,
    bridgeReachable,
    peerCallable: Boolean(manifestRes.ok && network && (acaoHeader === "*" || bridgeReachable)),
    summary,
    hashes: {
      manifestSha256,
      networkSha256,
      bundleSha256
    },
    topology,
    checks
  };
}

/**
 * Create a deterministic, exportable SHA-256 Verification Receipt from an audit report.
 */
export async function createVerificationReceipt(auditReport, note = "") {
  if (!auditReport || !auditReport.baseUrl || !auditReport.summary) {
    throw new Error("A completed audit report is required to issue a verification receipt.");
  }
  const issuedAt = new Date().toISOString();
  const payload = {
    protocol: "agenttrust-receipt/v1",
    specVersion: auditReport.specVersion || SPEC_VERSION,
    issuedAt,
    auditedUrl: auditReport.baseUrl,
    brand: auditReport.brand,
    trustScore: auditReport.summary.score,
    grade: auditReport.summary.grade,
    checksSummary: {
      pass: auditReport.summary.pass,
      warn: auditReport.summary.warn,
      fail: auditReport.summary.fail,
      total: auditReport.summary.total
    },
    hashes: auditReport.hashes,
    note: String(note || "").trim().slice(0, 240)
  };
  const receiptHash = await computeSha256Hex(canonicalJson(payload));
  return {
    receiptId: "rcpt_" + receiptHash.slice(0, 12),
    receiptSha256: receiptHash,
    ...payload
  };
}
