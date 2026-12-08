"use client";
import { useCallback, useEffect, useState } from "react";
import { subscribe } from "./db";

/** Loads async data and reloads it when any of the topics change. */
export function useStored<T>(load: () => Promise<T>, topics: string[], initial: T): { data: T; loading: boolean; reload: () => void } {
  const [data, setData] = useState<T>(initial);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  const key = topics.join("|");
  useEffect(() => {
    let alive = true;
    load().then((d) => {
      if (alive) {
        setData(d);
        setLoading(false);
      }
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, key]);
  useEffect(() => {
    const unsubs = topics.map((t) => subscribe(t, reload));
    return () => unsubs.forEach((u) => u());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, reload]);
  return { data, loading, reload };
}
