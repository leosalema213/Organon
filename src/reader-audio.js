export const READER_AUDIO_MIN_HZ = 1;
export const READER_AUDIO_MAX_HZ = 40;

const clamp = (value, min, max, fallback) => Number.isFinite(Number(value)) ? Math.max(min, Math.min(max, Number(value))) : fallback;

export function noiseSamples(kind, length, random = Math.random) {
  const samples = new Float32Array(length);
  let brown = 0;
  for (let i = 0; i < length; i++) {
    const white = random() * 2 - 1;
    brown = (brown + white * 0.02) / 1.02;
    samples[i] = kind === 'brown' ? brown : white;
  }
  // Remove the brown loop's seam and DC offset before matching its loudness.
  if (kind === 'brown' && length > 1) {
    const difference = samples[length - 1] - samples[0];
    for (let i = 0; i < length; i++) samples[i] -= difference * i / (length - 1);
  }
  const mean = samples.reduce((sum, value) => sum + value, 0) / length;
  let energy = 0, peak = 0;
  for (let i = 0; i < length; i++) {
    samples[i] -= mean;
    energy += samples[i] ** 2; peak = Math.max(peak, Math.abs(samples[i]));
  }
  const scale = Math.min(0.13 / (Math.sqrt(energy / length) || 1), 0.9 / (peak || 1));
  for (let i = 0; i < length; i++) samples[i] *= scale;
  return samples;
}

export function createReaderAudio() {
  let active = null;
  function stop() {
    const session = active; active = null;
    if (!session) return;
    const { context, gain, sources } = session;
    gain.gain.cancelScheduledValues(context.currentTime);
    gain.gain.setTargetAtTime(0, context.currentTime, 0.008);
    for (const source of sources) { try { source.stop(context.currentTime + 0.04); } catch { /* Already stopped. */ } }
    setTimeout(() => { void context.close().catch(() => {}); }, 60);
  }
  function update({ volume, frequency }) {
    if (!active) return;
    const { context, gain, sources, kind } = active;
    if (volume !== undefined) gain.gain.setTargetAtTime(clamp(volume, 0, 100, 20) / 100, context.currentTime, 0.02);
    if (frequency !== undefined && kind === 'binaural') sources[1].frequency.setTargetAtTime(200 + clamp(frequency, READER_AUDIO_MIN_HZ, READER_AUDIO_MAX_HZ, 7), context.currentTime, 0.02);
  }
  async function play({ kind, frequency = 7, volume = 20 }) {
    stop();
    if (!['white', 'brown', 'binaural'].includes(kind)) throw new Error('Som inválido.');
    const context = new AudioContext();
    const session = { context, gain: context.createGain(), sources: [], kind };
    active = session;
    try {
      const { gain, sources } = session;
      gain.gain.value = 0;
      gain.connect(context.destination);
      if (kind === 'binaural') {
        const merger = context.createChannelMerger(2), level = context.createGain();
        level.gain.value = 0.18;
        merger.connect(level); level.connect(gain);
        for (let channel = 0; channel < 2; channel++) {
          const oscillator = context.createOscillator();
          sources.push(oscillator);
          oscillator.type = 'sine';
          oscillator.frequency.value = 200 + channel * clamp(frequency, READER_AUDIO_MIN_HZ, READER_AUDIO_MAX_HZ, 7);
          oscillator.connect(merger, 0, channel);
        }
      } else {
        const buffer = context.createBuffer(1, context.sampleRate * 8, context.sampleRate);
        buffer.copyToChannel(noiseSamples(kind, buffer.length), 0);
        const source = context.createBufferSource(); sources.push(source);
        source.buffer = buffer; source.loop = true; source.connect(gain);
      }
      const startAt = context.currentTime;
      for (const source of sources) source.start(startAt);
      await context.resume();
      if (active !== session) return false;
      if (context.state !== 'running') throw new Error('Áudio indisponível.');
      update({ volume });
      return true;
    } catch (error) {
      if (active === session) stop();
      throw error;
    }
  }
  return { play, stop, update };
}
