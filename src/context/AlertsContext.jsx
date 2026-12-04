/**
 * Price alerts live on the server (they need an account): a scheduled function checks them every
 * 15 minutes and sends Web Push when VAPID keys are configured. Hook API:
 * { alerts, add, remove, rearm, clearTriggered, count, triggeredCount, available }.
 */
import { useCallback, useMemo } from "react";
import { useAccount } from "../hooks/useAccount.js";
import { useGetAlertsQuery, useAddAlertMutation, useRemoveAlertMutation, useRearmAlertMutation } from "../store/api.js";

export function useAlerts() {
  const { signedIn } = useAccount();
  const { data } = useGetAlertsQuery(undefined, { skip: !signedIn, pollingInterval: signedIn ? 5 * 60000 : 0 });
  const [addAlertMut, addState] = useAddAlertMutation();
  const [removeAlertMut] = useRemoveAlertMutation();
  const [rearmMut] = useRearmAlertMutation();
  const alerts = useMemo(() => (signedIn ? data?.alerts ?? [] : []), [signedIn, data]);

  const add = useCallback(
    (coin, direction, target, currency) =>
      addAlertMut({ coin: { id: coin.id, symbol: coin.symbol, name: coin.name, image: coin.image || "" }, direction: direction === "below" ? "below" : "above", target: Number(target), currency: currency || "usd" }).unwrap(),
    [addAlertMut]
  );
  const remove = useCallback((id) => removeAlertMut(id), [removeAlertMut]);
  const rearm = useCallback((id) => rearmMut(id), [rearmMut]);
  const clearTriggered = useCallback(() => alerts.filter((a) => a.triggeredAt).forEach((a) => removeAlertMut(a.id)), [alerts, removeAlertMut]);
  const triggeredCount = alerts.filter((a) => a.triggeredAt).length;

  return { alerts, add, adding: addState.isLoading, remove, rearm, clearTriggered, count: alerts.length, triggeredCount, available: signedIn };
}
