import { useEffect, useRef } from "react";
import { useDispatch, useSelector, useStore } from "react-redux";
import { useAccount } from "../hooks/useAccount.js";
import { useSyncMutation } from "../store/api.js";
import { guestActions, selectGuest } from "../store/guestSlice.js";

/** After sign-in, move the guest watchlist + portfolio from this browser into the account (once). */
export default function GuestSync() {
  const { user } = useAccount();
  const guest = useSelector(selectGuest);
  const store = useStore();
  const dispatch = useDispatch();
  const [sync] = useSyncMutation();
  const done = useRef(null);

  useEffect(() => {
    if (!user || done.current === user.id) return;
    const g = selectGuest(store.getState());
    const holdings = Object.values(g.portfolio);
    if (!g.watchlist.length && !holdings.length) { done.current = user.id; return; }
    done.current = user.id;
    sync({
      watchlist: g.watchlist.map((w) => ({ id: w.coinId, symbol: w.symbol, name: w.name, image: w.image })),
      portfolio: holdings.map((h) => ({ coin: { id: h.coinId, symbol: h.symbol, name: h.name, image: h.image }, amount: h.amount })),
    })
      .unwrap()
      .then(() => dispatch(guestActions.clearGuest()))
      .catch(() => { done.current = null; });
  }, [user, guest, store, dispatch, sync]);

  return null;
}
