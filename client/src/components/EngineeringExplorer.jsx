import { useEffect, useState } from 'react';
import { apiFetch } from '../services/api';
import { pathFor } from '../services/engineeringFlow';
import './EngineeringExplorer.css';

const icons = { browser:'▣', api:'›_', auth:'✓', rate:'◷', quota:'◷', cache:'▱', hit:'↯', gemini:'✦', save:'↓', supabase:'▱', response:'✓' };
const names = { browser:'Student browser', api:'Express API', auth:'Supabase Auth', rate:'Request limit', quota:'Generation quota', cache:'Cloud Cache', hit:'Saved result', gemini:'Gemini AI', save:'Save result', supabase:'Supabase', response:'Response to student' };

function downloadOpenAPI(spec) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(spec, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'fahhem-openapi.json';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function FlowMap({ flow, path, index, hit }) {
  const node = (id, sub) => {
    const position = path.indexOf(id);
    const state = position < 0 ? 'inactive' : index === position ? 'active' : index > position ? 'passed' : '';
    return <div className={`eng-node eng-${id} ${state}`} aria-current={state === 'active' ? 'step' : undefined}>
      <span className="eng-node-icon" aria-hidden="true">{icons[id]}</span>
      <div><strong>{names[id]}</strong><small>{sub}</small></div>
      {state === 'passed' && <span className="eng-check" aria-label="Completed">✓</span>}
    </div>;
  };
  const arrow = (label, muted = false) => <div className={`eng-arrow ${muted ? 'muted' : ''}`} aria-hidden="true"><span>↓</span>{label && <small>{label}</small>}</div>;
  return <div className="eng-map">
    {node('browser','React · Fahhem')}
    {arrow(flow.kind === 'direct' ? 'HTTPS · Supabase SDK' : 'HTTPS / same-origin proxy')}
    {flow.kind === 'direct' ? node('supabase',flow.id === 'login' ? 'Google OAuth + PKCE' : 'Private data · Row Level Security') : <>
      {node('api',flow.path)}
      {flow.kind !== 'health' && <>{arrow('Bearer token')}{node('auth','Verify account identity')}{arrow('Verified request')}{node('rate','Per-account rolling request window')}{arrow('Allowed request')}
      {flow.kind === 'cached' ? <>
        {node('cache','Account-scoped result lookup')}
        <div className="eng-branches">
          <div className={hit?'eng-branch chosen':'eng-branch'}>{arrow('HIT',!hit)}{node('hit','Reuse without an AI call')}</div>
          <div className={!hit?'eng-branch chosen':'eng-branch'}>{arrow('MISS',hit)}{node('quota','New generation only')}{arrow('Allowed',hit)}{node('gemini',flow.id === 'audio'?'Script → speech synthesis':'Generate + validate')}{arrow(null,hit)}{node('save','Attempt private cache write')}</div>
        </div>
      </> : <>{node('quota','Uncached generation quota')}{arrow('Allowed')}{node('gemini','Contextual tutoring · no cache')}</>}</>}
    </>}
    {arrow('Return result')}
    {node('response',flow.output)}
  </div>;
}
export default function EngineeringExplorer({ onBack }) {
  const [data,setData] = useState(null);
  const [error,setError] = useState('');
  const [retry,setRetry] = useState(0);
  const [selected,setSelected] = useState('explain');
  const [hit,setHit] = useState(false);
  const [index,setIndex] = useState(-1);
  const [running,setRunning] = useState(false);
  const [showContract,setShowContract] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    setData(null); setError('');
    apiFetch('/api/admin/explorer',{signal:controller.signal,cache:'no-store'}).then(async response => {
      if (response.status === 401 || response.status === 403) throw new Error('Access denied. Only the configured owner can open this page.');
      if (!response.ok) throw new Error('Could not load the documentation. Please try again.');
      const result = await response.json();
      if (!Array.isArray(result.flows) || !result.openapi?.paths) throw new Error('Invalid documentation response.');
      if (!controller.signal.aborted) setData(result);
    }).catch(err => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  },[retry]);
  const flow = data?.flows.find(item => item.id === selected);
  const path = flow ? pathFor(flow,hit) : [];
  const current = path[index];
  const finished = path.length > 0 && index === path.length - 1;
  useEffect(() => {
    if (!running || !flow) return;
    if (index >= path.length - 1) { setRunning(false); return; }
    const timer = setTimeout(() => setIndex(value => value + 1), 950);
    return () => clearTimeout(timer);
  },[running,index,flow,path.length]);
  function reset() { setRunning(false); setIndex(-1); }
  function choose(id) { reset(); setSelected(id); setShowContract(false); }
  function play() { if (running) { setRunning(false); return; } if (finished || index < 0) setIndex(0); setRunning(true); }
  const steps = { browser:'The student starts the request in the Fahhem interface.',api:'Express receives the request through the API.',auth:'The backend verifies the session with Supabase.',rate:'The API checks the per-account request rate, including cached requests.',quota:'Only a new AI generation consumes this feature’s rolling quota; over-limit requests return 429 with Retry-After.',cache:hit?'A validated saved result is found for the account.':'The requested result is not available in the cache.',hit:'The result is reused. No Gemini request is needed.',gemini:flow?.generation,save:'After validation, the server attempts to save the result in the private cache.',supabase:flow?.generation,response:'The result is returned to the student interface.' };
  const operation = flow && /^(GET|POST) (\/api\/\S+)$/.exec(flow.path);
  const contract = operation && data.openapi.paths[operation[2]]?.[operation[1].toLowerCase()];
  return <main className="engineering-page">
    <header className="engineering-header"><span className="fahhem-wordmark">FA<span className="accent">HH</span>EM</span><div className="eng-header-actions"><button type="button" className="eng-secondary" onClick={onBack}>← Back to Fahhem</button></div></header>
    <div className="eng-container">
      <div className="eng-heading"><div><p className="eng-eyebrow">OWNER WORKSPACE</p><h1>Engineering Explorer</h1><p>Trace the journey of a request through Fahhem.</p></div>{data && <button type="button" className="eng-secondary" onClick={()=>downloadOpenAPI(data.openapi)}>↓ OpenAPI JSON</button>}</div>
      {!data && <section className="eng-panel eng-loading">{error ? <><p role="alert">{error}</p><button type="button" className="eng-primary" onClick={()=>setRetry(value=>value+1)}>Retry</button></> : <p role="status">Verifying owner access…</p>}</section>}
      {data && flow && <div className="eng-layout">
        <aside className="eng-panel eng-sidebar"><h2>Request flows</h2>{data.flows.map(item=><button key={item.id} type="button" className={`eng-feature ${selected===item.id?'selected':''}`} onClick={()=>choose(item.id)} aria-pressed={selected===item.id}><span>{item.name}</span><small>{item.kind==='direct'?'Supabase':item.path.split(' ')[0]}</small></button>)}</aside>
        <section className="eng-panel eng-flow-panel">
          <div className="eng-flow-heading"><div><h2>{flow.name}</h2><code>{flow.path}</code></div><span className="eng-simulation">Simulation</span></div>
          {flow.kind==='cached' && <div className="eng-cache-controls"><span>Cache scenario</span><div>{[true,false].map(value=><button key={String(value)} type="button" aria-pressed={hit===value} onClick={()=>{reset();setHit(value);}}>{value?'HIT':'MISS'}</button>)}</div></div>}
          <FlowMap flow={flow} path={path} index={index} hit={hit}/>
          <div className="eng-sim-controls"><div className="eng-progress" aria-label="Simulation progress">{path.map((id,i)=><span key={id} className={i<=index?'done':''}/>)}</div>
            <p className="eng-live" aria-live="polite">{current ? steps[current] : 'Select a scenario and start the simulation.'}</p>
            <div className="eng-buttons"><button type="button" className="eng-primary" onClick={play}>{running?'Ⅱ Pause':finished?'↻ Replay':'▶ Simulate request'}</button><button type="button" className="eng-secondary" disabled={finished} onClick={()=>{setRunning(false);setIndex(value=>Math.min(path.length-1,value+1));}}>Next step</button><button type="button" className="eng-secondary" onClick={reset}>Reset</button></div>
            <small>Illustrative flow only · No live API calls or Gemini usage.</small>
          </div>
        </section>
        <aside className="eng-panel eng-detail"><h2>Request details</h2><dl><dt>Input</dt><dd>{flow.input}</dd><dt>Output</dt><dd>{flow.output}</dd><dt>Implementation</dt><dd>{flow.note}</dd></dl>
          {contract && <><h3>API responses</h3><div className="eng-statuses">{Object.entries(contract.responses).map(([code,result])=><div key={code}><code className={code==='200'?'ok':''}>{code}</code><span>{result.description}</span></div>)}</div><button className="eng-secondary" type="button" aria-expanded={showContract} onClick={()=>setShowContract(value=>!value)}>{showContract?'Hide':'Show'} OpenAPI contract</button>{showContract && <pre>{JSON.stringify(contract,null,2)}</pre>}</>}
          {!contract && <p className="eng-note">This flow uses managed Supabase services directly; it is not an Express endpoint.</p>}
        </aside>
      </div>}
    </div>
  </main>;
}
