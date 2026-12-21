import { useState } from "react";
import { ReaderIcon } from "./ReaderIcon";

type Props = {
  chapter: string;
  progress: number;
  disabled?: boolean;
  unit: "章" | "页";
  previous: () => void;
  next: () => void;
  seek: (fraction: number) => void;
};

export default function ReaderNavigation({ chapter, progress, disabled, unit, previous, next, seek }: Props) {
  const [preview, setPreview] = useState<number | null>(null);
  const value = preview ?? progress;
  return <footer className="reader-navigation">
    <small>{chapter}</small>
    <button aria-label={`上一${unit}`} disabled={disabled} onClick={previous}><ReaderIcon name="back" /></button>
    <input type="range" aria-label="全书进度" min="0" max="100" value={value} disabled={disabled}
      onPointerDown={event => {
        event.currentTarget.setPointerCapture(event.pointerId);
        setPreview(progress);
      }}
      onChange={event => {
        const percent = event.target.valueAsNumber;
        if (preview === null) seek(percent / 100);
        else setPreview(percent);
      }}
      onPointerUp={event => {
        seek(event.currentTarget.valueAsNumber / 100);
        setPreview(null);
      }}
      onPointerCancel={() => setPreview(null)}
    />
    <output>{value}%</output>
    <button aria-label={`下一${unit}`} disabled={disabled} onClick={next}><ReaderIcon name="back" /></button>
  </footer>;
}
