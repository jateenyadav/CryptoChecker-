import CoinTable from "../CoinTable.jsx";
import { Spinner, ErrorMessage, EmptyState } from "../Status.jsx";
import { SearchIcon } from "../Icons.jsx";
import { downloadCoinsCsv } from "../../utils/csv.js";

/** Every coin: search, export, paging, the refresh line and the table. State lives in Home. */
export default function MarketsSection({
  coins,
  rawCount,
  perPage,
  loading,
  error,
  query,
  onQuery,
  sort,
  onSort,
  page,
  onPage,
  updatedAt,
  onRefresh,
  onRetry,
  currency,
}) {
  return (
    <section className="mkts" id="markets" aria-labelledby="mkts-title">
      <div className="wrap">
        <header className="mkts__head">
          <div>
            <p className="eyebrow">All markets</p>
            <h2 id="mkts-title" className="sec-title">
              Every coin, largest first
            </h2>
          </div>
          <p className="sec-sub">Fifty to a page, sorted by market cap. Click a column to sort by it, or a star to keep a coin on your watchlist.</p>
        </header>

        <div className="mkts__bar">
          <div className="mkts__search">
            <span className="mkts__search-icon" aria-hidden="true">
              <SearchIcon />
            </span>
            <input
              type="search"
              className="mkts__input"
              placeholder="Search this page by name or symbol"
              value={query}
              onChange={(e) => onQuery(e.target.value)}
              aria-label="Search coins"
            />
          </div>
          <div className="mkts__actions">
            <button
              className="btn btn--ghost"
              onClick={() => downloadCoinsCsv(coins, currency)}
              disabled={loading || coins.length === 0}
              aria-label="Export current view to CSV"
            >
              Export CSV
            </button>
            <div className="pager" role="navigation" aria-label="Pagination">
              <button className="btn btn--ghost" onClick={() => onPage(Math.max(1, page - 1))} disabled={page === 1 || loading}>
                ← Prev
              </button>
              <span className="pager__label">Page {page}</span>
              <button className="btn btn--ghost" onClick={() => onPage(page + 1)} disabled={loading || rawCount < perPage}>
                Next →
              </button>
            </div>
          </div>
        </div>

        {updatedAt && (
          <div className="updated-bar">
            <span className="live-dot" aria-hidden="true" />
            <span>Updated {new Date(updatedAt).toLocaleTimeString()} · refreshes every minute</span>
            <button className="link-btn" onClick={onRefresh} disabled={loading} aria-label="Refresh now">
              Refresh now
            </button>
          </div>
        )}

        {loading && <Spinner label="Loading market data…" />}
        {error && !loading && <ErrorMessage message={error} onRetry={onRetry} />}
        {!loading && !error && coins.length === 0 && <EmptyState title="No coins match your search" hint="Try a different name or symbol." />}
        {!loading && !error && coins.length > 0 && <CoinTable coins={coins} sort={sort} onSort={onSort} />}
      </div>
    </section>
  );
}
