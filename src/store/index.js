import { configureStore } from "@reduxjs/toolkit";
import { api } from "./api.js";
import themeReducer, { selectTheme } from "./themeSlice.js";
import currencyReducer, { selectCurrency } from "./currencySlice.js";
import guestReducer, { GUEST_KEY } from "./guestSlice.js";

/** Mirror theme / currency / guest lists into localStorage and the theme onto <html data-theme>. */
const persistMiddleware = (storeApi) => (next) => (action) => {
  const result = next(action);
  const state = storeApi.getState();
  try {
    if (action.type?.startsWith("theme/")) {
      localStorage.setItem("cryptochecker:theme", selectTheme(state));
      document.documentElement.setAttribute("data-theme", selectTheme(state));
    }
    if (action.type?.startsWith("currency/")) localStorage.setItem("cryptochecker:currency", selectCurrency(state));
    if (action.type?.startsWith("guest/")) localStorage.setItem(GUEST_KEY, JSON.stringify(state.guest));
  } catch {
    /* storage blocked (private mode): the app still works for this visit */
  }
  return result;
};

export const store = configureStore({
  reducer: { theme: themeReducer, currency: currencyReducer, guest: guestReducer, [api.reducerPath]: api.reducer },
  middleware: (getDefault) => getDefault().concat(api.middleware, persistMiddleware),
});

if (typeof document !== "undefined") document.documentElement.setAttribute("data-theme", selectTheme(store.getState()));
