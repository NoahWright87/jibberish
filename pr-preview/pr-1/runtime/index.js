// A time-domain unit selection synthesizer. All offsets are 16 kHz mono samples.
export const rate = 16000;
const lexicon = {
  move: "M UW V",
  out: "AW T",
  now: "N AW",
  go: "G OW",
  hold: "HH OW L D",
  the: "DH AH",
  line: "L AY N",
  get: "G EH T",
  down: "D AW N",
  on: "AA N",
  my: "M AY",
  way: "W EY",
  lets: "L EH T S",
  we: "W IY",
  need: "N IY D",
  help: "HH EH L P",
  here: "HH IH R",
  right: "R AY T",
  left: "L EH F T",
  back: "B AE K",
  cover: "K AH V ER",
  me: "M IY",
  mate: "M EY T",
  car: "K AA R",
  park: "P AA R K",
  fast: "F AE S T",
  water: "W AO T ER",
  hello: "HH EH L OW",
  world: "W ER L D",
  you: "Y UW",
  yes: "Y EH S",
  no: "N OW",
  can: "K AE N",
  hear: "HH IH R",
  are: "AA R",
  ready: "R EH D IY",
  i: "AY",
  a: "AH",
  soldier: "S OW L JH ER",
  soldiers: "S OW L JH ER Z",
  hey: "HH EY",
  good: "G UH D",
  morning: "M AO R N IH NG",
  there: "DH EH R",
  they: "DH EY",
  this: "DH IH S",
  is: "IH Z",
  come: "K AH M",
  over: "OW V ER",
  all: "AO L",
  clear: "K L IH R",
  hurry: "HH ER IY",
  up: "AH P",
  stay: "S T EY",
  with: "W IH TH",
  team: "T IY M",
  one: "W AH N",
  two: "T UW",
  three: "TH R IY",
};
const spelling = {
  tion: "SH AH N",
  igh: "AY",
  ch: "CH",
  sh: "SH",
  th: "TH",
  ng: "NG",
  ph: "F",
  ck: "K",
  ee: "IY",
  ea: "IY",
  oo: "UW",
  ou: "AW",
  ow: "OW",
  oi: "OY",
  oy: "OY",
  ay: "EY",
  ai: "EY",
  er: "ER",
  ir: "ER",
  ur: "ER",
  oa: "OW",
  a: "AE",
  b: "B",
  c: "K",
  d: "D",
  e: "EH",
  f: "F",
  g: "G",
  h: "HH",
  i: "IH",
  j: "JH",
  k: "K",
  l: "L",
  m: "M",
  n: "N",
  o: "AA",
  p: "P",
  q: "K",
  r: "R",
  s: "S",
  t: "T",
  u: "AH",
  v: "V",
  w: "W",
  x: "K S",
  y: "Y",
  z: "Z",
};
export const phones =
  "AA AE AH AO AW AY EH ER EY IH IY OW OY UH UW B CH D DH F G HH JH K L M N NG P R S SH T TH V W Y Z ZH".split(
    " ",
  );
export function pronounce(word) {
  if (Object.hasOwn(lexicon, word)) return lexicon[word];
  const output = [];
  for (let i = 0; i < word.length;) {
    if (i === word.length - 1 && word[i] === "e" && word.length > 3) break;
    const key = [3, 2, 1]
      .map((n) => word.slice(i, i + n))
      .find((k) => Object.hasOwn(spelling, k));
    if (!key) throw Error("Use English letters");
    output.push(spelling[key]);
    i += key.length;
  }
  return output.join(" ");
}
export function plan(model, text) {
  if (model?.format !== "jibberish-1" || !model.units)
    throw Error("Expected a Jibberish voice");
  const result = [],
    missing = new Set();
  const tokens =
    text
      .toLowerCase()
      .replace(/['’]/g, "")
      .match(/[a-z]+|[.,!?;:]|[0-9]+/g) || [];
  for (const token of tokens) {
    if (/^[.,!?;:]$/.test(token)) {
      result.push({ pause: /[,;:]/.test(token) ? 130 : 240 });
      continue;
    }
    if (/^\d/.test(token)) throw Error("Spell numbers out in words.");
    const override = Object.hasOwn(model.dictionary ?? {}, token)
      ? model.dictionary[token]
      : null;
    const ids = override
      ? override.split(" ")
      : Object.hasOwn(model.units, token)
        ? [token]
        : pronounce(token).split(" ");
    for (const id of ids) if (!Object.hasOwn(model.units, id)) missing.add(id);
    result.push({ token, ids });
  }
  if (!result.some((x) => x.ids)) throw Error("Enter English words.");
  return { result, missing: [...missing] };
}
export function decode(unit) {
  const n = unit.length;
  if (
    !Number.isInteger(n) ||
    n < 1 ||
    n > rate * 4.1 ||
    typeof unit.lpc !== "string"
  )
    throw Error("Invalid voice unit");
  const bytes = Uint8Array.from(atob(unit.lpc), (c) => c.charCodeAt(0));
  if (bytes.length !== n + 52 * Math.ceil(n / 320))
    throw Error("Corrupt voice frame");
  const d = new DataView(bytes.buffer),
    x = new Float32Array(n);
  let cursor = 0;
  for (let i = 0; i < n; i += 320) {
    const a = Array.from({ length: 12 }, () => {
      const v = d.getFloat32(cursor, true);
      cursor += 4;
      return v;
    });
    const gain = d.getFloat32(cursor, true);
    cursor += 4;
    for (let t = 0; t < 320 && i + t < n; t++) {
      const e = d.getInt8(cursor++) / 127;
      let y = e * Math.abs(e) * gain;
      for (let j = 0; j < 12 && j < t; j++) y += a[j] * x[i + t - j - 1];
      if (!Number.isFinite(y)) throw Error("Invalid filter");
      x[i + t] = Math.max(-1, Math.min(1, y));
    }
  }
  return x;
}
export function synthesize(model, text, { pitch = 0, speed = 1 } = {}) {
  const { result, missing } = plan(model, text);
  if (missing.length)
    throw Error("Record these sounds first: " + missing.join(", "));
  if (
    !Number.isFinite(pitch) ||
    Math.abs(pitch) > 12 ||
    !Number.isFinite(speed) ||
    speed < 0.5 ||
    speed > 2
  )
    throw Error("Pitch ±12, speed 0.5–2");
  const cache = new Map(),
    parts = [];
  let length = 0;
  for (const [index, item] of result.entries()) {
    if (item.pause) {
      length += Math.round((rate * item.pause) / 1000);
      continue;
    }
    const next = result[index + 1];
    for (const [j, id] of item.ids.entries()) {
      if (!cache.has(id)) cache.set(id, decode(model.units[id]));
      const x = cache.get(id);
      const step =
        2 **
          ((pitch +
            (next?.pause === 240
              ? text.trim().endsWith("?")
                ? 1.8
                : -0.8
              : 0)) /
            12) *
        speed;
      const n = Math.floor(x.length / step);
      const fade = Math.min(112, Math.floor(n / 3));
      if (j) length -= Math.min(fade, parts.at(-1).fade);
      parts.push({ x, step, n, fade, start: length });
      length += n;
      if (length > rate * 90) throw Error("Split speech into shorter lines.");
    }
    length += Math.round((rate * 0.055) / speed);
  }
  const samples = new Float32Array(length);
  for (const { x, step, n, start, fade } of parts) {
    for (let i = 0; i < n; i++) {
      const pos = i * step,
        k = Math.floor(pos);
      const v = x[k] + ((x[k + 1] ?? 0) - x[k]) * (pos - k);
      samples[start + i] +=
        v * Math.min(1, i / (fade || 1), (n - i) / (fade || 1));
    }
  }
  return samples;
}
export function play(
  context,
  model,
  text,
  options = {},
  destination = context.destination,
) {
  const samples = synthesize(model, text, options);
  const buffer = context.createBuffer(1, samples.length, rate);
  buffer.getChannelData(0).set(samples);
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(destination);
  source.start();
  return source;
}
