// Fixed coordinates keep server-rendered SVG identical during hydration.
const bars = [5, 11, 9, 14, 11, 10, 14, 18, 29, 20, 42, 14, 43, 19, 28, 16, 24, 33, 37, 55, 34, 66, 21, 53, 23, 24, 24, 42, 49, 53, 70, 43, 72, 25, 47, 21, 30, 32, 57, 56, 60, 71, 43, 61, 24, 30, 20, 42, 34, 60, 52, 54, 57, 35, 41, 19, 20, 17, 42, 27, 48, 36, 37, 33, 21, 19, 11, 19, 10, 24, 13, 19, 12, 9, 5];
export default function SignalArtwork() {
  return <div className="signal-art" aria-hidden="true">
    <svg viewBox="0 0 460 230" fill="none">
      <defs>
        <linearGradient id="signal-gradient" x1="0" y1="0" x2="460" y2="0" gradientUnits="userSpaceOnUse">
          <stop stopColor="#55e7cf" stopOpacity=".15"/><stop offset=".48" stopColor="#c3ff54"/><stop offset="1" stopColor="#55e7cf" stopOpacity=".45"/>
        </linearGradient>
        <filter id="signal-glow" x="-30%" y="-50%" width="160%" height="200%"><feGaussianBlur stdDeviation="5"/></filter>
      </defs>
      {[54, 79, 104, 129].map(r => <ellipse key={r} cx="244" cy="115" rx={Math.round(r * 165 / 100)} ry={r * 3 / 4} stroke="#91c9a7" strokeOpacity=".16" transform="rotate(-18 244 115)"/>)}
      <g stroke="url(#signal-gradient)" strokeWidth="4" strokeLinecap="round" filter="url(#signal-glow)" opacity=".55">
        {bars.map((h, i) => <path key={i} d={`M ${(140 + i * 58) / 10} ${115 - h / 2} v ${h}`}/>)}
      </g>
      <g stroke="url(#signal-gradient)" strokeWidth="2.5" strokeLinecap="round">
        {bars.map((h, i) => <path key={i} d={`M ${(140 + i * 58) / 10} ${115 - h / 2} v ${h}`}/>)}
      </g>
      <circle cx="352" cy="39" r="3" fill="#c3ff54"/><circle cx="112" cy="181" r="2" fill="#55e7cf"/>
    </svg>
    <span className="signal-caption"><i/> SIGNAL MONITOR <b>● ● ●</b></span>
  </div>;
}
