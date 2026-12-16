const glyphs = {
  nova: <><circle cx="12" cy="12" r="7.4"/><ellipse cx="12" cy="12" rx="11.8" ry="3.1" transform="rotate(-35 12 12)"/><circle cx="19.4" cy="5" r="1.5" fill="currentColor" stroke="none"/></>,
  search: <><circle cx="10.4" cy="10.4" r="6.9"/><path d="m16 16 5 5"/></>,
  apps: <>{[4,14].flatMap(x => [4,14].map(y => <rect key={x*20+y} x={x} y={y} width="6" height="6" rx="1.5"/>))}</>,
  files: <path d="M2.5 7V6A2 2 0 0 1 5 4h5l2 3h7.5a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2ZM3 10h18"/>,
  windows: <><rect x="3" y="7" width="14" height="13" rx="2.5"/><path d="M8 4h10a3 3 0 0 1 3 3v8"/></>,
  panel: <><path d="M4 16c1-1 2-2 2-7a6 6 0 1 1 12 0c0 5 1 6 2 7v1H4zm6 4q2 2 4 0"/></>,
  controls: <><rect x="3" y="4" width="18" height="6" rx="3"/><rect x="3" y="14" width="18" height="6" rx="3"/><circle cx="6.5" cy="7" r="1" fill="currentColor"/><circle cx="17.5" cy="17" r="1" fill="currentColor"/></>,
  appearance: <><rect x="3" y="4" width="18" height="13" rx="3"/><path d="M8 21h8m-4-4v4m-5-9 3-3 3 3 3-2 2 2"/></>,
  sound: <path d="M3 9h4l5-4v14l-5-4H3zm13-1q4 4 0 8m3-11q7 7 0 14"/>,
  pet: <><path d="M6 17c0-2 4-7 6-7s6 5 6 7c0 5-4 2-6 2s-6 3-6-2Z"/><ellipse cx="8" cy="6" rx="1.4" ry="2"/><ellipse cx="16" cy="6" rx="1.4" ry="2"/><circle cx="4" cy="11" r="1.4"/><circle cx="20" cy="11" r="1.4"/></>,
  ai: <path d="M10 4q1 9 8 10-7 1-8 8-1-7-8-8 7-1 8-10Zm9-2v6m-3-3h6"/>,
  storage: <><ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v12c0 4 16 4 16 0V6M4 12c0 4 16 4 16 0"/></>,
  mac: <path fill="currentColor" stroke="none" d="M15.8 1c.2 2-1.6 5-4.6 5 0-2.5 2.2-4.7 4.6-5Zm4.8 15.7c-.8 2.5-3.1 6-5 6-1.4 0-2.2-.9-3.9-.9-1.6 0-2.6.9-4 .9-2.5 0-6-5.9-6-10.7C1.7 8 4.2 6 7.4 6c1.6 0 3.3 1.1 4.4 1.1C13 7.1 15 5.9 16.5 6c1.8 0 3.2.7 4.2 2-4.4 2.7-3.6 7 .0 8.7Z"/>,
};
export default function SystemGlyph({ name }: { name: keyof typeof glyphs }) {
  return <svg className="system-glyph" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{glyphs[name]}</svg>;
}
