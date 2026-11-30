import { useState, useEffect, useLayoutEffect, useCallback, useRef } from "react";
import { apiErrorMessage } from "../api/client";

/**
 * useApi(fetcherFn, deps) — calls fetcherFn() on mount / when deps change,
 * tracks {data, loading, error}, and exposes refetch() for after mutations.
 *
 * Two ownership rules keep stale responses from ever corrupting the UI:
 *
 * 1. Responses from superseded requests are dropped. When deps change (or
 *    the caller unmounts) while a request is in flight, its result is
 *    ignored so an older response can never overwrite the current one.
 * 2. `refetch()` always calls the *latest* fetcher closure, so a mutation
 *    that started under one filter set cannot refresh the list for a
 *    different one that was applied while the request was in flight.
 */
export function useApi(fetcher, deps = [], options = {}) {
  const { clearOnChange = false, clearOnError = false } = options;
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const requestId = useRef(0);
  // Read the latest closure at call time instead of the one captured when
  // `run` was first memoised, so refetch() from a mutation always targets the
  // currently applied query.
  const latestFetcher = useRef(fetcher);
  useLayoutEffect(() => {
    latestFetcher.current = fetcher;
  });

  const run = useCallback(() => {
    const id = requestId.current + 1;
    requestId.current = id;
    setLoading(true);
    setError(null);
    // Views that page or scope their results must not present an older
    // response as if it belonged to the current query while this request runs.
    if (clearOnChange) setData(null);
    return Promise.resolve()
      .then(() => latestFetcher.current())
      .then((result) => {
        if (id === requestId.current) setData(result);
        return result;
      })
      .catch((err) => {
        if (id !== requestId.current) throw err;
        if (clearOnError) setData(null);
        const msg = apiErrorMessage(err);
        setError(msg);
        throw err;
      })
      .finally(() => {
        if (id === requestId.current) setLoading(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, clearOnChange, clearOnError]);

  useEffect(() => {
    run().catch(() => {});
    return () => {
      // Invalidate the in-flight request so its response is discarded.
      requestId.current += 1;
    };
  }, [run]);

  return { data, loading, error, refetch: run, setData };
}