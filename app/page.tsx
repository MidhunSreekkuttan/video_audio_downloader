'use client';

import { useEffect, useState } from 'react';
import type { Job, Qualities } from '@/lib/jobs';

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
  const [qualities, setQualities] = useState<Qualities>({ audio: [320], video: [1080] });
  const [input, setInput] = useState('');
  const [tab, setTab] = useState<'workspace' | 'history'>('workspace');
  const [jobs, setJobs] = useState<Job[]>([]);
  const [active, setActive] = useState<Job | null>(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  function toggleQuality(kind: keyof Qualities, quality: number) {
    setQualities(previous => ({
      ...previous,
      [kind]: previous[kind].includes(quality)
        ? previous[kind].filter(q => q !== quality)
        : [...previous[kind], quality].sort((a, b) => a - b)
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
        setActive(previous => previous ? updates.get(previous.id) || previous : previous);
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [pendingIds]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const urls = input.split(/[\n,]+/).map(s => s.trim()).filter(Boolean);
    if (!urls.length || urls.length > 10) { setError('Enter between 1 and 10 links.'); return; }
    if (!qualities.audio.length && !qualities.video.length) { setError('Select at least one audio or video quality.'); return; }
    setError(''); setSubmitting(true);
    try {
      const response = await fetch('/api/download', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ urls, qualities }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not start download.');
      const job = result as Job;
      setActive(job);
      setJobs(previous => [job, ...previous]);
      try {
        const ids: string[] = JSON.parse(localStorage.getItem('media-desk-jobs') || '[]');
        localStorage.setItem('media-desk-jobs', JSON.stringify([job.id, ...ids].slice(0, 100)));
      } catch { /* History is optional. */ }
      setInput('');
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not start download.'); }
    finally { setSubmitting(false); }
  }

  function JobCard({ job }: { job: Job }) {
    return <div className="job-card">
      <div className="job-heading"><span className="job-icon"><Icon name={job.mode === 'audio' ? 'music' : 'video'} /></span>
        <div className="job-name"><strong>{job.mode === 'both' ? 'Audio & video' : job.mode === 'audio' ? 'Audio' : 'Video'} download</strong><small>{job.current} of {job.total} exports processed</small></div>
        <span className={`badge ${job.status}`}>{job.status}</span></div>
      {(job.status === 'queued' || job.status === 'running') && <><div className="progress"><span style={{ width: `${job.progress}%` }} /></div><small>{job.progress}% · {job.title || 'Preparing download'}</small></>}
      {job.error && <p className="job-error">{job.error}</p>}
      {job.status === 'completed' && job.bundle && <a className="file-link bundle-link" href={`/api/jobs/${job.id}/bundle`}><Icon name="download" size={16} /> Download all as ZIP</a>}
      {job.files.map((file, index) => <a className="file-link" key={file} href={`/api/jobs/${job.id}/files/${index}`}><Icon name="download" size={16} /><span>{file}</span></a>)}
    </div>;
  }

  return <div className="shell">
    <header className="topbar"><div className="nav-inner">
      <div className="brand"><span className="brand-mark"><Icon name="mark" size={25} /></span><span>Media Desk</span></div>
      <nav aria-label="Main navigation">
        <button className={tab === 'workspace' ? 'selected' : ''} onClick={() => setTab('workspace')}><Icon name="grid" size={17} /> Workspace</button>
        <button className={tab === 'history' ? 'selected' : ''} onClick={() => setTab('history')}><Icon name="clock" size={17} /> History</button>
      </nav>
    </div></header>
    <main>
      <section className="intro"><div className="eyebrow"><span className="dot" /> MEDIA WORKSPACE</div>
        <h1>{tab === 'workspace' ? 'Download your media' : 'Download history'}</h1>
        <p>{tab === 'workspace' ? 'Turn supported links into audio and video files, all in one place.' : 'Find the files created in this browser session history.'}</p>
      </section>
      {tab === 'workspace' ? <>
        <div className="workspace-grid">
          <form className="panel form-panel" onSubmit={submit}>
            <div className="section-heading"><span className="section-icon"><Icon name="download" /></span><div><h2>New download</h2><p>Configure your media export.</p></div></div>
            <div className="field"><label>Output qualities</label>
              <div className="quality-groups">
                {(['audio', 'video'] as const).map(kind => <div className="quality-group" key={kind}>
                  <div className="quality-heading"><Icon name={kind === 'audio' ? 'music' : 'video'} size={19} /><strong>{kind === 'audio' ? 'Audio · MP3' : 'Video · MP4'}</strong></div>
                  <div className="quality-options">{(kind === 'audio' ? [128, 192, 256, 320] : [480, 720, 1080, 1440, 2160]).map(q =>
                    <button type="button" key={q} aria-pressed={qualities[kind].includes(q)} className={qualities[kind].includes(q) ? 'quality selected-quality' : 'quality'} onClick={() => toggleQuality(kind, q)}>
                      {kind === 'audio' ? `${q} kbps` : q === 2160 ? '4K' : `${q}p`}
                    </button>)}</div>
                </div>)}
              </div>
              <div className="hint">Select any combination. Video uses the best available quality up to each selection.</div>
            </div>
            <div className="field"><label htmlFor="links">Media links</label><div className="input-wrap"><Icon name="link" size={19} /><textarea id="links" value={input} onChange={e => setInput(e.target.value)} placeholder="Paste your media links here…" rows={5} /></div>
              <div className="hint"><span>One URL per line, or separate with commas.</span><span>Max 10</span></div></div>
            {error && <p role="alert" className="error">{error}</p>}
            <button className="primary" disabled={submitting} type="submit"><Icon name="download" size={19} />{submitting ? 'Starting…' : 'Start download'}<Icon name="arrow" size={18} /></button>
          </form>
          <aside className="side-panel">
            <div className="art" aria-hidden="true"><div className="art-orbit orbit-one" /><div className="art-orbit orbit-two" /><div className="art-disc"><Icon name="mark" size={56} /></div><span className="art-star star-one">✦</span><span className="art-star star-two">✧</span></div>
            <div className="side-content"><div className="side-title"><Icon name="spark" size={19} /> How it works</div>
              <div className="steps">{[['Add your links', 'Paste links from a supported source.'], ['Select qualities', 'Choose multiple MP3 and MP4 qualities.'], ['Save your files', 'Download completed files to your device.']].map(([title, desc], i) => <div className="step" key={title}><span>{i + 1}</span><div><strong>{title}</strong><p>{desc}</p></div></div>)}</div>
            </div>
          </aside>
        </div>
        {active && <section className="results"><h2>Current download</h2><JobCard job={active} /></section>}
      </> : <section className="results">{jobs.length ? jobs.map(job => <JobCard key={job.id} job={job} />) : <div className="empty"><Icon name="clock" size={28} /><h2>No downloads yet</h2><p>Your completed and recent downloads will appear here.</p><button className="text-button" onClick={() => setTab('workspace')}>Go to workspace →</button></div>}</section>}
      <footer><Icon name="layers" size={16} /> Media Desk <span>·</span> Download only content you have permission to save.</footer>
    </main>
  </div>;
}
