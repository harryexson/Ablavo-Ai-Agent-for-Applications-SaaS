// Service worker. Receives raw capture facts from the content script, sanitizes them with the same
// code the server-side tests cover, and keeps only the sanitized events. Nothing leaves the browser:
// when the user stops, they get a download of the events and the recording.
import { sanitizeEvent, assertNoSensitiveData } from "./vendor/recorder.js";

let session = null; // { tabId, events: [], startedAt, withAudio }

const setBadge = (text) => chrome.action.setBadgeText({ text });

async function ensureOffscreen() {
  if (await chrome.offscreen.hasDocument()) return;
  await chrome.offscreen.createDocument({ url: "offscreen.html", reasons: ["USER_MEDIA"], justification: "Record the tab the user chose to document." });
}

async function start(tabId, withAudio) {
  if (session) throw new Error("A recording is already running");
  const { blockedHosts = [] } = await chrome.storage.local.get("blockedHosts");
  const streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: tabId });
  await ensureOffscreen();
  session = { tabId, events: [], startedAt: Date.now(), withAudio: !!withAudio, blockedHosts };
  await chrome.scripting.executeScript({ target: { tabId }, files: ["content.js"] });
  chrome.runtime.sendMessage({ kind: "offscreen-start", streamId, withAudio: !!withAudio });
  setBadge("REC");
}

async function stop() {
  if (!session) return;
  const s = session;
  session = null;
  setBadge("");
  try { await chrome.tabs.sendMessage(s.tabId, { kind: "stop-indicator" }); } catch { /* tab closed */ }
  chrome.runtime.sendMessage({ kind: "offscreen-stop", startedAt: s.startedAt });
  const problems = assertNoSensitiveData(s.events);
  if (problems.length) {
    // Refuse to export rather than ship something that still looks sensitive.
    await chrome.storage.local.set({ lastError: `Export blocked: ${problems.slice(0, 3).join("; ")}` });
    return;
  }
  const json = JSON.stringify({ version: 1, startedAt: s.startedAt, events: s.events }, null, 2);
  await chrome.downloads.download({ url: "data:application/json;base64," + btoa(unescape(encodeURIComponent(json))), filename: `ablavo-workflow-${s.startedAt}.json`, saveAs: true });
}

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  (async () => {
    if (msg.kind === "capture" && session && sender.tab && sender.tab.id === session.tabId) {
      const rel = { ...msg.event, at: (msg.event.at - session.startedAt) / 1000 };
      const clean = sanitizeEvent(rel, { blockedHosts: session.blockedHosts });
      if (clean) session.events.push(clean);
    } else if (msg.kind === "popup-start") {
      await start(msg.tabId, msg.withAudio);
      reply({ ok: true });
    } else if (msg.kind === "popup-stop") {
      await stop();
      reply({ ok: true });
    } else if (msg.kind === "popup-status") {
      reply({ recording: !!session, events: session ? session.events.length : 0 });
    } else if (msg.kind === "offscreen-done") {
      await chrome.downloads.download({ url: msg.url, filename: `ablavo-recording-${msg.startedAt}.webm`, saveAs: true });
    }
  })().catch((err) => reply({ ok: false, error: String(err && err.message || err) }));
  return true;
});

// If the recorded tab navigates, keep recording it (the content script is re-injected by the user's
// next Start); if it closes, stop.
chrome.tabs.onRemoved.addListener((id) => { if (session && session.tabId === id) stop(); });
