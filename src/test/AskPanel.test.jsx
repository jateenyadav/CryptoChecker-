import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router-dom";
import { configureStore } from "@reduxjs/toolkit";
import { api } from "../store/api.js";
import theme from "../store/themeSlice.js";
import currency from "../store/currencySlice.js";
import guest from "../store/guestSlice.js";
import AskPanel from "../components/AskPanel.jsx";

// RTK Query builds `new Request("/api/...")` before calling fetch. Browsers
// resolve that against the page; Node's Request needs an absolute URL.
const NodeRequest = globalThis.Request;
class PageRequest extends NodeRequest {
  constructor(input, init) {
    super(typeof input === "string" ? new URL(input, window.location.href) : input, init);
  }
}

function renderWithHealth(health) {
  vi.stubGlobal("Request", PageRequest);
  vi.stubGlobal("fetch", vi.fn(async (req) => {
    const url = String(req.url ?? req);
    const body = url.endsWith("/health") ? health : { user: null };
    return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
  }));
  const store = configureStore({ reducer: { theme, currency, guest, [api.reducerPath]: api.reducer }, middleware: (g) => g().concat(api.middleware) });
  return render(<Provider store={store}><MemoryRouter><AskPanel /></MemoryRouter></Provider>);
}

afterEach(() => vi.unstubAllGlobals());

describe("Ask CryptoChecker", () => {
  it("says AI switches on soon when the server has no AI keys", async () => {
    renderWithHealth({ ok: true, db: false, ai: [], push: false });
    expect(await screen.findByTestId("ai-soon")).toHaveTextContent("AI switches on soon");
    expect(screen.queryByRole("button", { name: "Ask" })).toBeNull();
  });

  it("asks a guest to sign in when AI and accounts are on", async () => {
    renderWithHealth({ ok: true, db: true, ai: ["groq"], push: false });
    expect(await screen.findByRole("button", { name: "Sign in or try the demo" })).toBeInTheDocument();
  });

  it("hides sign-in and shows the calm note when there is no database", async () => {
    renderWithHealth({ ok: true, db: false, ai: ["groq"], push: false });
    expect(await screen.findByTestId("accounts-soon")).toHaveTextContent("switch on soon");
  });
});
