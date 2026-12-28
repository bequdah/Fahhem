import { useEffect, useState } from 'react';
import { deleteLecture, listLectures } from '../services/lectures';
import AccountMenu from './AccountMenu';
function Brand() { return <span className="fahhem-wordmark" aria-label="Fahhem">FA<span className="accent">HH</span>EM</span>; }

function FileCard({ lecture, busy, onOpen, onDelete }) {
  const [confirm, setConfirm] = useState(false);
  const title = lecture.file_name.replace(/\.(pdf|png|jpe?g)$/i, '') || lecture.file_name;
  const label = lecture.mime_type === 'application/pdf' ? 'PDF' : 'Image';
  const size = lecture.file_size < 1024 * 1024 ? `${Math.max(1, Math.round(lecture.file_size / 1024))} KB` : `${(lecture.file_size / (1024 * 1024)).toFixed(1)} MB`;
  return <article className="library-card">
    <div className="library-file-mark" aria-hidden="true">{label}</div>
    <div className="library-file-info"><h3>{title}</h3><p>{lecture.slide_count} {lecture.slide_count === 1 ? 'slide' : 'slides'} · {size}</p><p className="library-file-date">{new Date(lecture.created_at).toLocaleDateString(undefined, { dateStyle: 'medium' })}</p>{lecture.status !== 'ready' && <p className="account-error">Incomplete upload</p>}</div>
    <div className="library-card-actions">
      <button type="button" className="account-secondary" disabled={busy || lecture.status !== 'ready'} onClick={() => onOpen(lecture)}>Open</button>
      {confirm ? <><button type="button" className="account-danger" disabled={busy} onClick={() => onDelete(lecture)}>Confirm delete</button><button type="button" className="account-link" disabled={busy} onClick={() => setConfirm(false)}>Cancel</button></> :
        <button type="button" className="account-link library-delete" disabled={busy} onClick={() => setConfirm(true)} aria-label={`Delete ${lecture.file_name}`}>Delete</button>}
    </div>
  </article>;
}

export default function LectureLibrary({ account, onSignOut, onEngineering, onHome, onMistakes, syncNotice, onUpload, onOpen, loading, progress, uploadError }) {
  const [lectures, setLectures] = useState([]);
  const [pending, setPending] = useState(true);
  const [error, setError] = useState('');
  const [mutating, setMutating] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    setPending(true);
    setError('');
    listLectures(account.id).then(rows => { if (active) setLectures(rows); }).catch(err => { if (active) setError(err.message); }).finally(() => { if (active) setPending(false); });
    return () => { active = false; };
  }, [account.id, revision]);

  async function remove(lecture) {
    setMutating(true);
    setError('');
    try {
      await deleteLecture(lecture);
      setLectures(rows => rows.filter(row => row.id !== lecture.id));
    } catch (err) { setError(err.message); }
    finally { setMutating(false); }
  }

  const busy = loading || mutating;
  return <main className="library-page">
    <header className="library-header"><Brand /><AccountMenu account={account} onEngineering={onEngineering} onSignOut={onSignOut} onNavigate={onHome} onMistakes={onMistakes} inLibrary disabled={busy} /></header>
    <section className="library-main">
      <button type="button" className="library-home" onClick={onHome} disabled={busy}>← Back to Fahhem</button>
      <div className="library-heading"><div><h1>My Lectures</h1><p>Your personal lecture library.</p></div>
        <label className="library-upload account-primary upload-button">{loading ? `Reading… ${progress}%` : '+ Upload lecture'}<input type="file" accept="application/pdf,image/png,image/jpeg" disabled={busy} onChange={e => { const file = e.target.files?.[0]; e.target.value = ''; if (file) onUpload(file); }} /></label>
      </div>
      {syncNotice}
      {error && <div role="alert" className="library-alert"><span>{error}</span><button type="button" className="account-secondary" disabled={busy} onClick={() => setRevision(n => n + 1)}>Refresh</button></div>}
      {uploadError && <p className="account-error" dir="rtl" role="alert">{uploadError}</p>}
      {pending ? <p className="account-muted" role="status">Loading your library…</p> : lectures.length ? <div className="library-list">{lectures.map(lecture => <FileCard key={lecture.id} lecture={lecture} busy={busy} onOpen={onOpen} onDelete={remove} />)}</div> :
        !error && <div className="library-empty"><h2>No saved lectures yet</h2><p>Upload a PDF or image, then choose Save lecture in the viewer to keep it here.</p><span>PDF, PNG, JPG · Max 25 MB</span></div>}
    </section>
  </main>;
}
