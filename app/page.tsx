'use client';

import { useEffect, useState } from 'react';
import type { Job, Qualities } from '@/lib/jobs';
import type { Inspection, MediaInfo } from '@/lib/inspection';
import SignalArtwork from './SignalArtwork';

type IconName = 'mark' | 'music' | 'video' | 'download' | 'link' | 'layers' | 'clock' | 'check' | 'arrow' | 'spark' | 'grid';
const icons: Record<IconName, React.ReactNode> = {
  mark: <><path d="M4 13v-2m4 6V7m4 13V4m4 13V7m4 6v-2" /></>,
  music: <><path d="M9 18V5l11-2v13M9 9l11-2" /><ellipse cx="6" cy="18" rx="3" ry="2" /><ellipse cx="17" cy="16" rx="3" ry="2" /></>,
  video: <><rect x="3" y="6" width="13" height="12" rx="2" /><path d="m16 10 5-3v10l-5-3" /></>,
  download: <><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4" /></>,
  link: <><path d="M10 13a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-2 2m3 5a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l2-2" /></>,
  layers: <><path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  check: <path d="m5 12 4 4L19 6" />, arrow: <path d="M5 12h14m-6-6 6 6-6 6" />,
  spark: <><path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5L12 3Z" /></>,
  grid: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></>
};
function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{icons[name]}</svg>;
}

export default function Home() {
  const [input, setInput] = useState('');
  const [batchLinks, setBatchLinks] = useState<string[] | null>(null);
  const [items, setItems] = useState<MediaInfo[]>([]);
  const [selections, setSelections] = useState<Qualities[]>([]);
  const [tab, setTab] = useState<'workspace' | 'history'>('workspace');
  const [jobs, setJobs] = useState<Job[]>([]);
  const [active, setActive] = useState<Job[]>([]);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  function clearInspection() {
    setItems([]); setSelections([]); setError('');
  }

  function openBatch() {
    setBatchLinks([input, '']);
    clearInspection();
  }

  function updateBatch(index: number, value: string) {
    setBatchLinks(previous => previous?.map((link, i) => i === index ? value : link) || []);
    clearInspection();
  }

  function pasteBatch(index: number, event: React.ClipboardEvent<HTMLInputElement>) {
    const links = event.clipboardData.getData('text').split(/[\n,]+/).map(s => s.trim()).filter(Boolean);
    if (links.length < 2) return;
    event.preventDefault();
    if (!batchLinks || batchLinks.length - 1 + links.length > 10) {
      setError('A batch can contain up to 10 links.');
      return;
    }
    setBatchLinks(previous => previous ? [...previous.slice(0, index), ...links, ...previous.slice(index + 1)] : previous);
    clearInspection();
  }

  function pasteSingle(event: React.ClipboardEvent<HTMLInputElement>) {
    const links = event.clipboardData.getData('text').split(/[\n,]+/).map(s => s.trim()).filter(Boolean);
    if (links.length < 2) return;
    event.preventDefault();
    if (links.length > 10) { setError('A batch can contain up to 10 links.'); return; }
    setBatchLinks(links); clearInspection();
  }

  function useSingleLink() {
    const filled = (batchLinks || []).filter(link => link.trim());
    if (filled.length > 1) {
      setError('Remove extra links before switching to single link.');
      return;
    }
    setInput(filled[0] || ''); setBatchLinks(null); clearInspection();
  }

  function toggleQuality(index: number, kind: keyof Qualities, quality: number) {
    setSelections(previous => previous.map((selection, i) => i !== index ? selection : {
      ...selection,
      [kind]: selection[kind].includes(quality)
        ? selection[kind].filter(q => q !== quality)
        : [...selection[kind], quality]
    }));
  }

  useEffect(() => {
    try {
      const ids: string[] = JSON.parse(localStorage.getItem('media-desk-jobs') || '[]');
      void Promise.all(ids.map(id => fetch(`/api/jobs/${id}`).then(r => r.ok ? r.json() : null).catch(() => null)))
        .then(list => setJobs(list.filter(Boolean)));
    } catch { /* Local history may be unavailable. */ }
  }, []);
  const pendingIds = jobs.filter(job => job.status === 'queued' || job.status === 'running').map(job => job.id).join(',');
  useEffect(() => {
    if (!pendingIds) return;
    const timer = setInterval(() => {
      void Promise.all(pendingIds.split(',').map(id => fetch(`/api/jobs/${id}`, { cache: 'no-store' }).then(r => {
        if (!r.ok) throw new Error('Could not read download status.');
        return r.json() as Promise<Job>;
      }).catch(() => null))).then(results => {
        const updates = new Map(results.filter((job): job is Job => job !== null).map(job => [job.id, job]));
        setJobs(previous => previous.map(job => updates.get(job.id) || job));
        setActive(previous => previous.map(job => updates.get(job.id) || job));
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [pendingIds]);

  async function inspect(event: React.FormEvent) {
    event.preventDefault();
    const urls = (batchLinks || [input]).flatMap(link => link.split(/[\n,]+/)).map(s => s.trim()).filter(Boolean);
    if (!urls.length || urls.length > 10) { setError('Enter between 1 and 10 links.'); return; }
    setError(''); setSubmitting(true);
    setItems([]); setSelections([]);
    try {
      const response = await fetch('/api/inspect', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ urls }) });
      let result = await response.json();
      if (!response.ok) throw new Error(result.error || result.detail || 'Could not inspect links.');
      while (result.status === 'queued' || result.status === 'running') {
        await new Promise(resolve => setTimeout(resolve, 1000));
        const status = await fetch(`/api/inspect/${result.id}`, { cache: 'no-store' });
        if (!status.ok) throw new Error('Could not read inspection status.');
        result = await status.json() as Inspection;
      }
      if (result.status === 'failed') throw new Error(result.error || 'Inspection failed.');
      const found = result.items as MediaInfo[];
      setItems(found);
      setSelections(found.map(item => ({
        audio: item.qualities.audio.includes(320) ? [320] : [],
        video: item.qualities.video.length ? [item.qualities.video[0]] : []
      })));
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not inspect links.'); }
    finally { setSubmitting(false); }
  }

  async function downloadSelected() {
    const selected = items.map((item, i) => ({ item, qualities: selections[i] }))
      .filter(({ qualities }) => qualities && (qualities.audio.length || qualities.video.length));
    if (!selected.length) { setError('Select at least one quality to download.'); return; }
    setError(''); setSubmitting(true);
    try {
      const response = await fetch('/api/download', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
          urls: selected.map(({ item }) => item.url), selections: selected.map(({ qualities }) => qualities)
        })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || result.detail || 'Could not start download.');
      const job = result as Job;
      setActive(previous => [job, ...previous]);
      setJobs(previous => [job, ...previous]);
      try {
        const ids: string[] = JSON.parse(localStorage.getItem('media-desk-jobs') || '[]');
        localStorage.setItem('media-desk-jobs', JSON.stringify([job.id, ...ids].slice(0, 100)));
      } catch { /* History is optional. */ }
      setItems([]); setSelections([]); setInput(''); setBatchLinks(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start download.');
    } finally { setSubmitting(false); }
  }

  function JobCard({ job }: { job: Job }) {
    return <div className="job-card">
      <div className="job-heading"><span className="job-icon"><Icon name={job.mode === 'audio' ? 'music' : 'video'} /></span>
        <div className="job-name"><strong>{job.mode === 'both' ? 'Audio & video' : job.mode === 'audio' ? 'Audio' : 'Video'} download</strong><small>{job.current} of {job.total} exports processed</small></div>
        <span className={`badge ${job.status}`}>{job.status}</span></div>
      {(job.status === 'queued' || job.status === 'running') && <><div className="progress"><span style={{ width: `${job.progress}%` }} /></div><small>{job.progress}% · {job.title || 'Preparing download'}</small></>}
      {job.error && <p className="job-error">{job.error}</p>}
      {['completed', 'partial'].includes(job.status) && job.bundle && <a className="file-link bundle-link" href={`/api/jobs/${job.id}/bundle`}><Icon name="download" size={16} /> Download all as ZIP</a>}
      {job.files.map((file, index) => <a className="file-link" key={file} href={`/api/jobs/${job.id}/files/${index}`}><Icon name="download" size={16} /><span>{file}</span></a>)}
    </div>;
  }

  return <div className="shell">
    <header className="topbar"><div className="nav-inner">
      <div className="brand"><span className="brand-mark"><Icon name="mark" size={25} /></span><span>Media Desk</span><span className="brand-tag">STUDIO</span></div>
      <nav aria-label="Main navigation">
        <button className={tab === 'workspace' ? 'selected' : ''} onClick={() => setTab('workspace')}><Icon name="grid" size={17} /> Workspace</button>
        <button className={tab === 'history' ? 'selected' : ''} onClick={() => setTab('history')}><Icon name="clock" size={17} /> History</button>
      </nav>
    </div></header>
    <main>
      <section className="intro"><div className="intro-copy"><div className="eyebrow"><span className="dot" /> MEDIA WORKSPACE</div>
        <h1>{tab === 'workspace' ? <>Your media, <span>on demand.</span></> : <>Download <span>history.</span></>}</h1>
        <p>{tab === 'workspace' ? 'Inspect links, pick your quality, and export audio or video.' : 'Find the files created in this browser history.'}</p></div>
        <SignalArtwork />
      </section>
      {tab === 'workspace' ? <>
        <div className="workspace-grid">
          <form className="panel form-panel" onSubmit={inspect}>
            <div className="section-heading"><span className="section-icon"><Icon name="download" /></span><div><h2>New download</h2><p>Inspect links to see available qualities.</p></div></div>
            {batchLinks ? <div className="field batch-composer">
              <div className="batch-header">
                <div className="batch-heading"><span className="batch-icon"><Icon name="layers" size={21} /></span>
                  <div><strong>Batch downloads</strong><small>Each link gets its own quality options.</small></div>
                </div>
                <span className="batch-count">{batchLinks.filter(link => link.trim()).length} / 10</span>
              </div>
              <div className="batch-rows">
                {batchLinks.map((link, index) => <div className="batch-row" key={index}>
                  <span className="row-number">{String(index + 1).padStart(2, '0')}</span>
                  <input aria-label={`Media link ${index + 1}`} type="text" inputMode="url" value={link} disabled={submitting}
                    onChange={e => updateBatch(index, e.target.value)} onPaste={e => pasteBatch(index, e)} placeholder="Paste media link" />
                  <button type="button" className="remove-link" aria-label={`Remove link ${index + 1}`} disabled={submitting || batchLinks.length === 1}
                    onClick={() => { setBatchLinks(previous => previous?.filter((_, i) => i !== index) || null); clearInspection(); }}>×</button>
                </div>)}
              </div>
              <div className="batch-actions">
                <button type="button" className="add-link" disabled={submitting || batchLinks.length >= 10}
                  onClick={() => { setBatchLinks(previous => [...(previous || []), '']); clearInspection(); }}>+ Add another link</button>
                <button type="button" className="single-link" disabled={submitting} onClick={useSingleLink}>Single link</button>
              </div>
              <p className="batch-note">You can also paste a list of links into any row.</p>
            </div> : <div className="field">
              <label htmlFor="links">Media link</label>
              <div className="input-wrap"><Icon name="link" size={19} /><input id="links" type="text" inputMode="url" value={input} disabled={submitting}
                onChange={e => { setInput(e.target.value); clearInspection(); }} onPaste={pasteSingle} placeholder="Paste your media link here…" /></div>
              <button type="button" className="batch-card" disabled={submitting} onClick={openBatch}>
                <span className="batch-illustration" aria-hidden="true">
                  <span className="mini-card mini-back" /><span className="mini-card mini-middle" />
                  <span className="mini-card mini-front"><Icon name="video" size={17} /><i /></span>
                </span>
                <span className="batch-card-copy"><span className="batch-pill">MULTI-FILE</span><strong>Add multiple files</strong>
                  <small>Queue up to 10 links in one download.</small></span>
                <span className="batch-open" aria-hidden="true"><Icon name="arrow" size={19} /></span>
              </button>
            </div>}
            <button className="primary" disabled={submitting} type="submit"><Icon name="link" size={19} />{submitting ? 'Processing…' : 'Inspect links'}<Icon name="arrow" size={18} /></button>
            {items.length > 0 && <div className="inspection-results">
              <h2>Available qualities</h2>
              {items.map((item, index) => <div className="media-result" key={`${item.url}-${index}`}>
                <strong className="media-title">{item.title || item.url}</strong>
                {item.error ? <p className="job-error">{item.error}</p> : <>
                  {(['video', 'audio'] as const).map(kind => item.qualities[kind].length > 0 && <div className="result-group" key={kind}>
                    <div className="quality-heading"><Icon name={kind === 'audio' ? 'music' : 'video'} size={17} /><strong>{kind === 'audio' ? 'MP3 export bitrate' : 'Video resolution'}</strong></div>
                    <div className="quality-options">{item.qualities[kind].map(q =>
                      <button type="button" key={q} disabled={submitting} aria-pressed={selections[index]?.[kind].includes(q) || false}
                        className={selections[index]?.[kind].includes(q) ? 'quality selected-quality' : 'quality'} onClick={() => toggleQuality(index, kind, q)}>
                        {kind === 'audio' ? `${q} kbps` : q === 2160 ? '4K (2160p)' : `${q}p`}
                      </button>)}</div>
                    {kind === 'audio' && <small>{item.audioBitrate ? `Source audio approximately ${item.audioBitrate} kbps. ` : ''}MP3 bitrates are conversion options.</small>}
                  </div>)}
                  {!item.qualities.video.length && !item.qualities.audio.length && <p>No supported qualities were identified.</p>}
                </>}
              </div>)}
              <button type="button" className="primary" disabled={submitting} onClick={downloadSelected}><Icon name="download" size={19} />{submitting ? 'Processing downloads…' : 'Download selected'}</button>
            </div>}
            {error && <p role="alert" className="error">{error}</p>}
          </form>
          <aside className="side-panel">
            <div className="art" aria-hidden="true"><div className="art-orbit orbit-one" /><div className="art-orbit orbit-two" /><div className="art-disc"><Icon name="mark" size={56} /></div><span className="art-star star-one">✦</span><span className="art-star star-two">✧</span></div>
            <div className="side-content"><div className="side-title"><Icon name="spark" size={19} /> How it works</div>
              <div className="steps">{[['Inspect links', 'Paste links to discover available formats.'], ['Select qualities', 'Choose resolutions and MP3 bitrates for each item.'], ['Save your files', 'Download completed files to your device.']].map(([title, desc], i) => <div className="step" key={title}><span>{i + 1}</span><div><strong>{title}</strong><p>{desc}</p></div></div>)}</div>
            </div>
          </aside>
        </div>
        {active.length > 0 && <section className="results"><h2>Recent downloads</h2>{active.map(job => <JobCard key={job.id} job={job} />)}</section>}
      </> : <section className="results">{jobs.length ? jobs.map(job => <JobCard key={job.id} job={job} />) : <div className="empty"><Icon name="clock" size={28} /><h2>No downloads yet</h2><p>Your completed and recent downloads will appear here.</p><button className="text-button" onClick={() => setTab('workspace')}>Go to workspace →</button></div>}</section>}
      <footer><Icon name="layers" size={16} /> Media Desk <span>·</span> Download only content you have permission to save.</footer>
    </main>
  </div>;
}
