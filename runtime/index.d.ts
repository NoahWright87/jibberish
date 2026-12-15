export const rate: 16000;
export const phones: string[];
export type Voice = {
  format: "jibberish-1";
  name: string;
  units: Record<string, { lpc: string; length: number }>;
  dictionary: Record<string, string>;
  pitchHz: number | null;
};
export type Options = { pitch?: number; speed?: number };
export function pronounce(word: string): string;
export function plan(
  model: Voice,
  text: string,
): {
  result: ({ token: string; ids: string[] } | { pause: number })[];
  missing: string[];
};
export function synthesize(
  model: Voice,
  text: string,
  options?: Options,
): Float32Array;
export function play(
  context: AudioContext,
  model: Voice,
  text: string,
  options?: Options,
  destination?: AudioNode,
): AudioBufferSourceNode;
export function decode(unit: Voice["units"][string]): Float32Array;
