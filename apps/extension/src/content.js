// Injected into the active tab only after the user presses Start (activeTab + scripting).
// It reports facts about the element that was used: tag, registered id, role, label, input type.
// It never reads `.value`, `.checked` or the text the user typed, so there is nothing sensitive for the
// service worker or the upload to leak. The service worker sanitizes again before storing anything.
(() => {
  if (window.__ablavoRecorder) return;
  window.__ablavoRecorder = true;

  const send = (event) => {
    try {
      chrome.runtime.sendMessage({ kind: "capture", event });
    } catch {
      /* the extension was reloaded; stop quietly */
    }
  };

  const labelOf = (el) => {
    const aria = el.getAttribute("aria-label");
    if (aria) return aria;
    if (el.id) {
      const l = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      if (l && l.textContent) return l.textContent;
    }
    const wrap = el.closest("label");
    if (wrap && wrap.textContent) return wrap.textContent;
    const tag = el.tagName.toLowerCase();
    // Visible text is only used for buttons and links; for form controls the label above is used.
    if (tag === "button" || tag === "a" || el.getAttribute("role") === "button") return el.textContent || "";
    return el.getAttribute("placeholder") || el.getAttribute("title") || "";
  };

  const targetOf = (node) => {
    const el = node instanceof Element ? node.closest("[data-ablavo-id],button,a,input,select,textarea,[role=button]") || node : null;
    if (!el) return null;
    const t = {
      tag: el.tagName.toLowerCase(),
      label: (labelOf(el) || "").replace(/\s+/g, " ").trim().slice(0, 120),
    };
    const id = el.getAttribute("data-ablavo-id");
    if (id) t.id = id;
    const role = el.getAttribute("role");
    if (role) t.role = role;
    if (el instanceof HTMLInputElement) t.inputType = el.type;
    if (el.getAttribute("name")) t.name = el.getAttribute("name");
    if (el.getAttribute("autocomplete")) t.autocomplete = el.getAttribute("autocomplete");
    if (el.hasAttribute("data-ablavo-sensitive")) t.sensitive = true;
    return t;
  };

  const now = () => Date.now();
  document.addEventListener("click", (e) => { const t = targetOf(e.target); if (t) send({ type: "click", at: now(), target: t }); }, true);
  document.addEventListener("change", (e) => { const t = targetOf(e.target); if (t) send({ type: "input", at: now(), target: t }); }, true);
  document.addEventListener("submit", (e) => { const t = targetOf(e.target); if (t) send({ type: "submit", at: now(), target: t }); }, true);
  send({ type: "navigate", at: now(), url: location.href, title: document.title });

  // Always-visible indicator: recording is never covert.
  const badge = document.createElement("div");
  badge.textContent = "● Recording a workflow";
  badge.setAttribute("role", "status");
  badge.style.cssText = "position:fixed;z-index:2147483647;top:8px;right:8px;padding:6px 10px;border-radius:999px;background:#b42318;color:#fff;font:600 12px system-ui,sans-serif;box-shadow:0 1px 4px rgba(0,0,0,.3);pointer-events:none";
  document.documentElement.appendChild(badge);
  chrome.runtime.onMessage.addListener((m) => { if (m && m.kind === "stop-indicator") { badge.remove(); window.__ablavoRecorder = false; } });
})();
