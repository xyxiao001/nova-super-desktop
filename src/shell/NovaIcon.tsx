import type { CSSProperties, ReactNode } from "react";
import type { AppIconName } from "./AppIcon";

const folder = <><path fill="currentColor" opacity=".4" d="M3 20V8a2 2 0 0 1 2-2h6l3 3h12a2 2 0 0 1 2 2v4"/><path fill="currentColor" d="M4 13h24l-2 12H6Z"/></>;
const icons: Record<AppIconName, [string, ReactNode]> = {
  music: ["#ff2c6d", <><path d="M10 23V8l16-4v16M10 13l16-4" strokeWidth="2.4"/><g fill="currentColor"><ellipse cx="6.5" cy="23.5" rx="4" ry="3.3"/><ellipse cx="22.5" cy="20" rx="4" ry="3.3"/></g></>],
  radio: ["#ff7316", <><path d="m7 10 16-7"/><rect x="3" y="10" width="26" height="17" rx="4"/><circle cx="11" cy="18.5" r="4" fill="currentColor"/><path d="M20 16h5m-5 5h2"/></>],
  dividends: ["#008e91", <><path d="M5 27v-7m7 7V16m7 11V12m7 15V6" strokeWidth="3.5"/><circle cx="8" cy="8" r="5" fill="#ffd671" stroke="none"/></>],
  weather: ["#119fff", <><circle cx="20" cy="11" r="7" stroke="none" fill="#ffdb87"/><path fill="currentColor" d="M7 25a5 5 0 0 1 0-10 7 7 0 0 1 14 1 5 5 0 0 1 3 9Z"/></>],
  photo: ["#9357ff", <><circle cx="16" cy="16" r="12"/>{Array.from({length:6},(_,i)=><path key={i} d="m10 6 6 5-5 7" transform={`rotate(${i*60} 16 16)`}/>)}</>],
  explorer: ["#147aff", folder],
  folder: ["#147aff", folder],
  "folder-file": ["#147aff", folder],
  notes: ["#f5a009", <><rect x="6" y="4" width="20" height="24" rx="4"/><path d="M11 11h10m-10 5h10m-10 5h5"/></>],
  "text-file": ["#6591ea", <><path d="M7 4h12l6 6v18H7Zm12 0v7h6M12 16h8m-8 5h5"/></>],
  viewer: ["#00b49f", <><rect x="4" y="4" width="24" height="24" rx="6"/><circle cx="12" cy="12" r="2.2" fill="currentColor"/><path d="m5 23 7-6 4 3 6-7 6 7"/></>],
  reader: ["#ff5931", <><path d="M16 9Q9 5 3 7v18q7-2 13 2 6-4 13-2V7q-6-2-13 2Zm0 0v18"/><path d="M8 12q2 0 4 1m-4 4q2 0 4 1" opacity=".6"/></>],
  calendar: ["#ff4251", <><rect x="4" y="7" width="24" height="21" rx="4"/><path d="M10 4v6m12-6v6M4 14h24m-17 5h1m4 0h1m4 0h1m-12 4h1m4 0h1" strokeWidth="2.3"/></>],
  games: ["#6853ff", <><path d="M10 8h12q5 0 7 13c.8 6-3 6-8 1H11c-5 5-9 5-8-1Q5 8 10 8Z"/><path d="M8 15h6m-3-3v6m9-2h.2m3-3h.2" strokeWidth="2.5"/></>],
  cybercity: ["#008fcd", <path d="M3 27h26M5 26V13h7v13m0-13V5h9v21m0-11h6v11M16 10h1m-1 5h1m-1 5h1"/>],
  settings: ["#5977a5", <><path d="m13 4 1-1h4l1 3 4 2 3-1 3 5-3 3v3l2 3-3 5-4-1-3 2-1 2h-4l-1-3-4-2-3 1-3-5 3-3v-3l-2-3 3-5 4 1 3-2Z"/><circle cx="15.6" cy="16" r="5"/></>],
  recycle: ["#0fac80", <path d="M4 9h24M12 8V5h8v3m5 1-2 18H9L7 9m6 5v8m6-8v8"/>],
  calculator: ["#2464dc", <><rect x="6" y="3" width="20" height="26" rx="4"/><path d="M11 10h10m-10 6h.1m5 0h.1m5 0h.1m-10 6h.1m5 0h.1m5-1v2" strokeWidth="2.5"/></>],
  drawing: ["#f046a4", <path d="m6 21 16-17 6 6-16 16-8 2Zm1 0 5 5m6-18 6 6"/>],
  focus: ["#06bdaa", <><circle cx="16" cy="18" r="10.8"/><path d="M12 3h8m-4 4V3m0 9v6l4 2m4-10 2-2"/></>],
  mines: ["#b63beb", <><circle cx="16" cy="16" r="8"/><path d="M16 3v5m0 16v5M3 16h5m16 0h5M7 7l3 3m12 12 3 3M7 25l3-3m12-12 3-3"/></>],
  chess: ["#06bdaa", <path d="M5 28h22M8 23l8-7-1-3-4 4-5-2 3-7 6-4c8 0 10 7 8 12l2 7Z"/>],
  gomoku: ["#da8902", <><path d="M5 10h22M5 22h22M10 5v22M22 5v22"/><circle cx="10" cy="10" r="4" fill="currentColor"/><circle cx="22" cy="22" r="4"/></>],
  tower: ["#ff8103", <path d="M6 27V12L4 9V5h5v4h4V5h6v4h4V5h5v4l-2 3v15Zm7 0v-6a3 3 0 0 1 6 0v6"/>],
  youtd2: ["#08a876", <path d="M16 3 4 8v8q0 7 12 13 12-6 12-13V8ZM10 11l6 6 6-6m-6 6v6"/>],
  wolfslot: ["#fb2965", <><rect x="3" y="7" width="26" height="18" rx="4"/><path d="M7 13h4l-3 6m6-6h4l-3 6m6-6h4l-3 6"/></>],
};

export default function NovaIcon({name,className}: {name:AppIconName; className:string}) {
  const [tint, mark] = icons[name];
  return <i className={`nova-app-icon orbit-icon icon-${name} ${className}`} style={{"--tint":tint} as CSSProperties} aria-hidden="true">
    <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" strokeLinecap="round">{mark}</svg>
  </i>;
}
