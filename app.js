const voiceSelect = document.getElementById("voiceSelect");
const statusBox = document.getElementById("statusBox");
let allVoices = [];

function showStatus(msg) {
  statusBox.style.display = "block";
  statusBox.innerHTML = msg;
}

function populateVoices() {
  allVoices = speechSynthesis.getVoices();
  if (!allVoices.length) return;
  allVoices.sort((a, b) => (/Natural|Online|Google|Neural/i.test(a.name) ? 0 : 1) - (/Natural|Online|Google|Neural/i.test(b.name) ? 0 : 1));
  voiceSelect.innerHTML = allVoices.map((v, i) => `<option value="${i}">${v.name} (${v.lang})</option>`).join("");
  autoMatchVoice();
}

speechSynthesis.onvoiceschanged = populateVoices;
populateVoices();

function autoMatchVoice() {
  const tgt = document.getElementById("targetLang").value;
  const src = document.getElementById("srcLang").value.split("-")[0];
  const code = tgt !== "none" ? tgt : src;
  const idx = allVoices.findIndex(v => v.lang.toLowerCase().startsWith(code.toLowerCase()));
  if (idx >= 0) voiceSelect.value = idx;
}

function startMic() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return alert("Use Chrome or Edge for microphone input.");
  const rec = new SR();
  rec.lang = document.getElementById("srcLang").value;
  showStatus("🎤 Listening... Speak now.");
  rec.onresult = (e) => {
    document.getElementById("textInput").value = e.results[0][0].transcript;
    showStatus("✅ Speech captured!");
  };
  rec.onerror = () => showStatus("⚠️ Microphone error.");
  rec.start();
}
async function translateText(text, srcLang, tgtLang) {
  if (tgtLang === "none") return text;
  const src = srcLang.split("-")[0];
  if (src === tgtLang) return text;

  try {
    const gUrl = "https://googleapis.com" + encodeURIComponent(tgtLang) + "&dt=t&q=" + encodeURIComponent(text);
    const gRes = await fetch(gUrl);
    const gData = await gRes.json();
    if (gData && gData[0]) {
      return gData[0].map(part => part[0]).join("");
    }
  } catch (e) {}

  const mUrl = "https://translated.net" + encodeURIComponent(text) + "&langpair=" + encodeURIComponent(src + "|" + tgtLang);
  const mRes = await fetch(mUrl);
  const mData = await mRes.json();
  if (mData && mData.responseData && mData.responseData.translatedText) {
    return mData.responseData.translatedText;
  }
  throw new Error("Translation service unreachable. Check your internet connection.");
}

}

async function runStudio(recordAudio) {
  speechSynthesis.cancel();
  const rawText = document.getElementById("textInput").value.trim();
  if (!rawText) return alert("Enter text or speak first.");
  const srcLang = document.getElementById("srcLang").value;
  const tgtLang = document.getElementById("targetLang").value;
  const charStyle = document.getElementById("characterStyle").value;
  const emoStyle = document.getElementById("emotionStyle").value;
  const baseSpeed = parseFloat(document.getElementById("speedSelect").value);
  let recorder = null, chunks = [];

  try {
    if (recordAudio) {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      const track = stream.getAudioTracks()[0];
      if (!track) { stream.getTracks().forEach(t => t.stop()); return alert("Check 'Share tab audio' to save audio."); }
      recorder = new MediaRecorder(new MediaStream([track]));
      recorder.ondataavailable = e => { if (e.data.size > 0) chunks.push(e.data); };
      recorder.onstop = () => {
        stream.getTracks().forEach(t => t.stop());
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob(chunks, { type: "audio/webm" }));
        a.download = "AI_Voice_Output.webm";
        a.click();
        showStatus("✅ Audio downloaded!");
      };
      recorder.start();
    }

    showStatus("⏳ Translating & preparing voice...");
    const finalText = await translateText(rawText, srcLang, tgtLang);
    autoMatchVoice();

    const utter = new SpeechSynthesisUtterance(finalText);
    if (allVoices[voiceSelect.value]) utter.voice = allVoices[voiceSelect.value];

    let pitch = 1.0, rate = baseSpeed;
    if (charStyle === "female") pitch = 1.25;
    else if (charStyle === "male") { pitch = 0.72; rate *= 0.95; }
    else if (charStyle === "kid") { pitch = 1.55; rate *= 1.12; }
    else if (charStyle === "chipmunk") { pitch = 1.95; rate *= 1.28; }
    else if (charStyle === "monster") { pitch = 0.42; rate *= 0.78; }
    else if (charStyle === "robot") { pitch = 0.85; rate *= 0.90; }

    if (emoStyle === "happy" || (emoStyle === "auto" && finalText.includes("!"))) { pitch = Math.min(2.0, pitch + 0.16); rate += 0.08; }
    else if (emoStyle === "sad" || (emoStyle === "auto" && finalText.includes("..."))) { pitch = Math.max(0.3, pitch - 0.15); rate -= 0.12; }
    else if (emoStyle === "angry") { pitch = Math.min(2.0, pitch + 0.10); rate += 0.16; }
    else if (emoStyle === "calm") { pitch = Math.max(0.3, pitch - 0.06); rate -= 0.10; }
    else if (emoStyle === "auto" && finalText.includes("?")) { pitch = Math.min(2.0, pitch + 0.12); }

    utter.pitch = pitch;
    utter.rate = rate;
    showStatus(`🔊 <strong>Speaking:</strong> ${finalText}`);
    utter.onend = () => {
      if (recorder && recorder.state !== "inactive") recorder.stop();
      else showStatus(`✅ <strong>Finished:</strong> ${finalText}`);
    };
    speechSynthesis.speak(utter);
  } catch (err) {
    if (recorder && recorder.state !== "inactive") recorder.stop();
    showStatus("⚠️ " + err.message);
  }
}
