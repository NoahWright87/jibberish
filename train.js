import { rate, phones } from "./runtime/index.js";
export const words =
  "move out now hold the line get down go mate cover me on my way".split(" ");
const hints = [
  "father",
  "cat",
  "cup",
  "thought",
  "mouth",
  "price",
  "dress",
  "nurse",
  "face",
  "kit",
  "fleece",
  "goat",
  "choice",
  "foot",
  "goose",
  "bat",
  "chip",
  "dog",
  "this",
  "fan",
  "gum",
  "hat",
  "jam",
  "key",
  "leaf",
  "moon",
  "no",
  "sing",
  "pea",
  "red",
  "sun",
  "ship",
  "tea",
  "thin",
  "vine",
  "wet",
  "yes",
  "zoo",
  "vision",
];
export const script = [...words, ...phones];
export const hint = (id) =>
  !phones.includes(id)
    ? "Say the whole word once, in character."
    : "Only the " +
      (id === "NG"
        ? "final"
        : id === "ZH"
          ? "middle"
          : phones.indexOf(id) < 15
            ? "vowel"
            : "first") +
      " sound in “" +
      hints[phones.indexOf(id)] +
      "”. Avoid adding an extra vowel.";
export function trim(x) {
  const rms = [];
  for (let i = 0; i < x.length; i += 160) {
    let power = 0;
    for (let j = i; j < Math.min(i + 160, x.length); j++) power += x[j] ** 2;
    rms.push(Math.sqrt(power / 160));
  }
  const peak = Math.max(...rms);
  if (!(peak > 0.004)) throw Error("Too quiet. Move closer and try again.");
  const a = rms.findIndex((v) => v > peak * 0.065),
    b = rms.findLastIndex((v) => v > peak * 0.065);
  if (b - a < 2) throw Error("Too short. Please repeat the sound.");
  return x.slice(Math.max(0, a - 2) * 160, (b + 3) * 160);
}
// Normalized autocorrelation on a 40 ms frame. Prefer the first strong peak.
function fundamental(x, offset) {
  const scores = [];
  let best = 0.65;
  for (let lag = 40; lag <= 230; lag++) {
    let dot = 0,
      a = 0,
      b = 0;
    for (let j = 0; j < 400; j += 2) {
      const v = x[offset + j],
        w = x[offset + j + lag];
      dot += v * w;
      a += v * v;
      b += w * w;
    }
    const score = dot / Math.sqrt(a * b + 1e-12);
    scores[lag] = score;
    best = Math.max(best, score);
  }
  for (let i = 41; i < 230; i++)
    if (
      scores[i] >= best * 0.96 &&
      scores[i] > scores[i - 1] &&
      scores[i] >= scores[i + 1]
    )
      return rate / i;
}
// Estimate the speaker's pitch distribution and fit per-unit duration and gain.
// Isolated sustained sounds are shortened to avoid spelling out each word.
function fit(id, x, pitches) {
  const vowel = phones.slice(0, 15).includes(id);
  const sustained =
    vowel || "F L M N NG R S SH TH V Z ZH".split(" ").includes(id);
  let peak = 0,
    power = 0;
  for (const v of x) {
    peak = Math.max(peak, Math.abs(v));
    power += v * v;
  }
  if (vowel || !phones.includes(id))
    for (let i = 0; i + 640 <= x.length; i += 320) {
      const hz = fundamental(x, i);
      if (hz) pitches.push(hz);
    }
  const gain = Math.min(0.93 / peak, 0.16 / Math.sqrt(power / x.length));
  if (phones.includes(id)) {
    const glide = ["AW", "AY", "EY", "OW", "OY"].includes(id);
    const count = glide ? 3600 : vowel ? 2200 : 1600;
    if (x.length > count) {
      if (glide) {
        // Keep both ends of a diphthong by joining short overlapping grains.
        const y = new Float32Array(count);
        for (let j = 0; j <= count - 480; j += 240) {
          const pos = Math.round((j * (x.length - 480)) / (count - 480));
          for (let k = 0; k < 480; k++)
            y[j + k] += x[pos + k] * Math.sin((Math.PI * k) / 480) ** 2;
        }
        x = y;
      } else {
        const start = sustained ? Math.floor((x.length - count) * 0.5) : 0;
        x = x.slice(start, start + count);
      }
    }
  }
  return encode(x, gain);
}

// Fit a 12th-order all-pole vocal tract filter by autocorrelation and
// Levinson-Durbin recursion. A new filter is estimated every 20 ms.
// Bandwidth expansion keeps synthesis stable under excitation quantization.
function predictor(x) {
  const corr = Array.from({ length: 13 }, (_, lag) => {
    let v = 0;
    for (let i = lag; i < x.length; i++) v += x[i] * x[i - lag];
    return v;
  });
  const a = [];
  let power = corr[0] * 1.001 + 1e-9;
  for (let k = 0; k < 12; k++) {
    let r = corr[k + 1];
    for (let j = 0; j < k; j++) r -= a[j] * corr[k - j];
    const reflection = Math.min(0.98, Math.max(-0.98, r / power));
    const prev = a.slice();
    for (let j = 0; j < k; j++) a[j] -= reflection * prev[k - 1 - j];
    a.push(reflection);
    power *= 1 - reflection ** 2;
  }
  return a.map((v, i) => Math.fround(v * 0.985 ** (i + 1)));
}
function encode(x, gain) {
  const frames = Math.ceil(x.length / 320);
  const bytes = new Uint8Array(frames * 52 + x.length);
  const d = new DataView(bytes.buffer);
  let cursor = 0;
  for (let i = 0; i < x.length; i += 320) {
    const frame = x.slice(i, i + 320);
    const coeff = predictor(frame);
    for (const v of coeff) {
      d.setFloat32(cursor, v, true);
      cursor += 4;
    }
    const excitation = [];
    let peak = 1e-7;
    for (let t = 0; t < frame.length; t++) {
      let r = frame[t];
      for (let j = 0; j < 12 && j < t; j++) r -= coeff[j] * frame[t - j - 1];
      excitation.push(r);
      peak = Math.max(peak, Math.abs(r));
    }
    d.setFloat32(cursor, gain * peak, true);
    cursor += 4;
    for (const v of excitation)
      d.setInt8(
        cursor++,
        Math.round(Math.sign(v) * 127 * Math.sqrt(Math.abs(v) / peak)),
      );
  }
  let raw = "";
  for (const v of bytes) raw += String.fromCharCode(v);
  return { lpc: btoa(raw), length: x.length };
}
export function dictionary(input) {
  const dict = Object.create(null);
  for (const row of input.trim().split("\n")) {
    if (!row.trim()) continue;
    const m = row.trim().match(/^([a-z]+)\s*=\s*([A-Z ]+)$/i);
    if (!m) throw Error("Use word = SOUND SOUND, one per line.");
    const ids = m[2].toUpperCase().split(/ +/);
    if (!ids.every((id) => phones.includes(id)))
      throw Error("Unknown sound in " + row);
    dict[m[1].toLowerCase()] = ids.join(" ");
  }
  return dict;
}
export function train(takes, name, rules) {
  const pitches = [],
    units = {};
  for (const id of Object.keys(takes))
    if (phones.includes(id) || /^[a-z]{1,32}$/.test(id))
      units[id] = fit(id, trim(takes[id]), pitches);
  if (!Object.keys(units).length) throw Error("Record a take first.");
  pitches.sort((a, b) => a - b);
  return {
    format: "jibberish-1",
    name: name.trim() || "Scout",
    pitchHz: Math.round(pitches[Math.floor(pitches.length / 2)]) || null,
    dictionary: dictionary(rules),
    units,
  };
}
