import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { preferences, seed, validateData } from '../src/model.js';
import { createReaderAudio, noiseSamples } from '../src/reader-audio.js';
const require = createRequire(import.meta.url);
const { packDocument, unpackDocument } = require('../electron/cloud-document.cjs');

test('last binaural frequency migrates and survives backup and sync serialization', async () => {
  for (const value of [undefined, null, '', '40', NaN, Infinity, 0, 41]) {
    assert.equal(preferences({ readerAudioFrequency: value }).readerAudioFrequency, 7);
  }
  for (const frequency of [1, 7, 10, 10.5, 40]) {
    const state = { ...seed(), settings: preferences({ readerAudioFrequency: frequency }) };
    assert.equal(validateData(JSON.parse(JSON.stringify(state))).settings.readerAudioFrequency, frequency);
    const packed = packDocument(state);
    const restored = validateData(await unpackDocument(packed.payload, () => { throw new Error('No downloads expected'); }));
    assert.equal(restored.settings.readerAudioFrequency, frequency);
  }
  const old = seed(); delete old.settings.readerAudioFrequency;
  assert.equal(validateData(old).settings.readerAudioFrequency, 7);
});

function fakeAudio(t, { resume } = {}) {
  const contexts = [];
  const previous = globalThis.AudioContext;
  const parameter = () => ({ value: 0, changes: [], cancelScheduledValues() {}, setTargetAtTime(value) { this.changes.push(value); } });
  globalThis.AudioContext = class {
    currentTime = 10; sampleRate = 8000; state = 'running'; destination = {}; sources = []; gains = [];
    constructor() { contexts.push(this); }
    createGain() { const gain = { gain: parameter(), connect() {} }; this.gains.push(gain); return gain; }
    createChannelMerger(channels) { this.channels = channels; return { connect() {} }; }
    source() {
      const source = { frequency: parameter(), connect(...args) { this.connection = args; }, start(at) { this.startAt = at; }, stop(at) { this.stopAt = at; } };
      this.sources.push(source); return source;
    }
    createOscillator() { return this.source(); }
    createBufferSource() { return this.source(); }
    createBuffer(channels, length, sampleRate) { return { length, sampleRate, copyToChannel(samples, channel) { this.samples = samples; this.channel = channel; } }; }
    resume() { return resume ? resume() : Promise.resolve(); }
    close() { this.closed = true; return Promise.resolve(); }
  };
  t.after(() => { globalThis.AudioContext = previous; });
  return contexts;
}

test('binaural isolates ears, starts together, and adjusts the actual difference to 10 Hz', async t => {
  const contexts = fakeAudio(t), audio = createReaderAudio();
  t.after(() => audio.stop());
  assert.equal(await audio.play({ kind: 'binaural', frequency: 7, volume: 20 }), true);
  const context = contexts[0], [left, right] = context.sources;
  assert.equal(context.channels, 2);
  assert.equal(left.frequency.value, 200); assert.equal(right.frequency.value, 207);
  assert.equal(left.connection[2], 0); assert.equal(right.connection[2], 1);
  assert.equal(left.startAt, right.startAt);
  assert.equal(context.gains[1].gain.value, 0.18);
  assert.equal(context.gains[0].gain.changes.at(-1), 0.2);
  audio.update({ frequency: 10, volume: 45 });
  assert.equal(right.frequency.changes.at(-1) - left.frequency.value, 10);
  assert.equal(context.gains[0].gain.changes.at(-1), 0.45);
  audio.update({ frequency: 100, volume: 500 });
  assert.equal(right.frequency.changes.at(-1), 240);
  assert.equal(context.gains[0].gain.changes.at(-1), 1);
  audio.update({ frequency: NaN });
  assert.equal(right.frequency.changes.at(-1), 207);
});

test('noise is bounded, centered, audible, and brown varies more slowly than white', () => {
  function random() { let seed = 731; return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; }; }
  const white = noiseSamples('white', 64000, random()), brown = noiseSamples('brown', 64000, random());
  const roughness = samples => samples.slice(1).reduce((sum, value, i) => sum + (value - samples[i]) ** 2, 0) / samples.length;
  for (const samples of [white, brown]) {
    assert(samples.every(value => Number.isFinite(value) && Math.abs(value) <= 0.901));
    assert(Math.abs(samples.reduce((sum, value) => sum + value, 0) / samples.length) < 1e-6);
    assert(samples.some(value => Math.abs(value) > 0.1));
  }
  assert(roughness(brown) < roughness(white) / 10);
  assert(Math.abs(brown[0] - brown.at(-1)) < 1e-6);
});

test('presets loop locally, replace old sources, and stop releases each context', async t => {
  const contexts = fakeAudio(t), audio = createReaderAudio();
  t.after(() => audio.stop());
  for (const kind of ['white', 'brown', 'binaural']) {
    await audio.play({ kind });
    const context = contexts.at(-1);
    if (kind !== 'binaural') {
      assert.equal(context.sources[0].loop, true);
      assert.equal(context.sources[0].buffer.length, context.sampleRate * 8);
      assert.equal(context.sources[0].buffer.channel, 0);
    }
  }
  audio.stop(); audio.stop(); audio.update({ frequency: 10 });
  assert(contexts.every(context => context.sources.every(source => source.stopAt === 10.04)));
  await new Promise(resolve => setTimeout(resolve, 80));
  assert(contexts.every(context => context.closed));
});

test('closing while resume is pending cancels playback', async t => {
  let resumed;
  const contexts = fakeAudio(t, { resume: () => new Promise(resolve => { resumed = resolve; }) });
  const audio = createReaderAudio(), started = audio.play({ kind: 'binaural' });
  audio.stop(); resumed();
  assert.equal(await started, false);
  assert.equal(contexts[0].sources[0].stopAt, 10.04);
});

test('resume errors release resources and allow a new attempt', async t => {
  let fail = true;
  const contexts = fakeAudio(t, { resume: () => fail ? Promise.reject(new Error('Unavailable')) : Promise.resolve() });
  const audio = createReaderAudio(); t.after(() => audio.stop());
  await assert.rejects(audio.play({ kind: 'brown' }), /Unavailable/);
  assert.equal(contexts[0].sources[0].stopAt, 10.04);
  fail = false;
  assert.equal(await audio.play({ kind: 'binaural', frequency: 10 }), true);
  assert.equal(contexts[1].sources[1].frequency.value, 210);
});
