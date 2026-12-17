export type Direction = -1 | 1;
export type PageDrag = {
  move: (progress: number, y: number) => void;
  release: (commit: boolean) => void;
};
export type ReaderSurface = {
  bounds: () => { left: number; width: number; top: number; height: number };
  paged: () => boolean;
  toggle: () => void;
  turn: (direction: Direction) => void;
  fold: (direction: Direction, y: number) => PageDrag | null;
};

// A quick flick can finish a short pull. Pulling back before release cancels it.
export function finishTurn(progress: number, velocity: number) {
  return velocity > -.35 && (progress >= .32 || (progress >= .045 && velocity >= .42));
}

export function bindReaderGestures(element: HTMLElement, surface: ReaderSurface) {
  const doc = element.ownerDocument;
  let start: { id: number; x: number; y: number; time: number; width: number; height: number; left: number; top: number } | null = null;
  let drag: PageDrag | null = null;
  let direction: Direction | null = null;
  let lastX = 0, lastTime = 0, velocity = 0;
  const cancel = () => {
    drag?.release(false);
    start = drag = direction = null;
  };
  const down = (event: PointerEvent) => {
    if (!event.isPrimary) return cancel();
    if (event.button !== 0 || (event.target as Element).closest("button,a,input,select,textarea,summary,label")) return;
    const { width, height, left, top } = surface.bounds();
    start = { id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp, width, height, left, top };
    const at = (start.x - start.left) / start.width;
    if (surface.paged() && event.pointerType === "mouse" && (at < .08 || at > .92)) event.preventDefault();
    lastX = start.x;
    lastTime = start.time;
    velocity = 0;
  };
  const move = (event: PointerEvent) => {
    if (!start || start.id !== event.pointerId || !surface.paged()) return;
    const dx = event.clientX - start.x, dy = event.clientY - start.y;
    if (!direction) {
      if (Math.hypot(dx, dy) < 8) return;
      if (Math.abs(dx) <= Math.abs(dy) || !doc.getSelection()?.isCollapsed) return cancel();
      direction = dx < 0 ? 1 : -1;
      if (event.pointerType === "mouse") element.setPointerCapture(event.pointerId);
      drag = surface.fold(direction, (start.y - start.top) / start.height);
    }
    const dt = event.timeStamp - lastTime;
    if (dt > 0) velocity = (lastX - event.clientX) * direction / dt;
    lastX = event.clientX;
    lastTime = event.timeStamp;
    drag?.move(Math.min(1, Math.max(0, -dx * direction / start.width)), (event.clientY - start.top) / start.height);
  };
  const up = (event: PointerEvent) => {
    if (!start || start.id !== event.pointerId) return;
    const { x, y, time, left, width } = start;
    const dx = event.clientX - x, dy = event.clientY - y;
    if (!doc.getSelection()?.isCollapsed) return cancel();
    if (direction) {
      const commit = finishTurn(-dx * direction / width, event.timeStamp - lastTime < 90 ? velocity : 0);
      if (drag) drag.release(commit);
      else if (commit) surface.turn(direction);
    } else if (Math.hypot(dx, dy) < 8 && event.timeStamp - time < 450) {
      const at = (x - left) / width;
      if (!surface.paged() || (at > .29 && at < .71)) surface.toggle();
      else surface.turn(at < .5 ? -1 : 1);
    }
    start = drag = direction = null;
  };
  element.addEventListener("pointerdown", down);
  element.addEventListener("pointermove", move);
  element.addEventListener("pointerup", up);
  element.addEventListener("pointercancel", cancel);
  element.addEventListener("lostpointercapture", cancel);
  return () => {
    cancel();
    element.removeEventListener("pointerdown", down);
    element.removeEventListener("pointermove", move);
    element.removeEventListener("pointerup", up);
    element.removeEventListener("pointercancel", cancel);
    element.removeEventListener("lostpointercapture", cancel);
  };
}
