/**
 * Curated directory of real public Open Agentic Web sites.
 * Source: https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/agentic_websites.md (verified Dec 19, 2026)
 * Each entry can be audited live in the browser via CORS with zero server proxy.
 */
export const DIRECTORY_SOURCE = "cognizant-ai-labs/agentic-web (docs/agentic_websites.md, Dec 19, 2026)";

export const DIRECTORY_ENTRIES = [
  {
    id: "agenttrust-desk-self",
    name: "AgentTrust Desk (This Site)",
    url: "__SELF__",
    category: "Trust & Spec Auditor",
    tags: ["auditing", "discovery", "trust", "developer-tools"],
    peerCallable: true,
    description: "Browser-native Open Agentic Web MVP Profile 0.3 conformance auditor, SHA-256 manifest tamper detector, and peer capability directory."
  },
  {
    id: "guild-street",
    name: "Guild Street",
    url: "https://guildstreet.site/",
    category: "Marketplace & Team Builder",
    tags: ["marketplace", "multi-agent", "peer-callable"],
    peerCallable: true,
    description: "Asks each freelancer's own agentic site, builds teams, and settles price and terms via Tally House arbiter."
  },
  {
    id: "tally-house-arbiter",
    name: "Tally House (Guild Street Arbiter)",
    url: "https://arbiter.guildstreet.site/",
    category: "Trust & Settlement Arbiter",
    tags: ["arbiter", "trust", "peer-callable"],
    peerCallable: true,
    description: "Public arbiter any agentic site can call to settle buyer cap and seller sealed terms in deterministic 2.5% steps."
  },
  {
    id: "accessrelay",
    name: "AccessRelay",
    url: "https://coordinator-peach.vercel.app/",
    category: "Accessibility Planner",
    tags: ["accessibility", "planning", "peer-callable"],
    peerCallable: true,
    description: "Plans outings for wheelchair users by reading public venue accessibility pages in the browser and consulting peer museum/cafe agents."
  }
];
