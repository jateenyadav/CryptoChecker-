/**
 * Watchlist: in the account when signed in, in this browser (localStorage) as a guest.
 * Hook API: { ids, items, toggle, isWatched, clear, count }.
 */
import { useCallback, useMemo } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useAccount } from "../hooks/useAccount.js";
import { useGetWatchlistQuery, useAddWatchMutation, useRemoveWatchMutation } from "../store/api.js";
import { guestActions, selectGuest } from "../store/guestSlice.js";

const toRef = (c) => (typeof c === "string" ? { id: c } : { id: c.id ?? c.coinId, symbol: c.symbol, name: c.name, image: typeof c.image === "string" ? c.image : c.image?.small || "" });

export function useWatchlist() {
  const { signedIn } = useAccount();
  const dispatch = useDispatch();
  const guest = useSelector(selectGuest).watchlist;
  const { data: remote = [] } = useGetWatchlistQuery(undefined, { skip: !signedIn });
  const [addWatch] = useAddWatchMutation();
  const [removeWatch] = useRemoveWatchMutation();

  const items = signedIn ? remote : guest;
  const ids = useMemo(() => items.map((w) => w.coinId), [items]);
  const isWatched = useCallback((id) => ids.includes(id), [ids]);

  const toggle = useCallback(
    (coinOrId) => {
      const ref = toRef(coinOrId);
      if (!signedIn) return dispatch(guestActions.toggleWatch(ref));
      if (ids.includes(ref.id)) removeWatch(ref.id);
      else addWatch(ref);
    },
    [signedIn, ids, addWatch, removeWatch, dispatch]
  );

  const clear = useCallback(() => {
    if (!signedIn) return dispatch(guestActions.clearWatch());
    ids.forEach((id) => removeWatch(id));
  }, [signedIn, ids, removeWatch, dispatch]);

  return { ids, items, toggle, isWatched, clear, count: ids.length };
}
