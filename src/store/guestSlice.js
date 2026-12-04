import { createSlice } from "@reduxjs/toolkit";

/**
 * Guest mode: with no account, the watchlist and portfolio live in this browser (localStorage).
 * After sign-in they are sent to /api/sync once, merged into the account and cleared here.
 */
export const GUEST_KEY = "cryptochecker:guest";

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(GUEST_KEY) || "{}");
    return { watchlist: Array.isArray(raw.watchlist) ? raw.watchlist : [], portfolio: raw.portfolio && typeof raw.portfolio === "object" ? raw.portfolio : {} };
  } catch {
    return { watchlist: [], portfolio: {} };
  }
}

const coin = (c) => ({ coinId: c.id ?? c.coinId, symbol: c.symbol || "", name: c.name || "", image: c.image || "" });

const guestSlice = createSlice({
  name: "guest",
  initialState: load,
  reducers: {
    toggleWatch(state, { payload }) {
      const c = coin(payload);
      const i = state.watchlist.findIndex((w) => w.coinId === c.coinId);
      if (i >= 0) state.watchlist.splice(i, 1);
      else state.watchlist.push(c);
    },
    clearWatch(state) {
      state.watchlist = [];
    },
    setHolding(state, { payload: { coin: c, amount } }) {
      const ref = coin(c);
      const n = Number(amount);
      if (!(n > 0)) delete state.portfolio[ref.coinId];
      else state.portfolio[ref.coinId] = { ...ref, amount: n };
    },
    removeHolding(state, { payload: id }) {
      delete state.portfolio[id];
    },
    clearPortfolio(state) {
      state.portfolio = {};
    },
    clearGuest() {
      return { watchlist: [], portfolio: {} };
    },
  },
});

export const guestActions = guestSlice.actions;
export const selectGuest = (s) => s.guest;
export default guestSlice.reducer;
