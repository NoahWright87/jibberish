import test from "node:test";
import assert from "node:assert/strict";
import { train, trim, dictionary } from "../train.js";
import {
  rate,
  phones,
  decode,
  plan,
  synthesize,
} from "@noahwright87/jibberish";

function tone(hz = 160) {
  const x = new Float32Array(rate);
  for (let i = 4000; i < 12000; i++)
    x[i] = 0.22 * Math.sin((2 * Math.PI * i * hz) / rate);
  return x;
}
test("learns pitch and reconstructs a trimmed unit from the serialized model", () => {
  const x = tone();
  const m = JSON.parse(JSON.stringify(train({ mate: x }, "Aussie", "")));
  assert.ok(Math.abs(m.pitchHz - 160) < 3);
  const output = decode(m.units.mate),
    target = trim(x);
  assert.equal(output.length, target.length);
  let diff = 0;
  for (let i = 0; i < output.length; i++) diff += (target[i] - output[i]) ** 2;
  assert.ok(Math.sqrt(diff / output.length) < 0.015);
  assert.throws(() => trim(new Float32Array(rate)), /quiet/);
});
test("a sound inventory can synthesize words never recorded and override accents", () => {
  const takes = Object.fromEntries(phones.map((p, i) => [p, tone(140 + i)]));
  const m = train(takes, "Scout", "car = K AA");
  assert.deepEqual(plan(m, "Car!").result[0].ids, ["K", "AA"]);
  const x = synthesize(m, "Mate, the car is ready! Jibberish.");
  assert.ok(x.every(Number.isFinite) && x.some((v) => v > 0.1));
  assert.ok(
    synthesize(m, "Mate", { speed: 1.2 }).length < synthesize(m, "Mate").length,
  );
  assert.throws(() => dictionary("red = fake"), /Unknown/);
});
test("custom words and incomplete voices give predictable results", () => {
  const m = train({ noah: tone() }, "Scout", "");
  assert.deepEqual(plan(m, "Noah!").result[0].ids, ["noah"]);
  assert.throws(() => synthesize(m, "move"), /M, UW, V/);
  assert.throws(() => synthesize(m, "42"), /numbers/);
  assert.throws(() => decode({ length: 10, lpc: "AA==" }), /Corrupt/);
});
