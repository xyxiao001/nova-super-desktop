import { useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { DESKTOP_ICON_MOVE_TOLERANCE, isCompactDesktopViewport } from "../../app/desktopIconInteraction";
import { APP_REGISTRY, LAUNCHER_APPS, type WindowAppId } from "../platform/apps/appRegistry";
import { allWindowInstances } from "../platform/windows/windowInstanceState";
import type { FutureWorkspaceProps } from "./FutureWorkspace";
import AppIcon from "./AppIcon";
import SystemGlyph from "./SystemGlyph";

type OrbitProps = Pick<FutureWorkspaceProps, "clock" | "onOpenCalendar" | "instances" | "onLaunch" | "onSearch" | "onPairApps" | "onViewChange">;
type Gesture = {
  pointer: number;
  startX: number;
  startY: number;
  source?: WindowAppId;
  track: DOMRect;
  angle: number;
  moved: boolean;
};

const step = 360 / LAUNCHER_APPS.length;

function angleAt(event: PointerEvent, track: DOMRect) {
  const x = (event.clientX - track.left) / track.width - .5;
  const y = (event.clientY - track.top) / track.height - .5;
  return Math.atan2(y, x) * 180 / Math.PI;
}

function appAt(target: Element | null) {
  return target?.closest<HTMLElement>("[data-orbit-app]")?.dataset.orbitApp as WindowAppId | undefined;
}

export default function AppOrbit({ clock, onOpenCalendar, instances, onLaunch, onSearch, onPairApps, onViewChange }: OrbitProps) {
  const track = useRef<HTMLDivElement>(null);
  const ghost = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const angle = useRef(0);
  const wheelTime = useRef(-Infinity);
  const suppressClick = useRef(false);
  const [drag, setDrag] = useState<{ source: WindowAppId; target?: WindowAppId } | null>(null);
  const windows = allWindowInstances(instances);

  function turn(degrees: number) {
    angle.current = degrees;
    track.current!.style.setProperty("--orbit-angle", degrees + "deg");
  }

  function begin(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || !event.isPrimary || (event.target as Element).closest(".orbit-center")) return;
    const button = (event.target as Element).closest("button");
    const bounds = track.current!.getBoundingClientRect();
    suppressClick.current = false;
    gesture.current = {
      pointer: event.pointerId, startX: event.clientX, startY: event.clientY,
      source: isCompactDesktopViewport() ? undefined : appAt(button),
      track: bounds, angle: angleAt(event, bounds), moved: false,
    };
    (button ?? event.currentTarget).setPointerCapture(event.pointerId);
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    const g = gesture.current;
    if (!g || event.pointerId !== g.pointer) return;
    if (!g.moved && Math.hypot(event.clientX - g.startX, event.clientY - g.startY) < DESKTOP_ICON_MOVE_TOLERANCE) return;
    g.moved = true;
    suppressClick.current = true;
    if (g.source) {
      const target = appAt(document.elementFromPoint(event.clientX, event.clientY));
      const source = g.source;
      const other = target === source ? undefined : target;
      setDrag((current) => current?.source === source && current.target === other ? current : { source, target: other });
      ghost.current!.style.transform = `translate(${event.clientX}px,${event.clientY}px)`;
    } else {
      const next = angleAt(event, g.track);
      track.current!.classList.add("turning");
      turn(angle.current + (next - g.angle + 540) % 360 - 180);
      g.angle = next;
    }
  }

  function end(event: PointerEvent<HTMLDivElement>) {
    const g = gesture.current;
    if (!g || g.pointer !== event.pointerId) return;
    gesture.current = null;
    if (!g.moved) return;
    if (g.source) {
      setDrag(null);
      const target = appAt(document.elementFromPoint(event.clientX, event.clientY));
      if (event.type === "pointerup" && target && target !== g.source) onPairApps(g.source, target);
    } else {
      track.current!.classList.remove("turning");
      turn(Math.round(angle.current / step) * step);
    }
  }

  return <div className="future-workspace-body app-orbit" role="group" aria-label="应用星环"
    onPointerDown={begin} onPointerMove={move} onPointerUp={end} onPointerCancel={end}
    onKeyDown={(event) => {
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        turn(angle.current + (event.key === "ArrowLeft" ? -step : step));
      }
    }}
    onWheel={(event) => {
      if (gesture.current || event.ctrlKey || event.timeStamp - wheelTime.current < 135) return;
      wheelTime.current = event.timeStamp;
      turn(angle.current + Math.sign(event.deltaY || event.deltaX) * step);
    }}>
    <div className="orbit-track" ref={track}>
      {LAUNCHER_APPS.map((app, index) => {
        const count = windows.filter((instance) => instance.app === app.id).length;
        const status = count > 1 ? `${count} 个窗口 · 选择窗口` : "继续";
        return <button key={app.id} className="future-app-card" data-orbit-app={app.id}
          data-dragging={drag?.source === app.id} data-pairing={drag?.target === app.id}
          style={{ "--slot": (index + .5) * step - 90 + "deg", "--order": index } as CSSProperties}
          title={count ? `${app.label} · ${status}` : app.label} aria-label={app.label}
          onClick={(event) => {
            if (suppressClick.current && event.detail !== 0) return;
            if (count > 1) onViewChange("windows");
            else onLaunch(app.id);
          }}>
          <AppIcon name={app.id} />
          <strong>{app.label.replace(/^NOVA /, "")}</strong>
          {count > 0 && <span className="app-running" aria-hidden="true"/>}
        </button>;
      })}
    </div>
    <div className="orbit-center">
      {drag ? <div className="orbit-pair" role="status">
        <div><AppIcon name={drag.source}/>{drag.target && <AppIcon name={drag.target}/>}</div>
        <strong>{drag.target ? "松开并排打开" : "拖到另一个应用上"}</strong>
        <span>{APP_REGISTRY[drag.source].label}{drag.target && "  +  " + APP_REGISTRY[drag.target].label}</span>
      </div> : <>
        <button className="space-time" aria-label="打开日历" onClick={onOpenCalendar}>
          <time>{clock.slice(-5)}</time><span>{clock.slice(0,-5)}</span>
        </button>
        <div className="orbit-controls">
          <button aria-label="逆时针旋转星环" onClick={() => turn(angle.current - step)}>‹</button>
          <button className="orbit-search" onClick={onSearch}><SystemGlyph name="search"/>搜索</button>
          <button aria-label="顺时针旋转星环" onClick={() => turn(angle.current + step)}>›</button>
        </div>
      </>}
    </div>
    <div className="orbit-ghost" ref={ghost} aria-hidden="true">{drag && <AppIcon name={drag.source}/>}</div>
    <span className="orbit-hint">滑动旋转<span> · 拖叠两个应用并排打开</span></span>
  </div>;
}
