/**
 * Portfolio: in the account when signed in, in this browser as a guest.
 * Hook API: { holdings, ids, setHolding, remove, clear, has, count }, holdings = { [coinId]: { amount, name, symbol, image } }.
 */
import { useCallback, useMemo } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useAccount } from "../hooks/useAccount.js";
import { useGetPortfolioQuery, useSetHoldingMutation, useRemoveHoldingMutation } from "../store/api.js";
import { guestActions, selectGuest } from "../store/guestSlice.js";

export function usePortfolio() {
  const { signedIn } = useAccount();
  const dispatch = useDispatch();
  const guest = useSelector(selectGuest).portfolio;
  const { data: remote = [] } = useGetPortfolioQuery(undefined, { skip: !signedIn });
  const [setHoldingMut] = useSetHoldingMutation();
  const [removeHoldingMut] = useRemoveHoldingMutation();

  const holdings = useMemo(() => {
    const list = signedIn ? remote : Object.values(guest);
    return Object.fromEntries(list.map((h) => [h.coinId, { amount: Number(h.amount), name: h.name, symbol: h.symbol, image: h.image }]));
  }, [signedIn, remote, guest]);
  const ids = useMemo(() => Object.keys(holdings), [holdings]);

  const setHolding = useCallback(
    (coin, amount) => {
      const ref = { id: coin.id, symbol: coin.symbol, name: coin.name, image: coin.image || "" };
      if (!signedIn) return dispatch(guestActions.setHolding({ coin: ref, amount }));
      setHoldingMut({ coin: ref, amount: Number(amount) });
    },
    [signedIn, setHoldingMut, dispatch]
  );
  const remove = useCallback((id) => (signedIn ? removeHoldingMut(id) : dispatch(guestActions.removeHolding(id))), [signedIn, removeHoldingMut, dispatch]);
  const clear = useCallback(() => (signedIn ? ids.forEach((id) => removeHoldingMut(id)) : dispatch(guestActions.clearPortfolio())), [signedIn, ids, removeHoldingMut, dispatch]);
  const has = useCallback((id) => Boolean(holdings[id]), [holdings]);

  return { holdings, ids, setHolding, remove, clear, has, count: ids.length };
}
