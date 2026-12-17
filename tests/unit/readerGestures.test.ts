import { describe, expect, it, vi } from "vitest";
import { bindReaderGestures, finishTurn } from "../../src/apps/reader/readerGestures";

describe("reader page gestures", () => {
  it("distinguishes slow pulls, flicks and a reversal at release", () => {
    expect(finishTurn(.15, .1)).toBe(false);
    expect(finishTurn(.15, .7)).toBe(true);
    expect(finishTurn(.45, 0)).toBe(true);
    expect(finishTurn(.45, -.55)).toBe(false);
  });

  function surface(paged = true) {
    const selected = { isCollapsed: true };
    const element = Object.assign(new EventTarget(), {
      ownerDocument: { getSelection: () => selected },
      closest: () => null,
    });
    const turn = vi.fn(), toggle = vi.fn(), move = vi.fn(), release = vi.fn();
    const detach = bindReaderGestures(element as unknown as HTMLElement, {
      bounds: () => Object.create({ left: 400, top: 0, width: 400, height: 700 }),
      paged: () => paged, toggle, turn, fold: () => ({ move, release }),
    });
    const pointer = (type: string, x: number, y = 340) => element.dispatchEvent(Object.assign(new Event(type), {
      pointerType: "touch", isPrimary: true, pointerId: 1, button: 0, clientX: 400 + x, clientY: y,
    }));
    return { pointer, selected, turn, toggle, move, release, detach };
  }

  it("resolves tap zones relative to the visible EPUB column", () => {
    const { pointer, toggle, turn } = surface();
    for (const x of [30, 200, 365]) { pointer("pointerdown", x); pointer("pointerup", x); }
    expect(turn.mock.calls).toEqual([[-1], [1]]);
    expect(toggle).toHaveBeenCalledOnce();
  });

  it("owns the turn through release or cancellation without a second tap", () => {
    const { pointer, turn, move, toggle, release } = surface();
    for (const end of ["pointercancel", "pointerup"]) {
      pointer("pointerdown", 330);
      pointer("pointermove", 130);
      pointer(end, 130);
    }
    expect(move).toHaveBeenCalledWith(.5, 340 / 700);
    expect(release.mock.calls).toEqual([[false], [true]]);
    expect(turn).not.toHaveBeenCalled();
    expect(toggle).not.toHaveBeenCalled();
  });

  it("leaves text selections and vertical scrolling alone", () => {
    const { pointer, selected, toggle, turn, detach } = surface(false);
    pointer("pointerdown", 35);
    pointer("pointerup", 35, 220);
    selected.isCollapsed = false;
    pointer("pointerdown", 35);
    pointer("pointerup", 35);
    detach();
    expect(toggle).not.toHaveBeenCalled();
    expect(turn).not.toHaveBeenCalled();
  });
});
