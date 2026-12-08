import React, { useEffect, useRef, useState } from 'react';
import { AudioLines, Pause, Play } from 'lucide-react';
import PopupMenu from './PopupMenu.jsx';
import { createReaderAudio, READER_AUDIO_MIN_HZ, READER_AUDIO_MAX_HZ } from './reader-audio.js';
import './reader-audio.css';

export default function ReaderAudio({ savedFrequency = 7, onFrequencyChange }) {
  const audio = useRef(null), mounted = useRef(false);
  const [kind, setKind] = useState('brown'), [frequency, setFrequency] = useState(() => String(savedFrequency)), [volume, setVolume] = useState(20);
  const [playing, setPlaying] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const validFrequency = frequency.trim() !== '' && Number.isFinite(Number(frequency)) && Number(frequency) >= READER_AUDIO_MIN_HZ && Number(frequency) <= READER_AUDIO_MAX_HZ;
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; audio.current?.stop(); };
  }, []);
  async function start(nextKind = kind, nextFrequency = frequency) {
    setBusy(true); setError(''); setPlaying(false);
    audio.current ||= createReaderAudio();
    try {
      const started = await audio.current.play({ kind: nextKind, frequency: Number(nextFrequency), volume });
      if (mounted.current) setPlaying(started);
    } catch { if (mounted.current) setError('Não foi possível iniciar o áudio. Tente novamente.'); }
    finally { if (mounted.current) setBusy(false); }
  }
  function preset(nextKind) {
    const nextFrequency = validFrequency ? frequency : String(savedFrequency);
    setKind(nextKind); setError('');
    if (nextKind === 'binaural') setFrequency(String(nextFrequency));
    if (playing) void start(nextKind, nextFrequency);
  }
  function changeFrequency(value) {
    setFrequency(value);
    if (value.trim() && Number.isFinite(Number(value)) && Number(value) >= READER_AUDIO_MIN_HZ && Number(value) <= READER_AUDIO_MAX_HZ) {
      audio.current?.update({ frequency: Number(value) });
      onFrequencyChange?.(Number(value));
    }
  }
  return <PopupMenu label={playing ? 'Som de fundo · reproduzindo' : 'Som de fundo'} icon={AudioLines} iconOnly className={`reader-audio-trigger${playing ? ' is-playing' : ''}`}>
    {() => <div className="reader-audio-panel">
      <strong>Som de fundo</strong>
      <div className="reader-audio-presets" role="group" aria-label="Presets de som">
        <button type="button" className="secondary" disabled={busy} aria-pressed={kind === 'brown'} onClick={() => preset('brown')}>Marrom</button>
        <button type="button" className="secondary" disabled={busy} aria-pressed={kind === 'white'} onClick={() => preset('white')}>Branco</button>
        <button type="button" className="secondary" disabled={busy} aria-pressed={kind === 'binaural'} onClick={() => preset('binaural')}>Binaural ajustável</button>
      </div>
      {kind === 'binaural' && <><label className="reader-audio-frequency">Frequência da batida (Hz)<input type="number" min={READER_AUDIO_MIN_HZ} max={READER_AUDIO_MAX_HZ} step="0.1" disabled={busy} value={frequency} aria-invalid={!validFrequency} onChange={event => changeFrequency(event.target.value)} /></label>
        <p>De 1 a 40 Hz. Use fones estéreo: cada ouvido recebe um tom diferente. O valor controla a diferença entre os tons.</p>
        {!validFrequency && <p role="alert">Informe uma frequência entre 1 e 40 Hz.</p>}</>}
      <label className="reader-audio-volume">Volume · {volume}%<input type="range" min="0" max="100" value={volume} disabled={busy} onChange={event => { const value = Number(event.target.value); setVolume(value); audio.current?.update({ volume: value }); }} /></label>
      <button type="button" className="secondary" disabled={busy || (!playing && kind === 'binaural' && !validFrequency)} onClick={() => { if (playing) { audio.current?.stop(); setPlaying(false); } else void start(); }}>{playing ? <Pause size={14} /> : <Play size={14} />}{busy ? 'Iniciando…' : playing ? 'Pausar' : 'Iniciar'}</button>
      {error && <p role="alert">{error}</p>}
    </div>}
  </PopupMenu>;
}
