'use client';

import React, { useEffect, useState } from 'react';
import { EventDaysTab } from '@/components/events/EventDaysTab';
import { fairEventsApi } from '@/lib/api/events';
import type { FairEventDetail } from '@/types/events';

interface PdvEventDaysTabProps {
  companyId: string;
  onError: (msg: string) => void;
  onSuccess: (msg: string) => void;
}

/** Conferência diária do evento selecionado no PDV, para quem não acessa o painel administrativo. */
export function PdvEventDaysTab({ companyId, onError, onSuccess }: PdvEventDaysTabProps) {
  const [detail, setDetail] = useState<FairEventDetail | null>(null);
  const [message, setMessage] = useState('Carregando…');

  useEffect(() => {
    let active = true;
    setDetail(null);
    setMessage('Carregando…');
    (async () => {
      try {
        const event = (await fairEventsApi.listEvents()).find((e) => e.companyId === companyId);
        const next = event ? await fairEventsApi.getEventDetail(event.id) : null;
        if (!active) return;
        setDetail(next);
        if (!next) setMessage('Esta unidade não tem um evento cadastrado.');
      } catch {
        if (active) setMessage('Não foi possível carregar o evento. A conferência diária precisa de internet.');
      }
    })();
    return () => {
      active = false;
    };
  }, [companyId]);

  if (!detail) return <p className="text-sm text-muted-foreground">{message}</p>;
  return <EventDaysTab detail={detail} onError={onError} onSuccess={onSuccess} />;
}
