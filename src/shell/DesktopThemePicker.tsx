import type { DesktopSystem } from "../../app/novaSettings";

export const DESKTOP_SYSTEMS = [
  { id: "macos", label: "macOS", detail: "Golden Gate" },
  { id: "windows", label: "Windows 11", detail: "经典桌面" },
  { id: "nova", label: "NOVA", detail: "星环空间" },
] as const;

export default function DesktopThemePicker({ value, onChange }: {
  value: DesktopSystem;
  onChange: (system: DesktopSystem) => void;
}) {
  return <div className="desktop-systems" role="group" aria-label="桌面系统">
    {DESKTOP_SYSTEMS.map(({id, label, detail}) => (
      <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)}>
        <span className={`system-preview preview-${id}`} aria-hidden="true">
          <img src={`/assets/desktop/${id}.jpg`} alt=""/>
          <i/><i/><i/>
        </span>
        <span className="system-caption"><strong>{label}</strong><small>{detail}</small></span>
        <span className="system-check" aria-hidden="true">{value === id && "✓"}</span>
      </button>
    ))}
  </div>;
}
