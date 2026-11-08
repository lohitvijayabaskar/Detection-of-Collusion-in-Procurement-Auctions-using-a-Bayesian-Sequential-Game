import { useState } from "react";

import { firstAlarm, tapeLines } from "./logic";
import { MIN_SCORED_TENDERS } from "./choreography";
import { SPEEDS } from "./store";
import type { DetectorInfo, Run } from "./types";

const icon = {
  play: <path d="M3 2 L13 8 L3 14 Z" />,
  pause: <path d="M3 2 H6 V14 H3 Z M10 2 H13 V14 H10 Z" />,
  back: <path d="M12 2 V14 L4 8 Z M3 2 H5 V14 H3 Z" />,
  fwd: <path d="M4 2 V14 L12 8 Z M11 2 H13 V14 H11 Z" />,
  start: <path d="M3 2 H5 V14 H3 Z M13 2 V14 L6 8 Z" />,
};
const Icon = ({ d }: { d: keyof typeof icon }) => (
  <svg viewBox="0 0 16 16" aria-hidden="true">
    {icon[d]}
  </svg>
);

interface TransportProps {
  run: Run | null;
  playhead: number;
  playing: boolean;
  speed: number;
  lens: boolean;
  onPlay: () => void;
  onPause: () => void;
  onStep: (delta: number) => void;
  onScrub: (n: number) => void;
  onSpeed: (s: number) => void;
  onLens: () => void;
}

export function Transport({ run, playhead, playing, speed, lens, onPlay, onPause, onStep, onScrub, onSpeed, onLens }: TransportProps) {
  const n = run?.market.n_tenders ?? 0;
  const fa = run ? firstAlarm(run) : null;
  const pos = (t: number) => `${(t / Math.max(n, 1)) * 100}%`;
  return (
    <div className="transport" role="group" aria-label="Playback">
      <button type="button" onClick={() => onScrub(0)} disabled={!run} aria-label="Back to the start">
        <Icon d="start" />
      </button>
      <button type="button" onClick={() => onStep(-1)} disabled={!run || playhead === 0} aria-label="Step back one tender">
        <Icon d="back" />
      </button>
      {playing ? (
        <button type="button" onClick={onPause} aria-label="Pause">
          <Icon d="pause" /> Pause
        </button>
      ) : (
        <button type="button" onClick={onPlay} disabled={!run} aria-label="Play">
          <Icon d="play" /> Play
        </button>
      )}
      <button type="button" onClick={() => onStep(1)} disabled={!run || playhead >= n} aria-label="Step forward one tender">
        <Icon d="fwd" />
      </button>
      <span className="speed" role="group" aria-label="Speed">
        {SPEEDS.map((s) => (
          <button type="button" key={s} aria-pressed={speed === s} onClick={() => onSpeed(s)}>{`${s}x`}</button>
        ))}
      </span>
      <div className="scrub">
        <input type="range" min={0} max={Math.max(n, 1)} value={playhead} disabled={!run} aria-label="Tenders played" onChange={(e) => onScrub(Number(e.target.value))} />
        {run && (
          <div className="ticks" aria-hidden="true">
            {Array.from({ length: Math.max(n - MIN_SCORED_TENDERS + 1, 0) }, (_, k) => (
              <i key={k} className="tick" style={{ left: pos(MIN_SCORED_TENDERS + k) }} />
            ))}
            {fa !== null && <i className="first" style={{ left: pos(fa) }} title={`first alarm at tender ${fa}`} />}
          </div>
        )}
      </div>
      <span className="clock" aria-live="off">{run ? `tender ${playhead} / ${n}` : "no market yet"}</span>
      <button type="button" aria-pressed={lens} onClick={onLens} disabled={!run} title="Reveal who is in the cartel (R)">
        Regulator&apos;s lens
      </button>
    </div>
  );
}

interface TapeProps {
  run: Run | null;
  upTo: number;
}

export function Tape({ run, upTo }: TapeProps) {
  const lines = run ? tapeLines(run, upTo).slice(-4) : [];
  return (
    <div className="tape" aria-live="polite" aria-label="Tape">
      {!run && <div className="ln">waiting for a market...</div>}
      {lines.map((l) => (
        <div key={`${l.tender}-${l.text}`} className={`ln ${l.kind}`}>
          {l.text}
        </div>
      ))}
    </div>
  );
}

interface TimelineProps {
  run: Run;
  detectors: DetectorInfo[];
  playhead: number;
  onJump: (t: number) => void;
}

export function Timeline({ run, detectors, playhead, onJump }: TimelineProps) {
  const [all, setAll] = useState(false);
  const n = run.market.n_tenders;
  const rows = detectors.filter((d) => d.ours || all);
  return (
    <div className="timeline" aria-label="Alarm timeline">
      {rows.map((d) => (
        <div key={d.name} className="row" style={{ gridTemplateColumns: `92px repeat(${n}, 1fr)` }}>
          <span className="tn" title={d.name}>{d.credited ? d.name.replace("pub:", "") : d.name}</span>
          {Array.from({ length: n }, (_, i) => {
            const t = i + 1;
            const sc = run.scores[t]?.[d.name];
            const shown = t <= playhead;
            const cls = t < MIN_SCORED_TENDERS ? "hatch" : !shown || !sc ? "" : sc.alarm ? "alarm" : "quiet";
            return (
              <button
                type="button"
                key={t}
                className={`c ${cls} ${t === playhead ? "now" : ""}`}
                aria-label={`${d.name} after ${t} tenders: ${cls === "alarm" ? "alarm" : cls === "quiet" ? "quiet" : "not shown yet"}`}
                onClick={() => onJump(t)}
              />
            );
          })}
        </div>
      ))}
      <button type="button" className="more" onClick={() => setAll(!all)}>
        {all ? "hide published methods" : "show published methods"}
      </button>
    </div>
  );
}
