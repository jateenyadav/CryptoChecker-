import { describe, it, expect } from "vitest";
import reducer, { guestActions } from "../store/guestSlice.js";

const empty = { watchlist: [], portfolio: {} };
const btc = { id: "bitcoin", symbol: "btc", name: "Bitcoin", image: "" };

describe("guest lists (no account)", () => {
  it("toggles a coin on and off the watchlist", () => {
    let s = reducer(empty, guestActions.toggleWatch(btc));
    expect(s.watchlist).toEqual([{ coinId: "bitcoin", symbol: "btc", name: "Bitcoin", image: "" }]);
    s = reducer(s, guestActions.toggleWatch(btc));
    expect(s.watchlist).toEqual([]);
  });

  it("sets, updates and removes a holding; zero removes it", () => {
    let s = reducer(empty, guestActions.setHolding({ coin: btc, amount: "0.5" }));
    expect(s.portfolio.bitcoin.amount).toBe(0.5);
    s = reducer(s, guestActions.setHolding({ coin: btc, amount: 2 }));
    expect(s.portfolio.bitcoin.amount).toBe(2);
    s = reducer(s, guestActions.setHolding({ coin: btc, amount: 0 }));
    expect(s.portfolio).toEqual({});
  });

  it("clears everything after the sync to an account", () => {
    const s = reducer({ watchlist: [{ coinId: "x" }], portfolio: { x: { amount: 1 } } }, guestActions.clearGuest());
    expect(s).toEqual(empty);
  });
});
