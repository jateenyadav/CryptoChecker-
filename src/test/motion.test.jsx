import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import Tick from "../components/motion/Tick.jsx";
import CharReveal from "../components/motion/CharReveal.jsx";
import RollingNumber from "../components/motion/RollingNumber.jsx";
import CountUp from "../components/motion/CountUp.jsx";

const tickEl = (c) => c.querySelector(".tick");

describe("motion layer", () => {
  it("flashes up on a higher price and down on a lower one", () => {
    const { container, rerender } = render(<Tick value={10} resetKey="usd">10</Tick>);
    expect(tickEl(container).className).toBe("tick");
    rerender(<Tick value={11} resetKey="usd">11</Tick>);
    expect(tickEl(container)).toHaveClass("tick--up");
    rerender(<Tick value={9} resetKey="usd">9</Tick>);
    expect(tickEl(container)).toHaveClass("tick--down");
    expect(tickEl(container)).not.toHaveClass("tick--up");
  });

  it("does not flash when only the currency changed", () => {
    const { container, rerender } = render(<Tick value={10} resetKey="usd">10</Tick>);
    rerender(<Tick value={900} resetKey="inr">900</Tick>);
    expect(tickEl(container).className).toBe("tick");
  });

  it("keeps the split headline readable as one name", () => {
    const { getByRole } = render(<CharReveal lines={["See the whole", "crypto market move."]} />);
    expect(getByRole("heading", { name: "See the whole crypto market move." })).toBeInTheDocument();
  });

  it("gives the odometer plain text and marks a rise with an arrow, not colour alone", () => {
    const { container, rerender } = render(<RollingNumber value={100} showArrow resetKey="usd" />);
    expect(container.querySelector(".sr-only")).toHaveTextContent("100");
    rerender(<RollingNumber value={120} showArrow resetKey="usd" />);
    expect(container.querySelector(".rn")).toHaveClass("rn--up");
    expect(container.querySelector(".rn__arrow")).toHaveTextContent("▲");
  });

  it("shows the final number when it cannot animate (no IntersectionObserver in jsdom)", () => {
    const { container } = render(<CountUp value={1234} format={(n) => Math.round(n).toLocaleString("en-US")} />);
    expect(container.textContent).toBe("1,234");
  });
});
