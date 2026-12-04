import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";

/** Server state: health, account, watchlist, portfolio, alerts. Market data uses src/api/coingecko.js. */
export const api = createApi({
  reducerPath: "api",
  baseQuery: fetchBaseQuery({ baseUrl: "/api", credentials: "same-origin" }),
  tagTypes: ["Me", "Watchlist", "Portfolio", "Alerts"],
  endpoints: (b) => ({
    getHealth: b.query({ query: () => "/health" }),
    getMe: b.query({ query: () => "/auth/me", providesTags: ["Me"] }),
    login: b.mutation({ query: (body) => ({ url: "/auth/login", method: "POST", body }), invalidatesTags: ["Me", "Watchlist", "Portfolio", "Alerts"] }),
    register: b.mutation({ query: (body) => ({ url: "/auth/register", method: "POST", body }), invalidatesTags: ["Me", "Watchlist", "Portfolio", "Alerts"] }),
    demo: b.mutation({ query: () => ({ url: "/auth/demo", method: "POST", body: {} }), invalidatesTags: ["Me", "Watchlist", "Portfolio", "Alerts"] }),
    logout: b.mutation({ query: () => ({ url: "/auth/logout", method: "POST", body: {} }), invalidatesTags: ["Me", "Watchlist", "Portfolio", "Alerts"] }),
    sync: b.mutation({ query: (body) => ({ url: "/sync", method: "POST", body }), invalidatesTags: ["Watchlist", "Portfolio"] }),

    getWatchlist: b.query({ query: () => "/watchlist", transformResponse: (r) => r.watchlist, providesTags: ["Watchlist"] }),
    addWatch: b.mutation({ query: (coin) => ({ url: "/watchlist", method: "POST", body: coin }), invalidatesTags: ["Watchlist"] }),
    removeWatch: b.mutation({ query: (id) => ({ url: `/watchlist/${id}`, method: "DELETE" }), invalidatesTags: ["Watchlist"] }),

    getPortfolio: b.query({ query: () => "/portfolio", transformResponse: (r) => r.holdings, providesTags: ["Portfolio"] }),
    setHolding: b.mutation({ query: (body) => ({ url: "/portfolio", method: "POST", body }), invalidatesTags: ["Portfolio"] }),
    removeHolding: b.mutation({ query: (id) => ({ url: `/portfolio/${id}`, method: "DELETE" }), invalidatesTags: ["Portfolio"] }),

    getAlerts: b.query({ query: () => "/alerts", providesTags: ["Alerts"] }),
    addAlert: b.mutation({ query: (body) => ({ url: "/alerts", method: "POST", body }), invalidatesTags: ["Alerts"] }),
    rearmAlert: b.mutation({ query: (id) => ({ url: `/alerts/${id}/rearm`, method: "POST", body: {} }), invalidatesTags: ["Alerts"] }),
    removeAlert: b.mutation({ query: (id) => ({ url: `/alerts/${id}`, method: "DELETE" }), invalidatesTags: ["Alerts"] }),
  }),
});

export const {
  useGetHealthQuery, useGetMeQuery, useLoginMutation, useRegisterMutation, useDemoMutation, useLogoutMutation, useSyncMutation,
  useGetWatchlistQuery, useAddWatchMutation, useRemoveWatchMutation,
  useGetPortfolioQuery, useSetHoldingMutation, useRemoveHoldingMutation,
  useGetAlertsQuery, useAddAlertMutation, useRearmAlertMutation, useRemoveAlertMutation,
} = api;
