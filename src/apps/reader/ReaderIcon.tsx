const paths = {
  back: "M20 12H4m7-7-7 7 7 7",
  contents: "M4 6h1m4 0h11M4 12h1m4 0h11M4 18h1m4 0h11",
  search: "M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 1 1 13 0ZM16 16l5 5",
  bookmark: "M6 4q0-1 1-1h10q1 0 1 1v17l-6-4-6 4Z",
  excerpt: "M14 5H5a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-8M10 11l8-8 3 3-8 8-4 1Z",
  focus: "M4 9V4h5m6 0h5v5m0 6v5h-5M9 20H4v-5",
  refresh: "M20 10a8 8 0 1 0-1 7M20 4v6h-6",
  stats: "M5 19v-6m7 6V4m7 15V9",
  plus: "M5 12h14M12 5v14",
};

export function ReaderIcon({ name }: { name: keyof typeof paths }) {
  return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d={paths[name]} />
  </svg>;
}
