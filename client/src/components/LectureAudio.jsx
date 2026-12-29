import { useEffect, useRef, useState } from 'react';
import { apiFetch } from '../services/api';
import { studyRequestError, displayStudyError } from '../services/studyRequestError';
import StudyRequestNotice from './StudyRequestNotice';

const formatTime = seconds => {
  const n = Math.max(0, Math.floor(seconds || 0));
  return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
};

function audioURL(base64) {
  const bytes = Uint8Array.from(atob(base64), char => char.charCodeAt(0));
  return URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' }));
}

export default function LectureAudio({ active, explanation }) {
  const [result, setResult] = useState(null);
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState('');
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState(1);
  const audio = useRef(null);
  const request = useRef(null);
  const url = useRef(null);

  useEffect(() => () => {
    request.current?.abort();
    request.current = null;
    audio.current?.pause();
    if (url.current) URL.revokeObjectURL(url.current);
    url.current = null;
  }, []);

  useEffect(() => {
    const element = audio.current;
    return () => element?.pause();
  }, [result]);

  async function generate() {
    if (request.current || result) return;
    const controller = new AbortController();
    request.current = controller;
    setStatus('loading');
    setError('');
    const timer = window.setTimeout(() => controller.abort(), 275000);
    try {
      const response = await apiFetch('/api/audio', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ explanation }), signal: controller.signal,
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw studyRequestError(response, data, 'تعذّر توليد الصوت. حاول مرة ثانية.');
      const recording = data?.audio;
      if (!Array.isArray(recording?.sentences) || !recording.sentences.length ||
          !Array.isArray(recording.starts) || recording.starts.length !== recording.sentences.length ||
          typeof recording.audio !== 'string' || !Number.isFinite(recording.duration) || recording.duration <= 0) {
        throw new Error('التسجيل الصوتي غير صالح.');
      }
      if (request.current !== controller) return;
      const src = audioURL(recording.audio);
      url.current = src;
      setResult({ sentences: recording.sentences, starts: recording.starts, duration: recording.duration, voice: recording.voice, src });
      setStatus('ready');
    } catch (err) {
      if (request.current !== controller) return;
      setError(controller.signal.aborted ? 'تأخر توليد الصوت. جرّب مرة ثانية.' : displayStudyError(err, 'تعذر توليد الصوت.'));
      setStatus('error');
    } finally {
      window.clearTimeout(timer);
      if (request.current === controller) request.current = null;
    }
  }

  useEffect(() => {
    if (active && status === 'idle') generate();
    if (!active) audio.current?.pause();
  }, [active, status]);

  function toggle() {
    const element = audio.current;
    if (!element) return;
    if (!element.paused) element.pause();
    else {
      if (element.ended) element.currentTime = 0;
      element.play().catch(() => setError('تعذر تشغيل الصوت. حاول مرة ثانية.'));
    }
  }
  function seek(seconds) {
    if (!audio.current || !result) return;
    audio.current.currentTime = Math.max(0, Math.min(seconds, result.duration));
    setTime(audio.current.currentTime);
  }
  const index = result ? Math.max(0, result.starts.findLastIndex(start => start <= time)) : 0;
  const title = explanation.title;

  return (
    <section className="lecture-audio" hidden={!active} aria-label="Audio explanation" dir="ltr">
      {status === 'loading' && <div className="lecture-audio-state" role="status" dir="rtl">
        <span className="loading-spinner" aria-hidden="true" />
        <strong>جاري تجهيز الشرح الصوتي...</strong>
        <p>ممكن يوخذ شوي أول مرة، وبعدها بنحفظه إلك.</p>
      </div>}
      {status === 'error' && <div className="lecture-audio-state" role="alert" dir="rtl">
        <StudyRequestNotice error={error} onRetry={generate} />
      </div>}
      {result && <>
        <audio ref={audio} src={result.src} preload="metadata"
          onTimeUpdate={event => setTime(event.currentTarget.currentTime)}
          onPlay={() => { setPlaying(true); setError(''); }}
          onPause={() => setPlaying(false)}
          onEnded={() => setPlaying(false)}
          onLoadedMetadata={event => { event.currentTarget.playbackRate = rate; }}
          onError={() => { setPlaying(false); setError('تعذر قراءة التسجيل الصوتي.'); }}
        />
        <p className="lecture-audio-title">{title} · Audio explanation</p>
        <div className="lecture-transcript">
          <p className="lecture-adjacent">{result.sentences[index - 1] || '\u00a0'}</p>
          <p className="lecture-current" key={index}>{result.sentences[index]}</p>
          <p className="lecture-adjacent">{result.sentences[index + 1] || '\u00a0'}</p>
        </div>
        <div className={`lecture-wave ${playing ? 'is-playing' : ''}`} aria-hidden="true">
          {[9, 19, 29, 12, 36, 23, 43, 29, 16, 36, 22, 9, 30, 16, 8, 20, 12, 5].map((height, i) =>
            <span key={i} style={{ height, animationDelay: `${i * -0.085}s`, opacity: i / 18 <= time / result.duration ? 1 : .28 }} />)}
        </div>
        <div className="lecture-progress">
          <input type="range" aria-label="Audio position" min={0} max={result.duration} step={0.1} value={Math.min(time, result.duration)}
            onChange={event => seek(Number(event.target.value))}
            style={{ '--progress': `${Math.min(100, time / result.duration * 100)}%` }} />
          <div><span>{formatTime(time)}</span><span>{formatTime(result.duration)}</span></div>
        </div>
        <div className="lecture-controls">
          <button type="button" className="lecture-rewind" onClick={() => seek(time - 10)} aria-label="Rewind ten seconds" title="Rewind 10 seconds">↶<small>10</small></button>
          <button type="button" className="lecture-play" onClick={toggle} aria-label={playing ? 'Pause audio' : 'Play audio'}>{playing ? <span className="lecture-pause-icon" /> : <span className="lecture-play-icon" />}</button>
          <select className="lecture-speed" aria-label="Playback speed" value={rate} onChange={event => {
            const speed = Number(event.target.value);
            setRate(speed);
            if (audio.current) audio.current.playbackRate = speed;
          }}>
            {[0.75, 1, 1.25, 1.5, 2].map(speed => <option key={speed} value={speed}>{speed}×</option>)}
          </select>
        </div>
        {error && <p className="error-message" role="alert" dir="rtl">{error}</p>}
        <p className="lecture-note">English · {result.voice || 'Charon'} · Approx. transcript timing</p>
      </>}
    </section>
  );
}
