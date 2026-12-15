import { decode, phones, plan, play, rate } from "./runtime/index.js";
import { train, words, trim, hint, script, dictionary } from "./train.js";
const $ = (id) => document.getElementById(id);
let audio,
  source,
  stream,
  recorder,
  group = words,
  index = 0,
  model,
  imported = false,
  busy = false;
let takes = Object.create(null),
  db;
const baseCount = words.length;
$("add").onsubmit = (e) => {
  e.preventDefault();
  if (busy) return;
  const id = $("custom").value.toLowerCase();
  if (!words.includes(id)) words.push(id);
  $("custom").value = "";
  select(words, words.indexOf(id));
};
const prompt = () => group[index];
const say = (text) => ($("notice").textContent = text);
const error = (e) => say(e.message || String(e));
function stop() {
  source?.stop();
  source = null;
}
async function context() {
  audio ??= new AudioContext();
  await audio.resume();
  stop();
  return audio;
}
function persist() {
  if (!db) return;
  const tx = db.transaction("studio", "readwrite");
  tx.objectStore("studio").put(
    { takes, name: $("name").value, rules: $("rules").value },
    "session",
  );
  tx.onabort = () =>
    say("Local save failed. Export your voice before closing.");
}
function edit() {
  model = null;
  imported = false;
  $("stats").textContent = "Train to update the voice from your takes.";
  persist();
  coverage();
}
function draw(x) {
  const c = $("wave").getContext("2d");
  c.clearRect(0, 0, 920, 126);
  for (let j = 0; j < 184; j++) {
    let peak = 0;
    if (x)
      for (
        let k = Math.floor((j * x.length) / 184);
        k < ((j + 1) * x.length) / 184;
        k++
      )
        peak = Math.max(peak, Math.abs(x[k]));
    const h = Math.max(1, Math.min(62, peak * 115));
    c.fillStyle = x ? "#d4fb69" : "#51645a";
    c.fillRect(j * 5, 63 - h, 3, h * 2);
  }
}
function refresh() {
  const id = prompt(),
    count = group.filter((k) => takes[k]).length;
  $("add").hidden = group !== words;
  $("words").className = group === words ? "active" : "";
  $("sounds").className = group === phones ? "active" : "";
  $("progress").textContent = count + " / " + group.length + " captured";
  $("bar").max = group.length;
  $("bar").value = count;
  $("script").replaceChildren(
    ...group.map((k, i) => new Option((takes[k] ? "✓ " : "") + k, i)),
  );
  $("script").selectedIndex = index;
  $("prompt").textContent = id;
  $("hint").textContent = hint(id);
  $("review").disabled = !takes[id] || busy;
  $("saved").textContent =
    Object.keys(takes).length +
    " takes · " +
    (db ? "saved locally" : "memory only");
  draw(takes[id]);
  coverage();
}
function coverage() {
  $("play").disabled = !model || busy;
  $("export").disabled = !model || busy;
  $("coverage").textContent = "";
  if (!model) return;
  try {
    const { missing, result } = plan(model, $("text").value);
    $("coverage").textContent = missing.length
      ? "Missing sounds: " + missing.join(", ")
      : result
          .filter((r) => r.ids)
          .map((r) => r.ids.join(" "))
          .join(" · ");
    $("play").disabled = busy || !!missing.length;
  } catch (e) {
    $("coverage").textContent = e.message;
    $("play").disabled = true;
  }
}
function lock(value) {
  busy = value;
  for (const id of [
    "custom",
    "file",
    "script",
    "prev",
    "next",
    "words",
    "sounds",
    "clear",
    "train",
    "load",
    "review",
    "name",
    "rules",
  ])
    $(id).disabled = value;
  refresh();
}
function select(g, i) {
  stop();
  group = g;
  index = (i + g.length) % g.length;
  refresh();
}
$("words").onclick = () => select(words, 0);
$("sounds").onclick = () => select(phones, 0);
$("script").onchange = (e) => select(group, +e.target.value);
$("prev").onclick = () => select(group, index - 1);
$("next").onclick = () => select(group, index + 1);
$("codes").textContent = phones.join(" · ");
async function capture(blob) {
  if (blob.size > 10000000)
    throw Error("Choose a short audio file under 10 MB.");
  const ctx = await context();
  const decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
  if (decoded.duration > 4.1)
    throw Error("Use a single word or sound under four seconds.");
  const offline = new OfflineAudioContext(
    1,
    Math.ceil(decoded.duration * rate),
    rate,
  );
  const player = offline.createBufferSource();
  player.buffer = decoded;
  player.connect(offline.destination);
  player.start();
  const x = (await offline.startRendering()).getChannelData(0).slice();
  trim(x);
  takes[prompt()] = x;
  edit();
  say("Captured " + prompt() + ". Replay or tap › for the next prompt.");
}
$("file").onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  lock(true);
  try {
    await capture(file);
  } catch (e) {
    error(e);
  } finally {
    lock(false);
    $("file").value = "";
  }
};
let timer, animation;
function finish() {
  clearTimeout(timer);
  cancelAnimationFrame(animation);
  if (recorder?.state === "recording") recorder.stop();
  stream?.getTracks().forEach((t) => t.stop());
  $("record").textContent = "● Record";
}
$("record").onclick = async () => {
  if (busy) {
    finish();
    return;
  }
  lock(true);
  $("record").disabled = true;
  try {
    const ctx = await context();
    if (!navigator.mediaDevices || !window.MediaRecorder)
      throw Error("Use HTTPS or localhost, or load a short audio file.");
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        noiseSuppression: false,
        autoGainControl: false,
        echoCancellation: false,
      },
    });
    const meter = ctx.createAnalyser(),
      data = new Float32Array(meter.fftSize);
    const mic = ctx.createMediaStreamSource(stream);
    mic.connect(meter);
    const chunks = [];
    recorder = new MediaRecorder(stream);
    recorder.ondataavailable = (e) => chunks.push(e.data);
    recorder.onstop = async () => {
      finish();
      mic.disconnect();
      try {
        if (!chunks.length) throw Error("No audio received.");
        await capture(new Blob(chunks, { type: recorder.mimeType }));
      } catch (e) {
        error(e);
      } finally {
        lock(false);
        $("record").disabled = false;
      }
    };
    recorder.start();
    $("record").textContent = "■ Stop";
    $("record").disabled = false;
    say("Recording " + prompt() + " · stops after 3 seconds");
    const tick = () => {
      meter.getFloatTimeDomainData(data);
      draw(data);
      animation = requestAnimationFrame(tick);
    };
    tick();
    timer = setTimeout(finish, 3000);
  } catch (e) {
    finish();
    lock(false);
    $("record").disabled = false;
    error(e);
  }
};
window.addEventListener("pagehide", finish);
$("review").onclick = async () => {
  try {
    const ctx = await context(),
      x = takes[prompt()];
    const b = ctx.createBuffer(1, x.length, rate);
    b.getChannelData(0).set(x);
    source = ctx.createBufferSource();
    source.buffer = b;
    source.connect(ctx.destination);
    source.start();
  } catch (e) {
    error(e);
  }
};
$("clear").onclick = () => {
  if (!confirm("Delete all local takes and unload the current voice?")) return;
  stop();
  takes = Object.create(null);
  words.length = baseCount;
  edit();
  select(words, 0);
  say("Ready for a new recording.");
};
function stats() {
  $("stats").textContent =
    model.name +
    " · " +
    Object.keys(model.units).length +
    " units" +
    (model.pitchHz ? " · median pitch " + model.pitchHz + " Hz" : "") +
    (imported ? " · imported" : "");
  coverage();
}
$("train").onclick = () => {
  try {
    model = train(takes, $("name").value, $("rules").value);
    imported = false;
    stats();
    say("Voice trained. Check your line below and tap Speak.");
  } catch (e) {
    error(e);
  }
};
$("rules").oninput = $("name").oninput = () => {
  if (imported) {
    try {
      model.dictionary = dictionary($("rules").value);
      model.name = $("name").value;
      stats();
      say("Imported voice updated.");
    } catch (e) {
      error(e);
      $("play").disabled = $("export").disabled = true;
    }
  } else edit();
};
$("text").oninput = coverage;
$("pitch").oninput = () => ($("pval").textContent = $("pitch").value);
$("speed").oninput = () =>
  ($("sval").textContent = $("speed").value / 100 + "×");
$("play").onclick = async () => {
  try {
    const ctx = await context();
    source = play(ctx, model, $("text").value, {
      pitch: +$("pitch").value,
      speed: $("speed").value / 100,
    });
  } catch (e) {
    error(e);
  }
};
$("export").onclick = () => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(model)], { type: "application/json" }),
  );
  a.download =
    (model.name.replace(/[^a-z0-9_-]/gi, "-") || "voice") + ".voice.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
};
$("load").onclick = () => $("json").click();
$("json").onchange = async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  try {
    if (f.size > 12000000) throw Error("Voice file too large");
    const m = JSON.parse(await f.text());
    if (
      m.format !== "jibberish-1" ||
      typeof m.name !== "string" ||
      !Object.keys(m.units).length ||
      !Object.entries(m.units).every(
        ([k, v]) =>
          (script.includes(k) || /^[a-z]{1,32}$/.test(k)) && decode(v).length,
      )
    )
      throw Error("Invalid Jibberish voice");
    const rules = Object.entries(m.dictionary)
      .map(([k, v]) => k + " = " + v)
      .join("\n");
    m.dictionary = dictionary(rules);
    model = m;
    imported = true;
    $("name").value = m.name;
    $("rules").value = rules;
    stats();
    say(
      "Listening to imported voice. Recording or training switches back to local takes.",
    );
  } catch (e) {
    error(e);
  } finally {
    $("json").value = "";
  }
};
refresh();
try {
  const open = indexedDB.open("jibberish-v1", 1);
  open.onupgradeneeded = () => open.result.createObjectStore("studio");
  open.onsuccess = () => {
    db = open.result;
    const get = db.transaction("studio").objectStore("studio").get("session");
    get.onsuccess = () => {
      if (get.result && !busy && !model && !Object.keys(takes).length) {
        takes = Object.assign(Object.create(null), get.result.takes);
        for (const key of Object.keys(takes))
          if (!script.includes(key)) words.push(key);
        $("name").value = get.result.name;
        $("rules").value = get.result.rules;
      }
      refresh();
    };
  };
} catch {
  say("Storage unavailable. Export before closing.");
}
