import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getMarkets, getGlobal } from "../api/coingecko.js";
import { useCurrency } from "../context/CurrencyContext.jsx";
import { useDebounce } from "../hooks/useDebounce.js";
import HeroStage from "../components/hero/HeroStage.jsx";
import MarketCapMoment from "../components/home/MarketCapMoment.jsx";
import BiggestMoves from "../components/home/BiggestMoves.jsx";
import TopTenRail from "../components/home/TopTenRail.jsx";
import AskBand from "../components/home/AskBand.jsx";
import MarketsSection from "../components/home/MarketsSection.jsx";

const PER_PAGE = 50;
const REFRESH_MS = 60_000;

export default function Home() {
  const { currency } = useCurrency();
  const [coins, setCoins] = useState([]);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [updatedAt, setUpdatedAt] = useState(null);

  const [query, setQuery] = useState("");
  const debouncedQuery = useDebounce(query, 250);
  const [sort, setSort] = useState({ key: "market_cap", dir: "desc" });

  // The first page of coins feeds the scene, the moves and the rail, so paging the table leaves them be.
  const [lead, setLead] = useState([]);
  const [global, setGlobal] = useState(null);
  const announced = useRef(false);

  const aliveRef = useRef(true);

  const load = useCallback(
    (background = false) => {
      if (!background) setLoading(true);
      setError(null);
      getMarkets({ currency, page, perPage: PER_PAGE })
        .then((data) => {
          if (!aliveRef.current) return;
          const list = Array.isArray(data) ? data : [];
          setCoins(list);
          if (page === 1) setLead(list);
          setUpdatedAt(Date.now());
        })
        .catch((err) => aliveRef.current && setError(err.message))
        .finally(() => {
          if (aliveRef.current) setLoading(false);
          // Tell the preloader the first answer is in (data or error), so it can lift.
          if (!announced.current) {
            announced.current = true;
            window.dispatchEvent(new Event("cc:data-ready"));
          }
        });
    },
    [currency, page]
  );

  useEffect(() => {
    aliveRef.current = true;
    load();
    return () => {
      aliveRef.current = false;
    };
  }, [load]);

  // Silently refresh prices on an interval so the table stays current.
  useEffect(() => {
    const id = setInterval(() => load(true), REFRESH_MS);
    return () => clearInterval(id);
  }, [load]);

  // Market totals, fetched once per visit (the same one call the old stats strip made).
  useEffect(() => {
    let alive = true;
    getGlobal()
      .then((g) => alive && setGlobal(g?.data ?? null))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const handleSort = useCallback((key) => {
    setSort((prev) => {
      if (prev.key === key) {
        return { key, dir: prev.dir === "asc" ? "desc" : "asc" };
      }
      return { key, dir: key === "name" ? "asc" : "desc" };
    });
  }, []);

  const visibleCoins = useMemo(() => {
    let list = coins;

    const q = debouncedQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.symbol.toLowerCase().includes(q)
      );
    }

    const { key, dir } = sort;
    const factor = dir === "asc" ? 1 : -1;
    list = [...list].sort((a, b) => {
      const av = a[key];
      const bv = b[key];
      if (key === "name") return factor * String(av).localeCompare(String(bv));
      const an = av ?? -Infinity;
      const bn = bv ?? -Infinity;
      return factor * (an - bn);
    });

    return list;
  }, [coins, debouncedQuery, sort]);

  return (
    <div className="home">
      <HeroStage coins={lead} global={global} />
      <MarketCapMoment global={global} />
      {lead.length > 0 && <BiggestMoves coins={lead} />}
      {lead.length > 0 && <TopTenRail coins={lead} />}
      <AskBand />
      <MarketsSection
        coins={visibleCoins}
        rawCount={coins.length}
        perPage={PER_PAGE}
        loading={loading}
        error={error}
        query={query}
        onQuery={setQuery}
        sort={sort}
        onSort={handleSort}
        page={page}
        onPage={setPage}
        updatedAt={updatedAt}
        onRefresh={() => load(true)}
        onRetry={() => load()}
        currency={currency}
      />
    </div>
  );
}
