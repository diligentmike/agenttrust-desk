/**
 * AgentTrust Desk — Open Agentic Web Site Actions
 * Registers schema-validated actions for the browser runtime and cross-origin action bridge.
 */
import { App } from "./app.js";

export class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.getDeskStateAction());
    actions.register(SiteActions.auditAgenticSiteAction());
    actions.register(SiteActions.searchDirectoryAction());
    actions.register(SiteActions.saveToWatchlistAction());
    actions.register(SiteActions.issueVerificationReceiptAction());
  }

  static getDeskStateAction() {
    return {
      name: "get_desk_state",
      description: "Read the current AgentTrust Desk state: directory entries, latest live audit report (if any), saved Trust Watchlist with pinned SHA-256 hashes, and issued Verification Receipts.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false
      },
      execute: () => App.page.getState()
    };
  }

  static auditAgenticSiteAction() {
    return {
      name: "audit_agentic_site",
      description: "Run a live browser-side Open Agentic Web MVP Profile 0.3 conformance audit against a public site URL over CORS. Pass 'self' to audit AgentTrust Desk itself.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["url"],
        properties: {
          url: {
            type: "string",
            description: "Public http(s) URL of the Open Agentic Web site to audit, or 'self' for this site."
          }
        }
      },
      execute: async (args) => {
        const target = args?.url === "self" ? window.location.href : args?.url;
        return App.page.runAudit(target);
      }
    };
  }

  static searchDirectoryAction() {
    return {
      name: "search_directory",
      description: "Search and filter the curated Open Agentic Web directory by keyword, tag, or peer-callability.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          query: {
            type: "string",
            description: "Optional text query matching site name, category, description, or tags."
          },
          tag: {
            type: "string",
            description: "Optional capability tag filter (e.g. 'trust', 'auditing', 'marketplace', 'accessibility', 'arbiter')."
          },
          peerCallableOnly: {
            type: "boolean",
            description: "If true, return only sites marked as peer-callable."
          }
        }
      },
      execute: (args) => App.page.searchDirectory(args || {})
    };
  }

  static saveToWatchlistAction() {
    return {
      name: "save_to_watchlist",
      description: "Pin the latest audited site (with its SHA-256 manifest and network hashes) to the visitor's local Trust Watchlist for tamper monitoring.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          url: {
            type: "string",
            description: "Optional audited site URL. Defaults to the latest audited site."
          }
        }
      },
      execute: (args) => App.page.pinToWatchlist(args?.url)
    };
  }

  static issueVerificationReceiptAction() {
    return {
      name: "issue_verification_receipt",
      description: "Issue an immutable, SHA-256-hashed Verification Receipt for the latest audited site and append it to the session audit log. Requires visitor confirmation.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          note: {
            type: "string",
            maxLength: 240,
            description: "Optional auditor note to include inside the signed receipt payload."
          }
        }
      },
      execute: async (args) => App.page.issueReceipt(args?.note || "")
    };
  }
}

export function registerActions(actions) {
  SiteActions.registerActions(actions);
}
