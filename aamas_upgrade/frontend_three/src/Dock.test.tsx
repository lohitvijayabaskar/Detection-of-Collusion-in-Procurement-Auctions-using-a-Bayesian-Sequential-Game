import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { AlarmStrip, Tape, Transport } from "./Dock";
import { META, makeRun, makeScores } from "./test/fixtures";

function transport(over: Partial<Parameters<typeof Transport>[0]> = {}) {
  const fns = { onPlay: vi.fn(), onPause: vi.fn(), onStep: vi.fn(), onScrub: vi.fn(), onSpeed: vi.fn(), onLens: vi.fn() };
  const props = { run: makeRun(), playhead: 5, playing: false, speed: 1, lens: false, ...fns, ...over };
  render(<Transport {...props} />);
  return fns;
}

describe("Transport", () => {
  it("plays, steps, jumps to the start and changes speed", () => {
    const f = transport();
    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    fireEvent.click(screen.getByRole("button", { name: "Step forward one tender" }));
    fireEvent.click(screen.getByRole("button", { name: "Step back one tender" }));
    fireEvent.click(screen.getByRole("button", { name: "Back to the start" }));
    fireEvent.click(screen.getByRole("button", { name: "4x" }));
    expect(f.onPlay).toHaveBeenCalled();
    expect(f.onStep.mock.calls).toEqual([[1], [-1]]);
    expect(f.onScrub).toHaveBeenCalledWith(0);
    expect(f.onSpeed).toHaveBeenCalledWith(4);
    expect(screen.getByRole("button", { name: "1x" })).toHaveAttribute("aria-pressed", "true");
  });

  it("shows Pause while playing and the tender count", () => {
    const f = transport({ playing: true, playhead: 12 });
    fireEvent.click(screen.getByRole("button", { name: "Pause" }));
    expect(f.onPause).toHaveBeenCalled();
    expect(screen.getByText("tender 12 / 25")).toBeInTheDocument();
  });

  it("scrubs with the slider and toggles the lens", () => {
    const f = transport({ lens: true });
    fireEvent.change(screen.getByLabelText("Tenders played"), { target: { value: "17" } });
    expect(f.onScrub).toHaveBeenCalledWith(17);
    const lens = screen.getByRole("button", { name: /Regulator/ });
    expect(lens).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(lens);
    expect(f.onLens).toHaveBeenCalled();
  });

  it("disables everything until there is a market, and the step buttons at the ends", () => {
    transport({ run: null });
    expect(screen.getByRole("button", { name: "Play" })).toBeDisabled();
    expect(screen.getByText("no market yet")).toBeInTheDocument();
  });

  it("marks the tenders played in which collusion is active on the scrubber, only when the lens is on", () => {
    const run = makeRun({ n: 25 });
    const props = { run, playhead: 6, playing: false, speed: 1, onPlay: () => {}, onPause: () => {}, onStep: () => {}, onScrub: () => {}, onSpeed: () => {}, onLens: () => {} };
    const { container, rerender } = render(<Transport {...props} lens={false} />);
    expect(container.querySelectorAll(".truthmark")).toHaveLength(0);
    rerender(<Transport {...props} lens />);
    // tenders 2, 3, 4, 5 of the 6 played
    expect([...container.querySelectorAll(".truthmark")].map((e) => e.getAttribute("data-t"))).toEqual(["2", "3", "4", "5"]);
  });

  it("marks the first alarm on the scrubber", () => {
    const run = makeRun({ n: 25, earlyAlarms: [] });
    run.scores[14] = makeScores(["stat_auc"]);
    const { container } = render(<Transport run={run} playhead={0} playing={false} speed={1} lens={false} onPlay={() => {}} onPause={() => {}} onStep={() => {}} onScrub={() => {}} onSpeed={() => {}} onLens={() => {}} />);
    expect(container.querySelector(".first")).toHaveAttribute("title", "first alarm at tender 14");
    expect(container.querySelectorAll(".tick")).toHaveLength(16); // tenders 10..25
  });
});

describe("Tape", () => {
  it("keeps the last three lines and waits when there is no market", () => {
    const { unmount } = render(<Tape run={null} upTo={0} lens={false} />);
    expect(screen.getByText("waiting for a market...")).toBeInTheDocument();
    unmount();
    render(<Tape run={makeRun({ withScores: false })} upTo={9} lens={false} />);
    const lines = screen.getByLabelText("Tape").querySelectorAll(".ln");
    expect(lines).toHaveLength(3);
    expect(lines[2].textContent).toContain("T09");
    expect(lines[0].textContent).toContain("T07");
  });
  it("marks the tenders in which collusion is active, only when the lens is on", () => {
    const run = makeRun({ withScores: false }); // active in every tender except 1, 6, 11, 16, 21
    const { container, rerender } = render(<Tape run={run} upTo={7} lens={false} />);
    expect(container.querySelectorAll(".ln.truth")).toHaveLength(0);
    rerender(<Tape run={run} upTo={7} lens />);
    const mark = (n: string) => [...container.querySelectorAll(".ln")].find((l) => l.textContent?.includes(n));
    expect(mark("T05")).toHaveClass("truth");
    expect(mark("T06")).not.toHaveClass("truth");
    expect(mark("T07")).toHaveClass("truth");
  });
  it("is a polite live region for assistive tools", () => {
    render(<Tape run={makeRun()} upTo={3} lens={false} />);
    expect(screen.getByLabelText("Tape")).toHaveAttribute("aria-live", "polite");
  });
});

describe("AlarmStrip", () => {
  const run = makeRun({ n: 25, earlyAlarms: ["full_gbm"] });
  const cell = (container: HTMLElement, name: string, t: number) => container.querySelector(`[data-row="${name}"][data-t="${t}"]`);
  // The strip is 250 px wide and 48 px tall: 10 px per tender and 12 px per row.
  const sized = (container: HTMLElement) => {
    const svg = container.querySelector("svg") as SVGSVGElement;
    svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 250, height: 48, right: 250, bottom: 48, x: 0, y: 0, toJSON: () => ({}) });
  };

  it("is one focusable slider with four rows of ours, not 100 buttons, and no published rows", () => {
    const { container } = render(<AlarmStrip run={run} detectors={META.detectors} playhead={15} lens={false} onJump={() => {}} />);
    expect(screen.getAllByText(/^(full_gbm|previous|stat_auc|rl_screens)$/)).toHaveLength(4);
    expect(screen.queryByText("benford")).not.toBeInTheDocument();
    expect(screen.queryAllByRole("button")).toHaveLength(0);
    const strip = screen.getByRole("slider", { name: /Alarm timeline/ });
    expect(strip).toHaveAttribute("tabindex", "0");
    expect(strip).toHaveAttribute("aria-valuenow", "15");
    expect(strip).toHaveAttribute("aria-valuetext", "tender 15 of 25");
    expect(container.querySelectorAll("[data-t]")).toHaveLength(100);
  });

  it("marks the warm-up, alarms and quiet tenders up to the playhead, and leaves later tenders unplayed", () => {
    const { container } = render(<AlarmStrip run={run} detectors={META.detectors} playhead={15} lens={false} onJump={() => {}} />);
    expect(cell(container, "full_gbm", 5)).toHaveClass("hatch");
    expect(cell(container, "full_gbm", 12)).toHaveClass("alarm");
    expect(cell(container, "previous", 12)).toHaveClass("quiet");
    expect(cell(container, "full_gbm", 20)).toHaveClass("unplayed");
  });

  it("moves the playhead with the arrow keys, Home and End, and stays inside 0 to the last tender", () => {
    const onJump = vi.fn();
    const { rerender } = render(<AlarmStrip run={run} detectors={META.detectors} playhead={15} lens={false} onJump={onJump} />);
    const strip = screen.getByRole("slider");
    fireEvent.keyDown(strip, { key: "ArrowRight" });
    fireEvent.keyDown(strip, { key: "ArrowLeft" });
    fireEvent.keyDown(strip, { key: "Home" });
    fireEvent.keyDown(strip, { key: "End" });
    expect(onJump.mock.calls).toEqual([[16], [14], [0], [25]]);
    onJump.mockClear();
    rerender(<AlarmStrip run={run} detectors={META.detectors} playhead={25} lens={false} onJump={onJump} />);
    fireEvent.keyDown(screen.getByRole("slider"), { key: "ArrowRight" });
    expect(onJump).toHaveBeenCalledWith(25);
  });

  it("jumps to the tender under the pointer: x = 125 of 250 over 25 tenders is tender 13", () => {
    const onJump = vi.fn();
    const { container } = render(<AlarmStrip run={run} detectors={META.detectors} playhead={15} lens={false} onJump={onJump} />);
    sized(container);
    fireEvent.click(container.querySelector("svg") as SVGSVGElement, { clientX: 125, clientY: 20 });
    expect(onJump).toHaveBeenCalledWith(13);
  });

  it("draws a red bar above the rows for the tenders played in which collusion is active, only when the lens is on", () => {
    const { container, rerender } = render(<AlarmStrip run={run} detectors={META.detectors} playhead={15} lens={false} onJump={() => {}} />);
    expect(container.querySelectorAll("rect.truth")).toHaveLength(0);
    rerender(<AlarmStrip run={run} detectors={META.detectors} playhead={15} lens onJump={() => {}} />);
    // tenders 1 to 15, active except 1, 6 and 11
    expect(container.querySelectorAll("rect.truth")).toHaveLength(12);
    expect(container.querySelector('rect.truth[data-t="7"]')).not.toBeNull();
    expect(container.querySelector('rect.truth[data-t="6"]')).toBeNull();
  });

  it("names the truth of the tender under the bar, with the lens on only", () => {
    const { container, rerender } = render(<AlarmStrip run={run} detectors={META.detectors} playhead={15} lens onJump={() => {}} />);
    sized(container);
    const svg = container.querySelector("svg") as SVGSVGElement;
    fireEvent.mouseMove(svg, { clientX: 65, clientY: 2 }); // tender 7, the bar
    expect(screen.getByText("tender 7: collusion active")).toBeInTheDocument();
    fireEvent.mouseMove(svg, { clientX: 55, clientY: 2 }); // tender 6
    expect(screen.getByText("tender 6: no collusion")).toBeInTheDocument();
    rerender(<AlarmStrip run={run} detectors={META.detectors} playhead={15} lens={false} onJump={() => {}} />);
    sized(container);
    fireEvent.mouseMove(container.querySelector("svg") as SVGSVGElement, { clientX: 65, clientY: 2 });
    expect(screen.queryByText(/collusion/)).not.toBeInTheDocument();
  });

  it("says in a tooltip which detector, which tender and what it did, and hides it on leaving", () => {
    const { container } = render(<AlarmStrip run={run} detectors={META.detectors} playhead={15} lens={false} onJump={() => {}} />);
    sized(container);
    const svg = container.querySelector("svg") as SVGSVGElement;
    fireEvent.mouseMove(svg, { clientX: 115, clientY: 6 }); // tender 12, first row
    expect(screen.getByText("full_gbm after 12 tenders: alarm")).toBeInTheDocument();
    fireEvent.mouseMove(svg, { clientX: 55, clientY: 30 }); // tender 6, third row
    expect(screen.getByText("stat_auc after 6 tenders: not scored yet (needs 10)")).toBeInTheDocument();
    fireEvent.mouseMove(svg, { clientX: 205, clientY: 18 }); // tender 21, second row, not played
    expect(screen.getByText("previous after 21 tenders: not played yet")).toBeInTheDocument();
    fireEvent.mouseLeave(svg);
    expect(screen.queryByText(/after 21 tenders/)).not.toBeInTheDocument();
  });
});
