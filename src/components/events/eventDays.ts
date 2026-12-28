import { useCallback, useEffect, useState } from 'react';
import { fairEventsApi } from '@/lib/api/events';
import type { EventDaysOverview, FairEventDetail } from '@/types/events';

const dayFormatter = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' });

/** Dia (AAAA-MM-DD) no fuso de Brasília, a mesma regra da API. */
export function eventDayOf(date: string | Date): string {
  return dayFormatter.format(new Date(date));
}

/** Situação dos dias do evento; recarrega sempre que o evento muda na tela. Nulo enquanto não carrega. */
export function useEventDays(detail: FairEventDetail) {
  const [overview, setOverview] = useState<EventDaysOverview | null>(null);
  const [failed, setFailed] = useState(false);

  const reload = useCallback(async () => {
    try {
      setOverview(await fairEventsApi.listDays(detail.id));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [detail]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { overview, failed, reload };
}
