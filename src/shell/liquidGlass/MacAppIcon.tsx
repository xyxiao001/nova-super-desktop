import { useId, type ReactNode } from "react";
import type { AppIconName } from "../AppIcon";
import "./macAppIcons.css";

const squircle = "M32 3C8 3 3 8 3 32s5 29 29 29 29-5 29-29S56 3 32 3Z";
const folder = (materials: Materials) => <><path d="M4 13h15l5 6h35v33H4Z" fill="#238ed8"/><path d="M6 16h13l5 6h32v27H6Z" fill="#b4ecff"/><path d="M3 26q0-4 4-4h50q4 0 4 4l-3 27H6Z" fill={`url(#${materials.FACE})`}/><path d="M7 24h50" stroke="#e5faff" strokeWidth="1.2"/><path d="M8 50h48" stroke="#1672ad" strokeOpacity=".3"/></>;

// Original vector artwork for the liquid theme. Each silhouette is drawn on a 64 px grid.
type Materials = { FACE: string; IVORY: string; METAL: string };
const artwork = (materials: Materials): Record<AppIconName, ReactNode> => ({
  music: <><path d="M27 18v27c0 5-12 8-13 2-1-5 6-8 10-7V20l25-6v26c0 6-12 9-14 3-1-5 6-8 11-7V23Z" fill={`url(#${materials.IVORY})`}/><path d="m27 19 19-5" stroke="#fff" strokeOpacity=".8"/></>,
  explorer: <><path d="M32 4c23 0 28 5 28 28s-5 28-28 28H28l4-25h-9Z" fill={`url(#${materials.IVORY})`}/><path d="m33 11-7 24h9l-2 17M18 22v5m28-5v5M16 40c8 8 23 8 32-1" fill="none" stroke="#173a63" strokeWidth="2.2"/></>,
  folder: folder(materials),
  "folder-file": folder(materials),
  radio: <><path d="m18 18 29-9" stroke="#674935" strokeWidth="2"/><rect x="10" y="19" width="44" height="34" rx="8" fill={`url(#${materials.IVORY})`}/><rect x="14" y="23" width="36" height="10" rx="3" fill="#423d46"/><path d="M19 26v4m6-4v4m6-4v4m6-4v4m6-4v4" stroke="#e9ba67"/><path d="M33 24v8" stroke="#ff694f" strokeWidth="2"/><circle cx="23" cy="43" r="8" fill={`url(#${materials.METAL})`}/><circle cx="23" cy="43" r="5" fill="#565962"/><path d="M37 38h11m-11 4h11m-11 4h11" stroke="#9b8c7d" strokeWidth="1.5"/></>,
  dividends: <><path d="M11 51V37m14 14V30m14 21V22m14 29V12" stroke="white" strokeWidth="7" strokeLinecap="round"/><circle cx="16" cy="16" r="11" fill="#ffda78"/><path d="m11 12 5 5 5-5m-5 5v6m-4-5h8" stroke="#97601d" strokeWidth="2.4"/></>,
  weather: <><circle cx="42" cy="22" r="11" fill="#ffbf32"/><circle cx="40" cy="19" r="8" fill="#ffe78a"/><path d="M17 51a10 10 0 0 1-2-20 13 13 0 0 1 25-3 11 11 0 1 1 6 23Z" fill="#93c9ed"/><path d="M17 47a9 9 0 0 1-1-18 12 12 0 0 1 23-2 10 10 0 0 1 7 20Z" fill={`url(#${materials.IVORY})`}/></>,
  photo: <><rect x="8" y="17" width="48" height="36" rx="8" fill={`url(#${materials.METAL})`}/><path d="m19 18 4-7h18l4 7" fill="#747e8d"/><rect x="11" y="25" width="42" height="20" rx="3" fill="#353d4c"/><circle cx="32" cy="34" r="16" fill="#bbc8d5"/><circle cx="32" cy="34" r="13" fill="#172e4b"/><circle cx="32" cy="34" r="10" fill="#426ba3"/><circle cx="32" cy="34" r="7" fill="#18344d"/><ellipse cx="29" cy="30" rx="5" ry="4" fill="#88d6ea"/><circle cx="35" cy="38" r="3" fill="#a17acf"/><rect x="46" y="20" width="6" height="3" rx="1" fill="#fff1ba"/></>,
  notes: <><rect x="10" y="10" width="44" height="46" rx="5" fill="#c9c9bd"/><rect x="10" y="7" width="44" height="46" rx="5" fill={`url(#${materials.IVORY})`}/><path d="M15 7h34q5 0 5 5v10H10V12q0-5 5-5" fill="#f6c936"/><path d="M11 23h42" stroke="#bf9c3c" strokeDasharray="1 2"/><path d="M17 31h30M17 38h30M17 45h22" stroke="#bec4cd" strokeWidth="1.3"/><path d="M15 9h34" stroke="#fff1a6"/></>,
  "text-file": <><path d="M13 4h25l14 14v42H13Z" fill="#b5c4d2"/><path d="M11 3h26l14 14v42H11Z" fill={`url(#${materials.IVORY})`}/><path d="M37 3v15h14" fill="#cbdce9"/><path d="M18 27h25M18 33h25M18 39h25M18 45h17" stroke="#9daec0" strokeWidth="1.6"/><path d="M18 51h12" stroke="#4ca6e3" strokeWidth="2"/></>,
  viewer: <g>{["#ffb83d","#ff7c46","#f0576c","#bc67b6","#7d80d1","#55b2e3","#5bc3a3","#abcf57"].map((color,index)=><path key={color} d="M32 32C15 29 18 7 28 8c10 0 12 14 4 24Z" fill={color} fillOpacity=".86" transform={`rotate(${index*45} 32 32)`}/>)}<circle cx="32" cy="32" r="4" fill="#fff9"/></g>,
  reader: <><path d="M10 16q11-5 22 2 11-7 22-2v34q-11-4-22 3-11-7-22-3Z" fill="#c96a1c"/><path d="M9 12q12-4 23 3 11-7 23-3v34q-12-4-23 3-11-7-23-3Z" fill={`url(#${materials.IVORY})`}/><path d="M32 15v34" stroke="#d5b57e"/><path d="M15 20q6 0 11 3m-11 4q6 0 11 3m-11 4q6 0 11 3m12-14q5-3 11-3m-11 10q5-3 11-3m-11 10q5-3 11-3" stroke="#c5ad88" strokeWidth="1.2"/></>,
  calendar: <><path d="M4 23h56V11Q56 4 43 4H21Q8 4 4 11Z" fill="#f45154"/><text x="32" y="18" textAnchor="middle" fill="white" fontSize="9" fontWeight="600" fontFamily="Arial,sans-serif" letterSpacing="1.3">NOVA</text><text x="32" y="51" textAnchor="middle" fill="#252e3e" fontSize="32" fontWeight="300" fontFamily="Arial,sans-serif">31</text></>,
  games: <><path d="M21 20h22c8 0 12 12 12 25 0 7-6 9-11 3l-7-7H27l-7 7c-5 6-11 4-11-3 0-13 4-25 12-25Z" fill="#aab4e4"/><path d="M21 17h22c8 0 12 12 12 25 0 7-6 9-11 3l-7-7H27l-7 7c-5 6-11 4-11-3 0-13 4-25 12-25Z" fill={`url(#${materials.IVORY})`}/><path d="M21 25v12m-6-6h12" stroke="#575b83" strokeWidth="3.4"/><circle cx="43" cy="27" r="3" fill="#ed738c"/><circle cx="38" cy="34" r="3" fill="#8d80d5"/><path d="M29 21h6" stroke="#ccd0e0" strokeWidth="2"/></>,
  cybercity: <><path d="M10 52V29h11v23M24 52V12h15v40M42 52V22h12v30" fill="#24345c" stroke="#95c9fb" strokeWidth="1.2"/><path d="M29 17h5m-5 7h5m-5 7h5m-5 7h5m-5 7h5M14 34h3m-3 7h3m29-13h4m-4 7h4m-4 7h4" stroke="#8eeeff" strokeWidth="2"/><path d="M8 53h48" stroke="#f38fdc" strokeWidth="2"/><circle cx="47" cy="12" r="4" fill="#f6c2ee"/></>,
  settings: <><g fill="#535d6a">{Array.from({length:12},(_,i)=><rect key={i} x="28" y="7" width="8" height="10" rx="1.5" transform={`rotate(${i*30} 32 32)`}/>)}<circle cx="32" cy="32" r="20"/></g><circle cx="32" cy="32" r="17" fill={`url(#${materials.METAL})`} stroke="#edf2f7"/><circle cx="32" cy="32" r="12" fill="#566374" stroke="#8693a2" strokeWidth="2"/><circle cx="32" cy="32" r="7.5" fill={`url(#${materials.METAL})`}/><circle cx="32" cy="32" r="4" fill="#4c5969"/></>,
  recycle: <><path d="m15 16 4 42q13 7 26 0l4-42" fill={`url(#${materials.METAL})`} fillOpacity=".65" stroke="#98adbd"/><ellipse cx="32" cy="16" rx="18" ry="5" fill="#627e94"/><ellipse cx="32" cy="16" rx="14" ry="3" fill="#c5d9e6"/><path d="m20 24 3 30m4-29 1 31m9-31-1 31m8-32-3 30M18 31h28M19 40h26M20 49h24" stroke="#7896aa" strokeOpacity=".65" strokeWidth="1.2"/><path d="m23 23 7-5 10 7-6 10Z" fill="#f5fbff" fillOpacity=".8"/></>,
  calculator: <><rect x="10" y="8" width="44" height="48" rx="7" fill="#303946"/><rect x="14" y="12" width="36" height="12" rx="3" fill="#a7c5c0"/><path d="M39 16h6m-6 4h6" stroke="#4b6c69"/><g fill={`url(#${materials.METAL})`}>{[15,26].flatMap(x=>[29,40].map(y=><rect key={`${x}-${y}`} x={x} y={y} width="8" height="8" rx="2"/>))}</g><rect x="38" y="29" width="11" height="19" rx="3" fill="#ffa243"/><path d="M41 37h5m-5 4h5" stroke="#fff" strokeWidth="1.5"/></>,
  drawing: <><path d="M13 11h34v43H13Z" fill={`url(#${materials.IVORY})`} stroke="#c9d1dd"/><path d="M19 22h21M19 30h21M19 38h15" stroke="#cbd9e9"/><g transform="rotate(37 33 32)"><path d="M29 8h9v35l-4.5 11L29 43Z" fill="#ffc04c"/><path d="M29 8h9v6h-9Z" fill="#ee9d9c"/><path d="M29 14h9v4h-9Z" fill={`url(#${materials.METAL})`}/><path d="M29 43h9l-4.5 11Z" fill="#ebc99b"/><path d="m31.5 49 2 5 2-5" fill="#384b60"/><path d="M32 19v23" stroke="#ffe89b"/></g></>,
  focus: <><path d="M26 9h12M32 9v5m14 0 5 5" stroke={`url(#${materials.IVORY})`} strokeWidth="4"/><circle cx="32" cy="35" r="21" fill={`url(#${materials.METAL})`}/><circle cx="32" cy="35" r="18" fill={`url(#${materials.IVORY})`}/><path d="M32 19a16 16 0 0 1 14 24L32 35Z" fill="#ffb5a3"/><path d="M32 23v12l-7 8" stroke="#e35759" strokeWidth="2.5"/><circle cx="32" cy="35" r="2.5" fill="#e35759"/></>,
  mines: <><path d="M32 10v44M10 32h44M16 16l32 32M16 48l32-32" stroke="#c2b6f0" strokeWidth="4"/><circle cx="32" cy="32" r="17" fill="#303552" stroke="#8c82b5" strokeWidth="1.5"/><ellipse cx="27" cy="25" rx="7" ry="5" fill="#c3c5e8"/><circle cx="39" cy="39" r="3" fill="#635b8e"/></>,
  chess: <><path d="M16 52h34l-3-6H20Z" fill="#d9d1bb"/><path d="M22 44c0-10 10-10 12-18l-7 4-10-3 5-11 10-7 2-5c13 4 19 16 13 28l-3 12Z" fill={`url(#${materials.IVORY})`} stroke="#d6d5c3"/><path d="M33 13c9 4 12 12 8 20" stroke="#b3ae98" strokeWidth="2"/><circle cx="31" cy="19" r="2" fill="#344b52"/><path d="m20 26 7-1" stroke="#a19d8c"/></>,
  gomoku: <><rect x="9" y="9" width="46" height="46" rx="6" fill="#e7b572"/><path d="M12 20h40M12 32h40M12 44h40M20 12v40M32 12v40M44 12v40" stroke="#a27446" strokeWidth="1"/><circle cx="21" cy="34" r="9" fill="#936e45" fillOpacity=".4"/><circle cx="20" cy="32" r="9" fill="#283440"/><ellipse cx="18" cy="29" rx="5" ry="3" fill="#62707b"/><circle cx="44" cy="20" r="9" fill={`url(#${materials.IVORY})`} stroke="#d1c5ad"/></>,
  tower: <><path d="M15 51V22h34v29" fill="#ead4b1"/><path d="M11 13h9v8h8v-8h9v8h8v-8h9v17H11Z" fill={`url(#${materials.IVORY})`}/><path d="M27 52V39a6 6 0 0 1 12 0v13" fill="#805845"/><path d="M15 33h8m19 0h7M17 42h6m19 0h7" stroke="#b39b7d"/><path d="M11 53h43" stroke="#fff1d0" strokeWidth="3"/></>,
  youtd2: <><path d="m32 7 23 9-3 22c-3 9-12 15-20 20-8-5-17-11-20-20L9 16Z" fill={`url(#${materials.METAL})`}/><path d="m32 12 18 7-3 18c-2 7-9 12-15 16-6-4-13-9-15-16l-3-18Z" fill="#297b70"/><path d="m22 23 10 11 10-11M32 34v12" stroke="#eff1cc" strokeWidth="4"/><path d="m24 17 8-3 8 3" stroke="#7cc6ac"/></>,
  wolfslot: <><rect x="8" y="15" width="46" height="39" rx="7" fill="#f9d985"/><rect x="12" y="23" width="38" height="22" rx="4" fill={`url(#${materials.IVORY})`}/><path d="M24 24v20M37 24v20" stroke="#d8b66f"/><path d="M16 29h5l-3 10m10-10h6l-4 10m10-10h6l-4 10" stroke="#d65f4e" strokeWidth="2"/><path d="M19 19h24M18 49h26" stroke="#b7873d" strokeWidth="2"/><path d="M55 38h4V20" stroke="#98a4b2" strokeWidth="3"/><circle cx="59" cy="17" r="4" fill="#e36a57"/></>,
});

export default function MacAppIcon({ name, className }: { name: AppIconName; className: string }) {
  const id = useId().replace(/:/g, "");
  const freeform = name === "folder" || name === "folder-file" || name === "text-file" || name === "recycle";
  // Resolve the shared material references per instance so repeated Dock/menu icons never share IDs.
  const materials = { FACE: `${id}-face`, IVORY: `${id}-ivory`, METAL: `${id}-metal` };
  return <i className={`nova-app-icon mac-app-icon icon-${name} ${className}`} aria-hidden="true">
    <svg viewBox="0 0 64 64" fill="none" strokeLinecap="round" strokeLinejoin="round" focusable="false">
      <defs>
        <linearGradient id={materials.FACE} x1="0" y1="0" x2=".2" y2="1"><stop stopColor="var(--mac-top)"/><stop offset="1" stopColor="var(--mac-bottom)"/></linearGradient>
        <linearGradient id={materials.IVORY} x2=".2" y2="1"><stop stopColor="#fff"/><stop offset="1" stopColor="#e9eff5"/></linearGradient>
        <linearGradient id={materials.METAL} x2=".8" y2="1"><stop stopColor="#f3f7fc"/><stop offset=".45" stopColor="#bcc8d5"/><stop offset=".7" stopColor="#e0e7ed"/><stop offset="1" stopColor="#8b9bad"/></linearGradient>
        <linearGradient id={`${id}-shine`} x2="0" y2="1"><stop stopColor="#fff" stopOpacity=".65"/><stop offset=".55" stopColor="#fff" stopOpacity="0"/><stop offset="1" stopColor="#1b3655" stopOpacity=".18"/></linearGradient>
        <clipPath id={`${id}-clip`}><path d={squircle}/></clipPath>
      </defs>
      {!freeform && <><path d={squircle} fill={`url(#${materials.FACE})`}/><path d={squircle} stroke={`url(#${id}-shine)`} strokeWidth="1.5"/></>}
      <g clipPath={freeform ? undefined : `url(#${id}-clip)`} className="mac-icon-art">
        {artwork(materials)[name]}
      </g>
    </svg>
  </i>;
}
