/**
 * AgentTrust Desk — Interactive Browser Application Controller
 * Drives the Live Spec Auditor, Directory, Trust Watchlist (with tamper detection),
 * and SHA-256 Verification Receipts. Shared by both the page UI and site-actions.js.
 */
import {
  auditAgenticSite,
  createVerificationReceipt,
  SPEC_VERSION
} from "./lib/oaw-auditor.mjs";
import { DIRECTORY_ENTRIES, DIRECTORY_SOURCE } from "./data/directory.js";

const WATCHLIST_KEY = "agenttrust_watchlist_v1";
const RECEIPTS_KEY = "agenttrust_receipts_v1";

function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function shortHash(h) {
  if (!h) return "n/a";
  return h.slice(0, 12) + "…" + h.slice(-8);
}

class DeskPage {
  constructor() {
    this.latestAudit = null;
    this.auditHistory = [];
    this.watchlist = this.loadStorage(WATCHLIST_KEY, []);
    this.receipts = this.loadStorage(RECEIPTS_KEY, []);
    this.activeTag = "all";
    this.searchQuery = "";
    this.peerOnly = false;
  }

  loadStorage(key, fallback) {
    try {
      const raw = window.localStorage?.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : fallback;
    } catch {
      return fallback;
    }
  }

  saveStorage(key, value) {
    try {
      window.localStorage?.setItem(key, JSON.stringify(value));
    } catch {
      // Ignore storage quota / private-mode errors
    }
  }

  resolveDirectory() {
    const selfUrl = new URL("./", window.location.href).href;
    return DIRECTORY_ENTRIES.map((e) => ({
      ...e,
      url: e.url === "__SELF__" ? selfUrl : e.url
    }));
  }

  getState() {
    return {
      specVersion: SPEC_VERSION,
      directorySource: DIRECTORY_SOURCE,
      directory: this.resolveDirectory(),
      latestAudit: this.latestAudit,
      watchlist: this.watchlist,
      receipts: this.receipts
    };
  }

  searchDirectory({ query = "", tag = "", peerCallableOnly = false } = {}) {
    const q = String(query || "").trim().toLowerCase();
    const t = String(tag || "").trim().toLowerCase();
    const entries = this.resolveDirectory().filter((item) => {
      if (peerCallableOnly && !item.peerCallable) return false;
      if (t && t !== "all" && !item.tags.map((x) => x.toLowerCase()).includes(t)) return false;
      if (q) {
        const hay = [item.name, item.category, item.description, item.url, ...item.tags]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return { ok: true, count: entries.length, source: DIRECTORY_SOURCE, entries };
  }

  async runAudit(rawUrl) {
    const inputEl = document.querySelector("#audit-url-input");
    const btnEl = document.querySelector("#audit-submit-btn");
    const statusEl = document.querySelector("#audit-status");
    const targetUrl = String(rawUrl || inputEl?.value || "").trim();

    if (!targetUrl) {
      return { ok: false, reason: "Please enter a public http(s) Open Agentic Web URL to audit." };
    }
    if (inputEl) inputEl.value = targetUrl;
    if (btnEl) btnEl.disabled = true;
    if (statusEl) {
      statusEl.textContent = `Auditing ${targetUrl} directly from your browser over CORS…`;
      statusEl.className = "status-banner status-loading";
    }

    try {
      const report = await auditAgenticSite(targetUrl);
      this.latestAudit = report;
      this.auditHistory.unshift(report);
      if (this.auditHistory.length > 20) this.auditHistory.pop();

      // Check watchlist tamper status if this site is already pinned
      const pinned = this.watchlist.find((w) => w.baseUrl === report.baseUrl);
      let tamperStatus = null;
      if (pinned) {
        const unchanged =
          pinned.manifestSha256 === report.hashes.manifestSha256 &&
          pinned.networkSha256 === report.hashes.networkSha256;
        pinned.lastCheckedAt = report.auditedAt;
        pinned.tamperStatus = unchanged ? "verified-unchanged" : "changed-detected";
        this.saveStorage(WATCHLIST_KEY, this.watchlist);
        tamperStatus = pinned.tamperStatus;
      }

      this.renderAuditReport(report, tamperStatus);
      this.renderWatchlist();

      if (statusEl) {
        const tamperNote = tamperStatus === "changed-detected"
          ? " ⚠ Watchlist hash changed since pinning!"
          : tamperStatus === "verified-unchanged"
            ? " · Watchlist SHA-256 unchanged."
            : "";
        statusEl.textContent = `Audit complete: ${report.brand} scored ${report.summary.score}/100 (Grade ${report.summary.grade}).${tamperNote}`;
        statusEl.className = report.summary.fail > 0 ? "status-banner status-warn" : "status-banner status-ok";
      }

      return { ok: true, report, tamperStatus };
    } catch (err) {
      const reason = err?.message || String(err);
      if (statusEl) {
        statusEl.textContent = `Audit failed: ${reason}`;
        statusEl.className = "status-banner status-err";
      }
      return { ok: false, reason };
    } finally {
      if (btnEl) btnEl.disabled = false;
    }
  }

  pinToWatchlist(optionalUrl) {
    const report = optionalUrl
      ? this.auditHistory.find((r) => r.baseUrl === optionalUrl) || this.latestAudit
      : this.latestAudit;

    if (!report) {
      return { ok: false, reason: "Run a live audit first before pinning a site to the Trust Watchlist." };
    }

    const entry = {
      baseUrl: report.baseUrl,
      brand: report.brand,
      score: report.summary.score,
      grade: report.summary.grade,
      manifestSha256: report.hashes.manifestSha256,
      networkSha256: report.hashes.networkSha256,
      pinnedAt: new Date().toISOString(),
      lastCheckedAt: report.auditedAt,
      tamperStatus: "verified-unchanged"
    };

    const existingIdx = this.watchlist.findIndex((w) => w.baseUrl === entry.baseUrl);
    if (existingIdx >= 0) {
      this.watchlist[existingIdx] = entry;
    } else {
      this.watchlist.unshift(entry);
    }
    this.saveStorage(WATCHLIST_KEY, this.watchlist);
    this.renderWatchlist();
    return { ok: true, entry, watchlistCount: this.watchlist.length };
  }

  removeFromWatchlist(baseUrl) {
    this.watchlist = this.watchlist.filter((w) => w.baseUrl !== baseUrl);
    this.saveStorage(WATCHLIST_KEY, this.watchlist);
    this.renderWatchlist();
  }

  async issueReceipt(note = "") {
    if (!this.latestAudit) {
      return { ok: false, reason: "Run a live audit first before issuing a Verification Receipt." };
    }
    const receipt = await createVerificationReceipt(this.latestAudit, note);
    this.receipts.unshift(receipt);
    if (this.receipts.length > 25) this.receipts.pop();
    this.saveStorage(RECEIPTS_KEY, this.receipts);
    this.renderReceipts();
    return { ok: true, receipt, receiptCount: this.receipts.length };
  }

  downloadJson(filename, data) {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  renderAuditReport(report, tamperStatus) {
    const container = document.querySelector("#audit-results");
    if (!container) return;

    const gradeClass = report.summary.score >= 88 && report.summary.fail === 0
      ? "grade-good"
      : report.summary.score >= 65
        ? "grade-mid"
        : "grade-bad";

    const agentsHtml = report.topology.agents.length > 0
      ? report.topology.agents.map((ag) => `
          <div class="graph-node ${ag.isFrontMan ? "graph-node-front" : ""}">
            <div class="graph-node-header">
              <span class="node-name">${esc(ag.name)}</span>
              ${ag.isFrontMan ? '<span class="pill pill-emerald">front_man</span>' : '<span class="pill pill-slate">sub-agent</span>'}
            </div>
            <p class="node-desc">${esc(ag.description || "Agent node")}</p>
            ${ag.tools.length > 0
              ? `<div class="node-tools">${ag.tools.map((t) => `<span class="tool-chip">${esc(t)}</span>`).join("")}</div>`
              : '<div class="node-tools"><span class="tool-chip muted">leaf specialist</span></div>'}
          </div>
        `).join("")
      : '<p class="muted">No agent graph topology parsed (manifest or .network.json unreachable).</p>';

    const checksHtml = report.checks.map((c) => `
      <li class="check-row check-${esc(c.status)}">
        <div class="check-main">
          <span class="badge badge-${esc(c.status)}">${esc(c.status.toUpperCase())}</span>
          <div>
            <div class="check-title"><strong>${esc(c.title)}</strong> <span class="check-cat">${esc(c.category)}</span></div>
            <div class="check-detail">${esc(c.detail)}</div>
            ${c.remediation ? `<div class="check-fix">Fix: ${esc(c.remediation)}</div>` : ""}
          </div>
        </div>
      </li>
    `).join("");

    container.innerHTML = `
      <div class="report-card">
        <div class="report-header">
          <div>
            <div class="eyebrow">Live Conformance Report · ${esc(report.specVersion)}</div>
            <h3>${esc(report.brand)}</h3>
            <div class="report-url">${esc(report.baseUrl)}</div>
          </div>
          <div class="score-box ${gradeClass}">
            <div class="score-num">${report.summary.score}<span>/100</span></div>
            <div class="score-grade">Grade ${esc(report.summary.grade)}</div>
          </div>
        </div>

        <div class="metrics-strip">
          <div class="metric"><span>Checks</span><strong>${report.summary.pass} pass · ${report.summary.warn} warn · ${report.summary.fail} fail</strong></div>
          <div class="metric"><span>Peer Callable</span><strong>${report.peerCallable ? "Yes (CORS + JSON)" : "Limited / Unverified"}</strong></div>
          <div class="metric"><span>Manifest SHA-256</span><code title="${esc(report.hashes.manifestSha256 || "")}">${esc(shortHash(report.hashes.manifestSha256))}</code></div>
          <div class="metric"><span>Network SHA-256</span><code title="${esc(report.hashes.networkSha256 || "")}">${esc(shortHash(report.hashes.networkSha256))}</code></div>
        </div>

        ${tamperStatus ? `
          <div class="tamper-alert ${tamperStatus === "verified-unchanged" ? "tamper-ok" : "tamper-changed"}">
            ${tamperStatus === "verified-unchanged"
              ? "SHA-256 Watchlist Check: Remote manifest and network JSON match your pinned hashes."
              : "SHA-256 Watchlist Alert: Remote manifest or network JSON changed since you pinned this site!"}
          </div>
        ` : ""}

        <div class="report-actions">
          <button type="button" class="btn-secondary" id="btn-pin-latest">Pin to Watchlist</button>
          <button type="button" class="btn-primary" id="btn-issue-receipt">Issue SHA-256 Receipt</button>
          <button type="button" class="btn-ghost" id="btn-export-report">Download JSON Report</button>
        </div>

        <div class="sub-block">
          <h4>Agent Network Topology (${report.topology.agents.length} node${report.topology.agents.length === 1 ? "" : "s"}, ${report.topology.websiteTools.length} website tool${report.topology.websiteTools.length === 1 ? "" : "s"})</h4>
          <div class="graph-grid">${agentsHtml}</div>
        </div>

        <div class="sub-block">
          <h4>Specification Conformance Checks (${report.checks.length})</h4>
          <ul class="check-list">${checksHtml}</ul>
        </div>
      </div>
    `;

    container.querySelector("#btn-pin-latest")?.addEventListener("click", () => {
      this.pinToWatchlist(report.baseUrl);
    });
    container.querySelector("#btn-issue-receipt")?.addEventListener("click", async () => {
      await this.issueReceipt("Issued via AgentTrust Desk browser auditor");
    });
    container.querySelector("#btn-export-report")?.addEventListener("click", () => {
      const slug = report.brand.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "site";
      this.downloadJson(`oaw-audit-${slug}.json`, report);
    });
  }

  renderDirectory() {
    const listEl = document.querySelector("#directory-list");
    if (!listEl) return;
    const { entries } = this.searchDirectory({
      query: this.searchQuery,
      tag: this.activeTag,
      peerCallableOnly: this.peerOnly
    });

    if (entries.length === 0) {
      listEl.innerHTML = '<p class="muted">No directory sites match the current filter.</p>';
      return;
    }

    listEl.innerHTML = entries.map((e) => `
      <article class="dir-card">
        <div class="dir-top">
          <div>
            <h4>${esc(e.name)}</h4>
            <div class="dir-cat">${esc(e.category)}</div>
          </div>
          ${e.peerCallable ? '<span class="pill pill-emerald">Peer Callable</span>' : '<span class="pill pill-slate">Standalone</span>'}
        </div>
        <p class="dir-desc">${esc(e.description)}</p>
        <div class="dir-tags">${e.tags.map((t) => `<span class="tag-chip">#${esc(t)}</span>`).join("")}</div>
        <div class="dir-footer">
          <a href="${esc(e.url)}" target="_blank" rel="noopener noreferrer" class="dir-link">${esc(e.url)}</a>
          <button type="button" class="btn-secondary btn-sm" data-audit-url="${esc(e.url)}">Audit Live</button>
        </div>
      </article>
    `).join("");

    listEl.querySelectorAll("button[data-audit-url]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const url = btn.getAttribute("data-audit-url");
        this.runAudit(url);
        document.querySelector("#auditor")?.scrollIntoView({ behavior: "smooth" });
      });
    });
  }

  renderWatchlist() {
    const el = document.querySelector("#watchlist-items");
    const countEl = document.querySelector("#watchlist-count");
    if (countEl) countEl.textContent = String(this.watchlist.length);
    if (!el) return;

    if (this.watchlist.length === 0) {
      el.innerHTML = '<p class="muted">No sites pinned yet. Audit any site and click "Pin to Watchlist" to track its SHA-256 manifest fingerprint.</p>';
      return;
    }

    el.innerHTML = this.watchlist.map((w) => `
      <div class="watch-item">
        <div class="watch-head">
          <strong>${esc(w.brand)}</strong>
          <span class="pill ${w.tamperStatus === "changed-detected" ? "pill-rose" : "pill-emerald"}">
            ${w.tamperStatus === "changed-detected" ? "Hash Changed!" : `Grade ${esc(w.grade)} (${w.score})`}
          </span>
        </div>
        <div class="watch-url">${esc(w.baseUrl)}</div>
        <div class="watch-hash">Manifest SHA-256: <code>${esc(shortHash(w.manifestSha256))}</code></div>
        <div class="watch-actions">
          <button type="button" class="btn-secondary btn-sm" data-reverify="${esc(w.baseUrl)}">Re-verify Hash</button>
          <button type="button" class="btn-ghost btn-sm" data-remove="${esc(w.baseUrl)}">Remove</button>
        </div>
      </div>
    `).join("");

    el.querySelectorAll("button[data-reverify]").forEach((btn) => {
      btn.addEventListener("click", () => this.runAudit(btn.getAttribute("data-reverify")));
    });
    el.querySelectorAll("button[data-remove]").forEach((btn) => {
      btn.addEventListener("click", () => this.removeFromWatchlist(btn.getAttribute("data-remove")));
    });
  }

  renderReceipts() {
    const el = document.querySelector("#receipts-items");
    const countEl = document.querySelector("#receipts-count");
    if (countEl) countEl.textContent = String(this.receipts.length);
    if (!el) return;

    if (this.receipts.length === 0) {
      el.innerHTML = '<p class="muted">No Verification Receipts issued yet. Run an audit and issue a SHA-256 receipt to create a tamper-evident snapshot.</p>';
      return;
    }

    el.innerHTML = this.receipts.map((r, idx) => `
      <div class="receipt-item">
        <div class="watch-head">
          <code>${esc(r.receiptId)}</code>
          <span class="pill pill-emerald">${r.trustScore}/100 (${esc(r.grade)})</span>
        </div>
        <div class="watch-url">${esc(r.brand)} · ${esc(r.auditedUrl)}</div>
        <div class="watch-hash">Receipt SHA-256: <code>${esc(shortHash(r.receiptSha256))}</code></div>
        <div class="watch-actions">
          <button type="button" class="btn-ghost btn-sm" data-dl-receipt="${idx}">Export JSON</button>
        </div>
      </div>
    `).join("");

    el.querySelectorAll("button[data-dl-receipt]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const r = this.receipts[Number(btn.getAttribute("data-dl-receipt"))];
        if (r) this.downloadJson(`${r.receiptId}.json`, r);
      });
    });
  }

  mount() {
    const form = document.querySelector("#audit-form");
    form?.addEventListener("submit", (e) => {
      e.preventDefault();
      this.runAudit();
    });

    document.querySelector("#btn-audit-self")?.addEventListener("click", () => {
      this.runAudit(new URL("./", window.location.href).href);
    });

    const searchInput = document.querySelector("#dir-search");
    searchInput?.addEventListener("input", (e) => {
      this.searchQuery = e.target.value;
      this.renderDirectory();
    });

    document.querySelectorAll(".tag-filter-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".tag-filter-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        this.activeTag = btn.dataset.tag || "all";
        this.renderDirectory();
      });
    });

    this.renderDirectory();
    this.renderWatchlist();
    this.renderReceipts();

    // Auto-audit self on initial load so visitors immediately see a live, real conformance report
    this.runAudit(new URL("./", window.location.href).href);
  }
}

export const App = {
  page: new DeskPage()
};

if (typeof window !== "undefined" && typeof document !== "undefined") {
  window.addEventListener("DOMContentLoaded", () => {
    App.page.mount();
  });
}
