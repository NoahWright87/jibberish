// Offline experiment for the exact unmodified en-US_lh0_sg Android resource.
// Runtime references: picopam.c pam_get_f0, picokpdf.c convScaleFactorToBig.
import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
const [profile, input, output] = process.argv.slice(2);
if (!output)
  throw Error(
    "Usage: node tools/pico-pitch.js voice.json original_sg.bin adapted_sg.bin",
  );
const { pitchHz, format } = JSON.parse(await readFile(profile, "utf8"));
if (
  format !== "jibberish-1" ||
  !Number.isFinite(pitchHz) ||
  pitchHz < 65 ||
  pitchHz > 400
)
  throw Error("Record more voiced sounds to estimate pitch.");
const data = await readFile(input);
if (
  createHash("sha256").update(data).digest("hex") !==
  "d6946526696d9eb085f7b23b1fbdf7a9986caca658b645e9eb73c6514fd4789d"
)
  throw Error("Expected the stock Android en-US_lh0_sg.bin");
const base = 128;
const table =
  base + data.readUInt32LE(data.indexOf("PDF_PHS ") + 8 + 16 * 9 + 1);
const count = data.readUInt16LE(table);
const stride = data[table + 2];
const scale = 2 ** (data[table + 20] - data[table + 23]);
const rows = Array.from({ length: count }, (_, i) => {
  const offset = table + 26 + i * stride;
  const weight = data[offset + 6] * scale;
  return { offset, weight, logHz: data.readUInt16LE(offset) / weight };
});
const median = rows.map((r) => r.logHz).sort((a, b) => a - b)[
  Math.floor(count / 2)
];
const delta = Math.max(-0.55, Math.min(0.55, Math.log(pitchHz) - median));
for (const { offset, weight, logHz } of rows) {
  data.writeUInt16LE(Math.round((logHz + delta) * weight), offset);
}
await writeFile(output, data, { flag: "wx" });
console.log(
  "Pitch table median (Hz)",
  Math.round(Math.exp(median)),
  "→",
  Math.round(Math.exp(median + delta)),
  "— retains the original Pico speaker and licensing.",
);
