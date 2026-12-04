const go = document.getElementById("go");
const msg = document.getElementById("msg");
const mic = document.getElementById("mic");
let recording = false;

const render = (events = 0) => {
  go.textContent = recording ? "Stop and save" : "Start recording";
  go.className = recording ? "stop" : "";
  mic.disabled = recording;
  msg.textContent = recording ? `Recording… ${events} step${events === 1 ? "" : "s"} captured` : msg.textContent;
};

chrome.runtime.sendMessage({ kind: "popup-status" }, (s) => { recording = !!(s && s.recording); render(s && s.events); });

go.addEventListener("click", async () => {
  msg.textContent = "";
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !tab.id) { msg.textContent = "No active tab."; return; }
  const kind = recording ? "popup-stop" : "popup-start";
  chrome.runtime.sendMessage({ kind, tabId: tab.id, withAudio: mic.checked }, (r) => {
    if (r && r.ok === false) { msg.textContent = r.error || "Something went wrong."; return; }
    recording = !recording;
    if (!recording) msg.textContent = "Saved. Review the files before sharing them.";
    render();
  });
});
