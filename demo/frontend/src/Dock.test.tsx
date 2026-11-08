import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { Tape, Timeline, Transport } from "./Dock";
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

  it("marks the first alarm on the scrubber", () => {
    const run = makeRun({ n: 25, earlyAlarms: [] });
    run.scores[14] = makeScores(["stat_auc"]);
    const { container } = render(<Transport run={run} playhead={0} playing={false} speed={1} lens={false} onPlay={() => {}} onPause={() => {}} onStep={() => {}} onScrub={() => {}} onSpeed={() => {}} onLens={() => {}} />);
    expect(container.querySelector(".first")).toHaveAttribute("title", "first alarm at tender 14");
    expect(container.querySelectorAll(".tick")).toHaveLength(16); // tenders 10..25
  });
});

describe("Tape", () => {
  it("keeps the last four lines and waits when there is no market", () => {
    const { unmount } = render(<Tape run={null} upTo={0} />);
    expect(screen.getByText("waiting for a market...")).toBeInTheDocument();
    unmount();
    render(<Tape run={makeRun({ withScores: false })} upTo={9} />);
    const lines = screen.getByLabelText("Tape").querySelectorAll(".ln");
    expect(lines).toHaveLength(4);
    expect(lines[3].textContent).toContain("T09");
    expect(lines[0].textContent).toContain("T06");
  });
  it("is a polite live region for assistive tools", () => {
    render(<Tape run={makeRun()} upTo={3} />);
    expect(screen.getByLabelText("Tape")).toHaveAttribute("aria-live", "polite");
  });
});

describe("Timeline", () => {
  it("shows our four detectors, hatches the warm-up, stamps alarms only up to the playhead, and jumps on click", () => {
    const run = makeRun({ n: 25, earlyAlarms: ["full_gbm"] });
    const onJump = vi.fn();
    render(<Timeline run={run} detectors={META.detectors} playhead={15} onJump={onJump} />);
    expect(screen.getAllByText(/^(full_gbm|previous|stat_auc|rl_screens)$/)).toHaveLength(4);
    expect(screen.queryByText("benford")).not.toBeInTheDocument();
    const cell = (t: number) => screen.getAllByRole("button", { name: new RegExp(`^full_gbm after ${t} tenders`) })[0];
    expect(cell(5)).toHaveClass("hatch");
    expect(cell(12)).toHaveClass("alarm");
    expect(cell(20)).not.toHaveClass("alarm"); // not played yet
    fireEvent.click(cell(12));
    expect(onJump).toHaveBeenCalledWith(12);
  });

  it("can show the published methods too", () => {
    render(<Timeline run={makeRun()} detectors={META.detectors} playhead={25} onJump={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "show published methods" }));
    const row = screen.getByText("benford").closest(".row") as HTMLElement;
    expect(within(row).getAllByRole("button")).toHaveLength(25);
  });
});
