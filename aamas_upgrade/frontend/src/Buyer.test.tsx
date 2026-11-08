import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./api");

import * as api from "./api";
import Buyer, { honestPriceReading } from "./Buyer";
import { makeBuyer } from "./test/fixtures";

const mocked = vi.mocked(api);
afterEach(() => vi.clearAllMocks());
const run = () => fireEvent.click(screen.getByRole("button", { name: "Run this rule" }));

describe("Buyer", () => {
  it("explains the buyer's problem and offers the three rules", () => {
    render(<Buyer />);
    expect(screen.getByText(/You are the buyer/)).toBeInTheDocument();
    expect(screen.getAllByRole("radio")).toHaveLength(3);
    expect(screen.getByLabelText("First price")).toBeChecked();
  });

  it("plays the chosen rule", async () => {
    mocked.postBuyer.mockResolvedValue(makeBuyer("average_bid"));
    render(<Buyer />);
    fireEvent.click(screen.getByLabelText("Average bid (Italian-style)"));
    run();
    await screen.findByText("What each rule cost you");
    expect(mocked.postBuyer).toHaveBeenCalledWith("average_bid");
  });

  it("shows prices as a share of the estimate, the extra paid with its interval and the alarm rates", async () => {
    mocked.postBuyer.mockResolvedValue(makeBuyer("first_price"));
    render(<Buyer />);
    run();
    await screen.findByText("What each rule cost you");
    const cells = within(screen.getAllByRole("row")[1]).getAllByRole("cell").map((c) => c.textContent);
    expect(cells).toEqual(["First price", "98.6%", "103.8%", "+5.3% (-0.4% to +11.7%)", "10%", "50%"]);
  });

  it("keeps each rule tried, replaces a rule run twice, and compares what honest markets cost", async () => {
    mocked.postBuyer.mockResolvedValueOnce(makeBuyer("first_price")).mockResolvedValueOnce(makeBuyer("average_bid", 1.154)).mockResolvedValueOnce(makeBuyer("first_price"));
    render(<Buyer />);
    run();
    await screen.findByText("What each rule cost you");
    expect(screen.queryByText(/just from the rule/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByLabelText("Average bid (Italian-style)"));
    run();
    await screen.findByText(/just from the rule/);
    expect(screen.getAllByRole("row")).toHaveLength(3);
    fireEvent.click(screen.getByLabelText("First price"));
    run();
    await waitFor(() => expect(mocked.postBuyer).toHaveBeenCalledTimes(3));
    expect(screen.getAllByRole("row")).toHaveLength(3);
  });

  it("states that an interval including zero cannot be told from noise, and the detector caveat", async () => {
    mocked.postBuyer.mockResolvedValue(makeBuyer("first_price"));
    render(<Buyer />);
    run();
    await screen.findByText(/includes 0% means this sample cannot tell/);
    expect(screen.getByText(/trained on first-price markets/)).toBeInTheDocument();
  });

  it("disables the button while it works and shows a server error without breaking", async () => {
    let reject: (e: Error) => void = () => {};
    mocked.postBuyer.mockReturnValue(new Promise((_, rej) => { reject = rej; }));
    render(<Buyer />);
    run();
    expect(screen.getByRole("button", { name: /Playing 60 markets/ })).toBeDisabled();
    reject(new Error("model not ready"));
    await waitFor(() => expect(screen.getByText("model not ready")).toBeInTheDocument());
    expect(screen.getByRole("button", { name: "Run this rule" })).toBeEnabled();
  });
});

describe("honestPriceReading", () => {
  it("is empty for fewer than two rules", () => {
    expect(honestPriceReading([makeBuyer("first_price")])).toBe("");
  });
  it("names the cheapest and dearest rule and the gap", () => {
    const s = honestPriceReading([makeBuyer("average_bid", 1.2), makeBuyer("first_price", 1.0)]);
    expect(s).toContain("120.0% of the estimate under Average bid (Italian-style)");
    expect(s).toContain("100.0% under First price");
    expect(s).toContain("20.0% more");
  });
});
