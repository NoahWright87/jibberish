# Jibberish

A local voice studio and dependency-free English speech experiment. Record in a browser, train offline in the tab, export a voice, and play lines from a game. Requires a modern browser with Web Audio. No account, inference service, GPU or microphone upload.

## Try a character

1. Open the PR preview in Chrome or Edge, or install Node 22+ on Windows and run `npm start` in the checkout. Open http://127.0.0.1:8080. A file:// URL will not work.
2. Record **move**, **out**, **now** individually. Tap Stop or wait three seconds. Use Replay and the arrows to check each take. You can also load a short WAV per prompt. Use a quiet room, steady distance and the same accent throughout.
3. Train, then Speak. Try “Now, move out!” and “Move now!” to test recombination. Add custom words and names with the + Add field. Whole words preserve an actor's pronunciation best.
4. For new vocabulary, capture Sounds. Each prompt names a reference word. Record just the indicated sound. Sustain vowels and fricatives briefly, say stops like /t/ once without “uh”. The inventory uses 39 stress-free ARPAbet codes. Try “mate” with M EY T and then M AY T. These are experiments, not a universal Australian pronunciation. Enter `mate = M AY T` under Accent & pronunciation and train again. A rule takes priority over a recorded word. Clear the rule to hear your own take.
5. Export **Voice JSON** before clearing or switching devices. Import plays an exported voice and allows dictionary edits. Training again uses the current local takes. To make a second character, export the first, clear takes and change the name and rules.

### Privacy

The browser keeps one working set of takes in IndexedDB on this origin. Clearing browser data loses it. Other pages on the same origin can access browser storage. For private recordings, use localhost on a trusted computer. Clear takes removes the session audio. JSON includes reconstructible speech and can be used to generate new lines. Anyone who downloads a game with an embedded voice can retrieve it. Get explicit permission for recording, synthesis and redistribution. Never commit private takes. Exported files are ignored by default.

## Game runtime

Run `npm pack` in this repository to build the installable tarball. Install the file in a consumer with `npm install ./noahwright87-jibberish-0.1.0.tgz`. The package contains the runtime, TypeScript declarations, license and docs. No studio, microphone code or voices. Host a consented JSON export with your own game.

```js
import { plan, play, synthesize, rate } from '@noahwright87/jibberish';
const voice = await fetch('./scout.voice.json').then(r => r.json());
const line = 'Move out now!';
const { missing } = plan(voice, line);
if (!missing.length) {
  // From a user gesture with an existing, running game AudioContext
  const source = play(context, voice, line, { pitch: -2, speed: 1.05 }, voiceBus);
  // source.stop() interrupts it. Or render offline for a cache
  const pcm = synthesize(voice, line); // Float32Array, mono at rate = 16000
}
```

The runtime supports letters, basic punctuation and English contractions. Spell out numbers. Supply plain text without game markup. Cache common lines before a battle. Pitch in semitones and playback speed both affect duration and pitch through resampling. Long renders are capped at 90 seconds. Run `npm test` for round trip, pronunciation and synthesis tests.

## What's learned

The studio detects active audio, estimates median fundamental frequency, controls gain and duration, and fits a 12th-order linear prediction filter to each 20 ms frame. It stores the filter coefficients and a quantized excitation signal. The runtime reconstructs units with the filters, selects whole words or sound sequences, and crossfades them. A small hand-written lexicon, spelling rules and per-voice dictionary drive pronunciation.

This is concatenative speech with linear predictive coding. It does not infer unseen speech from three takes. Individual sound joins can sound choppy, and fallback spelling guesses can be wrong. The best current use is a limited vocabulary of recombinable words. No natural sentence prosody, contextual phoneme training or general voice cloning is claimed.

## Separate Pico experiment

No Pico files or compilers are bundled. Jibberish voice JSON is **not** a drop-in Pico model. With Node, a voice containing voiced takes, and your own copy of the stock Android US English signal-generation file, try:

```sh
node tools/pico-pitch.js Scout.voice.json en-US_lh0_sg.bin experiment.bin
```

The tool verifies the original hash and shifts the static log-F0 means of its 3,500 pitch vectors by a bounded amount using the recorded median. The result still contains Pico's original acoustic model, including its spectral, phase and duration parameters. The resource retains its original licensing considerations. Use only as a local experiment alongside the matching text analysis file. No file is overwritten.

Pico's [text analysis data](https://android.googlesource.com/platform/external/svox/+/refs/heads/main/pico_resources/tools/LingwareBuilding/PicoLingware_source_files/textana/en-US/) includes pronunciation, spelling-to-sound, phrasing and accent rules. The [signal generation tables](https://android.googlesource.com/platform/external/svox/+/refs/heads/main/pico_resources/tools/LingwareBuilding/PicoLingware_source_files/siggen/en-US/) describe the speaker. See [Lingware chapter 7](https://android.googlesource.com/platform/external/svox/+/refs/heads/main/pico_resources/docs/SVOX_Pico_Lingware.pdf) and [Pico's reader](https://android.googlesource.com/platform/external/svox/+/refs/heads/main/pico/lib/picopam.c). The [legacy Windows tools](https://android.googlesource.com/platform/external/svox/+/refs/heads/main/pico_resources/tools/LingwareBuilding/PicoLingware_tools_windows/tools/) compile prepared resources. Training all those tables from scratch remains an open research problem.
