import { useGetHealthQuery, useGetMeQuery } from "../store/api.js";

/**
 * What the server can do right now (from /api/health) and who is signed in.
 * With no database the account UI hides; with no AI keys the AI buttons explain that AI switches on soon.
 */
export function useAccount() {
  const health = useGetHealthQuery(undefined, { pollingInterval: 0 });
  const h = health.data;
  const dbOn = h?.db === true;
  const me = useGetMeQuery(undefined, { skip: !dbOn });
  const user = dbOn ? me.data?.user ?? null : null;
  return {
    ready: Boolean(h) || health.isError,
    dbOn,
    aiOn: (h?.ai?.length ?? 0) > 0,
    pushOn: h?.push === true,
    user,
    signedIn: Boolean(user),
    loadingUser: dbOn && me.isLoading,
  };
}
