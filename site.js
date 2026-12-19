/**
 * AgentTrust Desk — Browser Runtime Mount
 * Boots the official Open Agentic Web browser runtime and wires visitor confirmation dialogs.
 */
import { App } from "./app.js";
import { ChatFollow } from "./chat-follow.js";

export class AssistantMount {
  static GREETING = "Welcome to AgentTrust Desk. I can audit any public Open Agentic Web site against MVP Profile 0.3, search our curated directory of callable peer sites, pin sites to your SHA-256 Trust Watchlist, and issue verifiable audit receipts.";

  static DIALOGS = {
    issue_verification_receipt: {
      title: "Issue SHA-256 Verification Receipt?",
      sentence: "This will mint an immutable, timestamped SHA-256 Verification Receipt for the currently audited site and append it to your session audit log.",
      confirm: "Issue receipt",
      decline: "Keep inspecting"
    }
  };

  static async start() {
    const status = document.querySelector("#assistant-status");
    const siteBase = new URL("./", import.meta.url).href;
    try {
      const { boot } = await import("./runtime/index.js");
      const booted = await boot("#agent-app", {
        originUrl: siteBase,
        sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href
      });
      AssistantMount.engine = booted.engine;
      AssistantMount.defaultReview = booted.engine.onActionConfirm;
      booted.engine.onActionConfirm = AssistantMount.review;
      ChatFollow.start(document.querySelector("#agent-app"));
      const needsKey = !booted.engine.mock && !booted.engine.apiKey;
      if (status) {
        status.textContent = needsKey
          ? "Runtime loaded (MVP Profile 0.3). Add your own LLM API key in AI model settings below to chat — or use the live auditor & directory above without a key."
          : "AgentTrust Desk runtime connected.";
      }
      if (!needsKey && typeof booted.engine.addAssistantMessage === "function") {
        booted.engine.addAssistantMessage(AssistantMount.GREETING);
      }
      return booted.engine;
    } catch (error) {
      if (status) {
        status.textContent = "Assistant runtime unavailable; the interactive auditor and directory remain fully functional.";
      }
      console.error("Assistant startup failed", error);
      return null;
    }
  }

  static review(actionName, args) {
    const cfg = AssistantMount.DIALOGS[actionName];
    if (!cfg) {
      return AssistantMount.defaultReview
        ? AssistantMount.defaultReview(actionName, args)
        : Promise.resolve(true);
    }
    const latest = App.page?.getState?.().latestAudit;
    const targetSummary = latest
      ? `${latest.brand} (${latest.baseUrl}) — Score ${latest.summary.score}/100 (Grade ${latest.summary.grade})`
      : "No site audited yet";

    return new Promise((resolve) => {
      const dialog = document.createElement("dialog");
      dialog.className = "confirm-dialog";
      dialog.innerHTML = `
        <h3>${cfg.title}</h3>
        <p>${cfg.sentence}</p>
        <div class="confirm-meta"><strong>Target:</strong> ${targetSummary}</div>
        ${args?.note ? `<div class="confirm-meta"><strong>Note:</strong> ${String(args.note).replace(/</g, "&lt;")}</div>` : ""}
        <div class="confirm-actions">
          <button type="button" class="btn-secondary" data-choice="no">${cfg.decline}</button>
          <button type="button" class="btn-primary" data-choice="yes">${cfg.confirm}</button>
        </div>
      `;
      dialog.addEventListener("click", (e) => {
        const btn = e.target.closest("button[data-choice]");
        if (!btn) return;
        const ok = btn.dataset.choice === "yes";
        dialog.close();
        dialog.remove();
        resolve(ok);
      });
      dialog.addEventListener("cancel", () => {
        dialog.remove();
        resolve(false);
      });
      document.body.appendChild(dialog);
      dialog.showModal();
    });
  }
}

window.addEventListener("DOMContentLoaded", () => {
  AssistantMount.start();
});
