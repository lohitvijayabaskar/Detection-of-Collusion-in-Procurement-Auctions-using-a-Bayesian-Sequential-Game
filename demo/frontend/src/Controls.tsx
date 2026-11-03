import type { Meta, SimParams } from "./types";

const COVER_MECHANISMS = new Set([
  "cover_bidding",
  "rotation",
  "complementary",
  "partial_fringe",
  "intermittent",
]);

interface Props {
  meta: Meta;
  params: SimParams;
  busy: boolean;
  onChange: (p: SimParams) => void;
  onRun: () => void;
}

const NICE: Record<string, string> = {
  honest: "honest (no cartel)",
  rotation: "rotation",
  cover_bidding: "cover bidding",
  complementary: "complementary bidding",
  price_fixing: "price fixing",
  partial_fringe: "partial cartel with a fringe",
  noisy_defecting: "noisy / defecting cartel",
  intermittent: "intermittent cartel",
  bid_suppression: "bid suppression",
  uniform_markup: "uniform markup (not identifiable)",
};

export default function Controls({ meta, params, busy, onChange, onRun }: Props) {
  const set = (patch: Partial<SimParams>) => onChange({ ...params, ...patch });
  const mech = meta.mechanisms.find((m) => m.name === params.mechanism);
  const [fMin, fMax] = meta.limits.n_firms;
  const [tMin, tMax] = meta.limits.n_tenders;
  const [sMin, sMax] = meta.limits.cost_spread;
  const cover = params.cover ?? {};
  const showCover = COVER_MECHANISMS.has(params.mechanism);
  const setCover = (key: string, v: number) => {
    const next = { ...cover, [key]: v };
    if (key === "infl_lo" && next.infl_hi !== undefined && next.infl_hi < v) next.infl_hi = v;
    if (key === "gap_lo" && next.gap_hi !== undefined && next.gap_hi < v) next.gap_hi = v;
    set({ cover: next });
  };
  const slider = (key: string, label: string, def: number, max: number) => (
    <div key={key}>
      <label htmlFor={`c-${key}`}>
        {label}: {(cover[key] ?? def).toFixed(2)}
      </label>
      <input
        id={`c-${key}`}
        type="range"
        min={0}
        max={max}
        step={0.01}
        value={cover[key] ?? def}
        onChange={(e) => setCover(key, Number(e.target.value))}
      />
    </div>
  );

  return (
    <section className="card" aria-label="Market controls">
      <h2>Set up a market</h2>
      <label htmlFor="mech">Cartel scheme</label>
      <select id="mech" value={params.mechanism} onChange={(e) => set({ mechanism: e.target.value, cover: null, cartel_size: null })}>
        {meta.mechanisms.map((m) => (
          <option key={m.name} value={m.name}>
            {NICE[m.name] ?? m.name}
          </option>
        ))}
      </select>
      {mech && !mech.in_scope && (
        <p className="muted">Out of scope by design: a common markup looks like higher costs, so no detector can tell.</p>
      )}

      <label htmlFor="firms">
        Firms: {params.n_firms}
      </label>
      <input id="firms" type="range" min={fMin} max={fMax} value={params.n_firms} onChange={(e) => {
        const n = Number(e.target.value);
        set({ n_firms: n, cartel_size: params.cartel_size ? Math.min(params.cartel_size, n) : null });
      }} />

      <label htmlFor="tenders">
        Tenders: {params.n_tenders}
      </label>
      <input id="tenders" type="range" min={tMin} max={tMax} value={params.n_tenders} onChange={(e) => set({ n_tenders: Number(e.target.value) })} />

      <label htmlFor="spread">
        Cost spread: {params.cost_spread === null ? "random" : params.cost_spread.toFixed(2)}
      </label>
      <div className="row">
        <input
          id="spread"
          type="range"
          min={sMin}
          max={sMax}
          step={0.01}
          disabled={params.cost_spread === null}
          value={params.cost_spread ?? 0.12}
          onChange={(e) => set({ cost_spread: Number(e.target.value) })}
        />
        <button type="button" style={{ flex: "0 0 auto" }} onClick={() => set({ cost_spread: params.cost_spread === null ? 0.12 : null })}>
          {params.cost_spread === null ? "set" : "random"}
        </button>
      </div>

      {mech?.collusive && (
        <>
          <h3>Play the cartel</h3>
          <label htmlFor="size">
            Cartel size: {params.cartel_size ?? "random"}
          </label>
          <div className="row">
            <input
              id="size"
              type="range"
              min={2}
              max={params.n_firms}
              disabled={params.cartel_size === null}
              value={params.cartel_size ?? 3}
              onChange={(e) => set({ cartel_size: Number(e.target.value) })}
            />
            <button type="button" style={{ flex: "0 0 auto" }} onClick={() => set({ cartel_size: params.cartel_size === null ? 3 : null })}>
              {params.cartel_size === null ? "set" : "random"}
            </button>
          </div>
          {showCover && (
            <>
              {slider("infl_lo", "Winner inflation, low", 0.05, 0.5)}
              {slider("infl_hi", "Winner inflation, high", 0.15, 0.5)}
              {slider("gap_lo", "Cover gap, low", 0.02, 0.4)}
              {slider("gap_hi", "Cover gap, high", 0.08, 0.4)}
              <button type="button" onClick={() => set({ cover: null })} style={{ marginTop: 6 }}>
                random cartel parameters
              </button>
            </>
          )}
        </>
      )}

      <label htmlFor="seed">Seed</label>
      <div className="row">
        <input id="seed" type="number" min={0} value={params.seed} onChange={(e) => set({ seed: Math.max(0, Math.floor(Number(e.target.value) || 0)) })} />
        <button type="button" style={{ flex: "0 0 auto" }} onClick={() => set({ seed: Math.floor(Math.random() * 100000) })}>
          new
        </button>
      </div>

      <button type="button" className="primary" style={{ width: "100%", marginTop: 14 }} disabled={busy} onClick={onRun}>
        {busy ? "Running..." : "Run market and score"}
      </button>
      <p className="muted">Scoring takes about 1 to 2 seconds. The same seed always gives the same market.</p>
    </section>
  );
}
