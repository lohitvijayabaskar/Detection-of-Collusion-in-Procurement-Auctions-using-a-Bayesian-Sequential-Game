import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import Controls from "./Controls";
import { META } from "./test/fixtures";
import type { SimParams } from "./types";

const BASE: SimParams = { mechanism: "cover_bidding", n_firms: 12, n_tenders: 30, cost_spread: null, seed: 7, cartel_size: null, cover: null };

function Harness({ initial = BASE, onRun = () => {}, busy = false, onParams = (_p: SimParams) => {} }: { initial?: SimParams; onRun?: () => void; busy?: boolean; onParams?: (p: SimParams) => void }) {
  const [p, setP] = useState(initial);
  return <Controls meta={META} params={p} busy={busy} onChange={(x) => { setP(x); onParams(x); }} onRun={onRun} />;
}

const change = (el: HTMLElement, value: string | number) => fireEvent.change(el, { target: { value: String(value) } });

describe("Controls", () => {
  it("offers every mechanism with readable names", () => {
    render(<Harness />);
    const options = screen.getAllByRole("option").map((o) => o.textContent);
    expect(options).toContain("honest (no cartel)");
    expect(options).toContain("cover bidding");
    expect(options).toContain("uniform markup (not identifiable)");
  });

  it("shows the cartel section only for collusive schemes", () => {
    const { unmount } = render(<Harness />);
    expect(screen.getByText("Play the cartel")).toBeInTheDocument();
    unmount();
    render(<Harness initial={{ ...BASE, mechanism: "honest" }} />);
    expect(screen.queryByText("Play the cartel")).not.toBeInTheDocument();
  });

  it("shows cover-bid sliders only for schemes that use them", () => {
    const { unmount } = render(<Harness />);
    expect(screen.getByLabelText(/Winner inflation, low/)).toBeInTheDocument();
    unmount();
    render(<Harness initial={{ ...BASE, mechanism: "price_fixing" }} />);
    expect(screen.queryByLabelText(/Winner inflation, low/)).not.toBeInTheDocument();
    expect(screen.getByLabelText(/Cartel size/)).toBeInTheDocument();
  });

  it("warns that the uniform-markup control is not identifiable", () => {
    render(<Harness initial={{ ...BASE, mechanism: "uniform_markup" }} />);
    expect(screen.getByText(/Out of scope by design/)).toBeInTheDocument();
  });

  it("changing the scheme clears the cartel size and cover parameters", () => {
    const seen: SimParams[] = [];
    render(<Harness initial={{ ...BASE, cartel_size: 5, cover: { infl_lo: 0.2 } }} onParams={(p) => seen.push(p)} />);
    change(screen.getByLabelText("Cartel scheme"), "price_fixing");
    expect(seen.at(-1)).toMatchObject({ mechanism: "price_fixing", cartel_size: null, cover: null });
  });

  it("caps the cartel size when the number of firms shrinks", () => {
    const seen: SimParams[] = [];
    render(<Harness initial={{ ...BASE, n_firms: 20, cartel_size: 15 }} onParams={(p) => seen.push(p)} />);
    change(screen.getByLabelText(/Firms:/), 8);
    expect(seen.at(-1)).toMatchObject({ n_firms: 8, cartel_size: 8 });
  });

  it("keeps the high cover value at or above the low one", () => {
    const seen: SimParams[] = [];
    render(<Harness initial={{ ...BASE, cover: { infl_lo: 0.05, infl_hi: 0.1 } }} onParams={(p) => seen.push(p)} />);
    change(screen.getByLabelText(/Winner inflation, low/), 0.3);
    expect(seen.at(-1)?.cover).toMatchObject({ infl_lo: 0.3, infl_hi: 0.3 });
  });

  it("toggles cost spread and cartel size between random and set", () => {
    const seen: SimParams[] = [];
    render(<Harness onParams={(p) => seen.push(p)} />);
    expect(screen.getByLabelText(/Cost spread/)).toBeDisabled();
    fireEvent.click(screen.getAllByRole("button", { name: "set" })[0]);
    expect(seen.at(-1)?.cost_spread).toBe(0.12);
    expect(screen.getByLabelText(/Cost spread/)).toBeEnabled();
    fireEvent.click(screen.getAllByRole("button", { name: "set" })[0]);
    expect(seen.at(-1)?.cartel_size).toBe(3);
  });

  it("clamps the seed to a non-negative integer and makes a new one on request", () => {
    const seen: SimParams[] = [];
    render(<Harness onParams={(p) => seen.push(p)} />);
    change(screen.getByLabelText("Seed"), -5);
    expect(seen.at(-1)?.seed).toBe(0);
    change(screen.getByLabelText("Seed"), 12.7);
    expect(seen.at(-1)?.seed).toBe(12);
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    fireEvent.click(screen.getByRole("button", { name: "new" }));
    expect(seen.at(-1)?.seed).toBe(50000);
    vi.restoreAllMocks();
  });

  it("runs on click and disables the button while busy", () => {
    const onRun = vi.fn();
    const { unmount } = render(<Harness onRun={onRun} />);
    fireEvent.click(screen.getByRole("button", { name: "Run market and score" }));
    expect(onRun).toHaveBeenCalledTimes(1);
    unmount();
    render(<Harness busy />);
    expect(screen.getByRole("button", { name: "Running..." })).toBeDisabled();
  });
});
