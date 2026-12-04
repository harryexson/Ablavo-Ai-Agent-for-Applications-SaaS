// Offscreen document: owns the MediaRecorder because service workers cannot use getUserMedia.
let recorder = null;
let chunks = [];
let streams = [];

chrome.runtime.onMessage.addListener(async (msg) => {
  if (msg.kind === "offscreen-start") {
    const tab = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { mandatory: { chromeMediaSource: "tab", chromeMediaSourceId: msg.streamId } },
    });
    streams = [tab];
    const tracks = [...tab.getVideoTracks()];
    if (msg.withAudio) {
      // Optional microphone, only when the user ticked the box. The browser shows its own prompt.
      const mic = await navigator.mediaDevices.getUserMedia({ audio: true });
      streams.push(mic);
      tracks.push(...mic.getAudioTracks());
    }
    chunks = [];
    recorder = new MediaRecorder(new MediaStream(tracks), { mimeType: "video/webm;codecs=vp8,opus" });
    recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    recorder.start(1000);
  } else if (msg.kind === "offscreen-stop" && recorder) {
    const r = recorder;
    recorder = null;
    r.onstop = () => {
      const url = URL.createObjectURL(new Blob(chunks, { type: "video/webm" }));
      streams.forEach((s) => s.getTracks().forEach((t) => t.stop()));
      streams = [];
      chrome.runtime.sendMessage({ kind: "offscreen-done", url, startedAt: msg.startedAt });
    };
    r.stop();
  }
});
