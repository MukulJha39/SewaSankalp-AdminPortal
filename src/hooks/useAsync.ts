import { useCallback, useEffect, useRef, useState, type DependencyList } from "react";
import { errorMessage } from "../api/client";

/** Runs `fn` on mount and whenever `deps` change. Ignores results from stale runs. */
export function useAsync<T>(fn: () => Promise<T>, deps: DependencyList) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const runId = useRef(0);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(fn, deps);

  const reload = useCallback(async () => {
    const id = ++runId.current;
    setLoading(true);
    setError(null);
    try {
      const result = await run();
      if (id === runId.current) setData(result);
    } catch (err) {
      if (id === runId.current) setError(errorMessage(err));
    } finally {
      if (id === runId.current) setLoading(false);
    }
  }, [run]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { data, setData, error, loading, reload };
}
