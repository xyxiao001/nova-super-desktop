import { useContext, type ReactNode } from "react";
import type { WindowAppId } from "../platform/apps/appRegistry";
import { DesktopAppearanceContext } from "./desktopAppearance";
import NovaIcon from "./NovaIcon";
import MacAppIcon from "./liquidGlass/MacAppIcon";
import "./appIcons.css";

export type AppIconName = WindowAppId | "text-file" | "folder-file";
const folder = <><path d="M6 15a3 3 0 0 1 3-3h10l4 4h16a3 3 0 0 1 3 3v17H6Z" fill="#ffb42f" stroke="#d6901c"/><path d="M9 17h30v11H9Z" fill="#fff1c8" stroke="none"/><path d="M4 20h40l-3 19H7Z" fill="#ffda58" stroke="#efac26" /><path d="M12 24h23" stroke="#fff" opacity=".65" /></>;
const paper = <><rect x="11" y="7" width="27" height="35" rx="4" fill="currentColor" opacity=".18" stroke="none" /><path d="M10 6h20l7 7v25H10Z" fill="#fff" /><path d="M30 6v8h7M16 20h15M16 26h15M16 32h10" /><path d="M10 11h13" opacity=".4" /></>;
const marks: Record<AppIconName, ReactNode> = {
  music: <path d="M22 11v23c0 3-3 5-6 5s-5-2-5-4 2-4 5-4h3V14l18-4v20c0 3-3 5-6 5s-5-2-5-4 2-4 5-4h3V17l-12 3" fill="#fff" stroke="none" />,
  radio: <><path d="m13 11 23-6" stroke="#814626" strokeWidth="2.5"/><rect x="5" y="13" width="38" height="28" rx="6" fill="#fff6e7" stroke="#d78e49"/><rect x="9" y="18" width="30" height="7" rx="2" fill="#624d3e" stroke="none"/><path d="M14 20v3m5-3v3m5-3v3m5-3v3" stroke="#fbdca0"/><circle cx="34" cy="33" r="4" fill="#e8d6bd" stroke="#b79169"/><path d="M10 30h13m-13 3h13m-13 3h13" stroke="#a99072" strokeWidth="1.3"/></>,
  dividends: <><path d="M8 38V27m11 11V22m11 16V17m10 21V10" stroke="#fff" strokeWidth="5"/><circle cx="13" cy="13" r="8" fill="#ffcf62" stroke="none"/><path d="m10 10 3 3 3-3m-3 3v4m-3-3h6" stroke="#8a5100" strokeWidth="1.6"/></>,
  weather: <><circle cx="31" cy="16" r="10" fill="#ffce48" stroke="none"/><path d="M12 38a8 8 0 0 1-1-16 10 10 0 0 1 19-2 9 9 0 0 1 7 18Z" fill="#e7f3ff" stroke="none"/><path d="M12 35a6 6 0 0 1-1-12 10 10 0 0 1 19-2 8 8 0 0 1 6 14Z" fill="#fff" stroke="none"/></>,
  photo: <><rect x="5" y="13" width="38" height="28" rx="6" fill="#eff1f6" stroke="#888e9a"/><path d="m15 13 3-5h12l3 5" fill="#5c6472" stroke="#5c6472"/><rect x="8" y="16" width="32" height="22" rx="4" fill="#65707c" stroke="none"/><circle cx="24" cy="27" r="11" fill="#263446" stroke="#dae2eb" strokeWidth="2.5"/><circle cx="24" cy="27" r="7" fill="#446ca5" stroke="#172839"/><circle cx="24" cy="27" r="3.5" fill="#9ecfe8" stroke="none"/><circle cx="21" cy="24" r="2" fill="#fff" stroke="none"/><rect x="34" y="18" width="4" height="3" rx="1" fill="#ffe3a0" stroke="none"/></>,
  explorer: folder,
  folder: folder,
  "folder-file": folder,
  notes: <><rect x="7" y="5" width="34" height="38" rx="3" fill="#fffef9" stroke="#d2d2cc"/><path d="M10 5h28a3 3 0 0 1 3 3v8H7V8a3 3 0 0 1 3-3Z" fill="#ffd957" stroke="none"/><path d="M8 17h32" stroke="#d6bc6d" strokeDasharray="1 2" strokeWidth="1"/><path d="M13 23h23M13 29h23M13 35h17" stroke="#c0c4c9" strokeWidth="1.4"/></>,
  "text-file": paper,
  viewer: <g stroke="none">{["#f5b535","#f28543","#e55670","#b35dac","#757fc5","#54add0","#58bd9c","#a6c454"].map((color,index)=><ellipse key={color} cx="24" cy="14" rx="7.5" ry="12" fill={color} opacity=".85" transform={`rotate(${index*45} 24 24)`}/>)}<circle cx="24" cy="24" r="5" fill="#fff" opacity=".85"/></g>,
  reader: <><path d="M24 13C18 8 10 8 5 10v27c7-2 13 0 19 4 6-4 12-6 19-4V10c-5-2-13-2-19 3Z" fill="#fff9ea" stroke="#dc741f"/><path d="M24 13v27" stroke="#eecc97"/><path d="M10 16c3-1 6 0 9 1m-9 5c3-1 6 0 9 1m-9 5c3-1 6 0 9 1m10-11c3-1 6-2 9-1m-9 7c3-1 6-2 9-1m-9 7c3-1 6-2 9-1" stroke="#e2b98c" strokeWidth="1.3"/></>,
  calendar: <><rect x="6" y="5" width="36" height="38" rx="4" fill="#fff" stroke="#dedfe2"/><path d="M10 5h28a4 4 0 0 1 4 4v9H6V9a4 4 0 0 1 4-4Z" fill="#ff5b56" stroke="none"/><path d="M16 10h16" stroke="#fff" strokeWidth="2.2"/><path d="m15 25 4-3v14m8-14h9l-7 14" stroke="#323844" strokeWidth="2.8" fill="none"/></>,
  games: <><path d="M14 14h20c6 0 8 6 9 19 0 6-5 7-9 2l-4-4H18l-4 4c-4 5-9 4-9-2 1-13 3-19 9-19Z" fill="#f5f5ff" stroke="#c5c8f1"/><path d="M15 20v10M10 25h10" stroke="#596285" strokeWidth="3"/><circle cx="34" cy="22" r="2.5" fill="#f07885" stroke="none"/><circle cx="29" cy="28" r="2.5" fill="#7b91d7" stroke="none"/></>,
  cybercity: <><path d="M6 40h36M8 39V18h11v21M20 39V7h12v32M34 39V24h7v15" fill="#95a6e9" stroke="#bdc8fd" strokeWidth="1.2"/><path d="M12 24h3m-3 6h3m9-16h4m-4 7h4m-4 7h4m9 2h1" stroke="#f4e5a4" strokeWidth="2.5"/></>,
  settings: <><g fill="#59626f" stroke="none">{Array.from({ length: 12 }, (_, index) => <rect key={index} x="21" y="3" width="6" height="8" rx=".8" transform={`rotate(${index * 30} 24 24)`} />)}<circle cx="24" cy="24" r="16"/></g><circle cx="24" cy="24" r="12" fill="#8d98a5" stroke="#e4e8ed" strokeWidth="1.5"/><circle cx="24" cy="24" r="8" fill="#bac3cd" stroke="#566373" strokeWidth="2"/><circle cx="24" cy="24" r="4" fill="#485665" stroke="#dce3ec" strokeWidth="1"/></>,
  recycle: <><path d="M12 15h24l-2 26H14Z" fill="currentColor" opacity=".2" /><path d="M9 14h30M18 9h12M19 21v13M29 21v13" /><path d="M14 38h20" opacity=".4" /></>,
  calculator: <><rect x="8" y="6" width="32" height="36" rx="4" fill="#4c5560" stroke="#101a27"/><rect x="12" y="10" width="24" height="9" rx="1.5" fill="#b6c9c7" stroke="none"/><g fill="#d3d7dc" stroke="none"><rect x="12" y="23" width="6" height="6" rx="1"/><rect x="21" y="23" width="6" height="6" rx="1"/><rect x="12" y="32" width="6" height="6" rx="1"/><rect x="21" y="32" width="6" height="6" rx="1"/></g><rect x="30" y="23" width="6" height="15" rx="1" fill="#ffa543" stroke="none"/></>,
  drawing: <><path d="m11 35 20-27 7 5-20 27-9 3Z" fill="#f7c855" stroke="#be9450"/><path d="m11 35 6 5-9 3Z" fill="#eacda7" stroke="none"/><path d="m8 43 3-6 3 4Z" fill="#46536c" stroke="none"/><path d="m29 10 7 5m-19 19 15-20" stroke="#fff1a9"/><path d="M9 13h9m-9 5h6M30 32h9m-9 5h6" stroke="#77aee0" strokeWidth="3"/></>,
  focus: <><circle cx="24" cy="26" r="17" fill="#fff" stroke="#e25555"/><path d="M24 11a15 15 0 0 1 13 22L24 26Z" fill="#ffd9d9" stroke="none"/><path d="M19 5h10M24 5v4m12 2 4 4" stroke="#fff" strokeWidth="3"/><path d="M24 16v10l-6 6" stroke="#eb5160" strokeWidth="2.8"/><circle cx="24" cy="26" r="2" fill="#eb5160" stroke="none"/></>,
  mines: <><circle cx="24" cy="25" r="11" fill="currentColor" /><path d="M24 8v5m0 24v5M7 25h5m25 0h5M12 13l4 4m16 16 4 4M12 37l4-4m16-16 4-4" /><circle cx="20" cy="21" r="3" fill="#fff" stroke="none" /></>,
  chess: <><path d="M11 40h28M14 35h23l-3-8c9-7 2-21-9-21l-1 5-8 6-4 9 10 1 3-6v8l-8 6" fill="currentColor" opacity=".35" /><circle cx="26" cy="15" r="1.5" fill="currentColor" stroke="none" /></>,
  gomoku: <><path d="M7 15h34M7 25h34M7 35h34M15 7v34M25 7v34M35 7v34" opacity=".35" /><circle cx="15" cy="25" r="7" fill="currentColor" /><circle cx="35" cy="15" r="7" fill="#fff" /></>,
  tower: <><path d="M11 40V16h26v24M8 10h7v6h6v-6h6v6h6v-6h7v13H8Z" fill="currentColor" opacity=".3" /><path d="M20 40V29a4 4 0 0 1 8 0v11" fill="currentColor" /><path d="M9 40h30" /></>,
  youtd2: <><path d="m24 5 18 7v13c-2 9-11 16-18 19C17 41 8 34 6 25V12Z" fill="currentColor" opacity=".22" /><path d="m15 16 9 9 9-9M24 25v11" strokeWidth="3" /></>,
  wolfslot: <><rect x="5" y="12" width="38" height="28" rx="6" fill="currentColor" opacity=".2" /><path d="M17 17v16M31 17v16M10 20h3l-2 9m10-9h6l-4 9m12-9h3l-2 9" /><path d="M12 8h24" strokeWidth="3" /></>,
};
export default function AppIcon({ name, className = "" }: { name: AppIconName; className?: string }) {
  const system = useContext(DesktopAppearanceContext)?.system;
  if (system === "nova") return <NovaIcon name={name} className={className}/>;
  if (system === "macos") return <MacAppIcon name={name} className={className}/>;
  return <i className={`nova-app-icon icon-${name} ${className}`} aria-hidden="true"><svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" focusable="false">{marks[name]}</svg></i>;
}
