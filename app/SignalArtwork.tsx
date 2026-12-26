export default function SignalArtwork() {
  const bars = Array.from({ length: 75 }, (_, i) => {
    const envelope = Math.sin(Math.PI * i / 74) ** 0.8;
    return 5 + envelope * (15 + 62 * Math.abs(Math.sin(i * 1.71) * Math.cos(i * 0.31)));
  });
  return <div className="signal-art" aria-hidden="true">
    <svg viewBox="0 0 460 230" fill="none">
      <defs>
        <linearGradient id="signal-gradient" x1="0" y1="0" x2="460" y2="0" gradientUnits="userSpaceOnUse">
          <stop stopColor="#55e7cf" stopOpacity=".15"/><stop offset=".48" stopColor="#c3ff54"/><stop offset="1" stopColor="#55e7cf" stopOpacity=".45"/>
        </linearGradient>
        <filter id="signal-glow" x="-30%" y="-50%" width="160%" height="200%"><feGaussianBlur stdDeviation="5"/></filter>
      </defs>
      {[54, 79, 104, 129].map(r => <ellipse key={r} cx="244" cy="115" rx={r * 1.65} ry={r * .75} stroke="#91c9a7" strokeOpacity=".16" transform="rotate(-18 244 115)"/>)}
      <g stroke="url(#signal-gradient)" strokeWidth="4" strokeLinecap="round" filter="url(#signal-glow)" opacity=".55">
        {bars.map((h, i) => <path key={i} d={`M ${14 + i * 5.8} ${115 - h / 2} v ${h}`}/>)}
      </g>
      <g stroke="url(#signal-gradient)" strokeWidth="2.5" strokeLinecap="round">
        {bars.map((h, i) => <path key={i} d={`M ${14 + i * 5.8} ${115 - h / 2} v ${h}`}/>)}
      </g>
      <circle cx="352" cy="39" r="3" fill="#c3ff54"/><circle cx="112" cy="181" r="2" fill="#55e7cf"/>
    </svg>
    <span className="signal-caption"><i/> SIGNAL MONITOR <b>● ● ●</b></span>
  </div>;
}
