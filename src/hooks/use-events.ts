import { useCallback, useEffect, useState } from 'react';

import { ApiError } from '@/lib/api';
import { EventService } from '@/services/event.service';

type Loader<T> = (signal: AbortSignal) => Promise<T>;

function useEventRequest<T>(load: Loader<T>) {
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{
    load: Loader<T>;
    revision: number;
    data?: T;
    error?: string;
  }>();

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setResult({ load, revision, data });
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        const message = error instanceof ApiError ? error.message : 'Acara gagal dimuat. Coba lagi.';
        setResult((previous) => ({
          load,
          revision,
          data: previous?.load === load ? previous.data : undefined,
          error: message,
        }));
      },
    );
    return () => controller.abort();
  }, [load, revision]);

  const current = result?.load === load ? result : undefined;
  const isLoading = current?.revision !== revision;
  const reload = useCallback(() => setRevision((value) => value + 1), []);
  return {
    data: current?.data,
    error: isLoading ? undefined : current?.error,
    isLoading,
    reload,
  };
}

export function useEventList(page: number, limit: number, search = '', category = '', location = '', upcoming = false) {
  const load = useCallback(
    (signal: AbortSignal) => EventService.getAll({ page, limit, search, category, location, upcoming }, signal),
    [category, limit, location, page, search, upcoming],
  );
  return useEventRequest(load);
}

export function useEventFilters() {
  return useEventRequest(useCallback((signal: AbortSignal) => EventService.getFilters(signal), []));
}

export function useEventDetail(id: string) {
  return useEventRequest(useCallback((signal: AbortSignal) => EventService.getById(id, signal), [id]));
}

export function useSeatMap(id: string) {
  return useEventRequest(useCallback((signal: AbortSignal) => EventService.getSeatMap(id, signal), [id]));
}
