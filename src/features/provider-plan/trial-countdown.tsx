'use client';

import { useEffect, useState } from 'react';

const minute = 60_000;
const ended = 'Seu período de teste terminou';
const list = new Intl.ListFormat('pt-BR');

function countdownLabel(remaining: number) {
  if (!(remaining > 0)) return ended;

  const totalMinutes = Math.floor(remaining / minute);
  if (totalMinutes === 0) return 'Resta menos de 1 minuto de teste';

  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor(totalMinutes / 60) % 24;
  const minutes = totalMinutes % 60;
  const parts: string[] = [];

  if (days) parts.push(`${days} ${days === 1 ? 'dia' : 'dias'}`);
  if (hours) parts.push(`${hours} ${hours === 1 ? 'hora' : 'horas'}`);
  if (minutes) parts.push(`${minutes} ${minutes === 1 ? 'minuto' : 'minutos'}`);

  const singular = totalMinutes === 1 || totalMinutes === 60 || totalMinutes === 1440;
  return `${singular ? 'Resta' : 'Restam'} ${list.format(parts)} de teste`;
}

export function TrialCountdown({ endsAt, serverNow }: { endsAt: string; serverNow: number }) {
  const expiresAt = Date.parse(endsAt);
  const [label, setLabel] = useState(() => countdownLabel(expiresAt - serverNow));

  useEffect(() => {
    let timer: number;

    function update() {
      window.clearTimeout(timer);
      const remaining = expiresAt - Date.now();
      setLabel(countdownLabel(remaining));
      if (remaining > 0) {
        timer = window.setTimeout(update, remaining < minute ? remaining : remaining % minute + 1);
      }
    }

    timer = window.setTimeout(update, 0);
    document.addEventListener('visibilitychange', update);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, [expiresAt]);

  return <strong>{label}</strong>;
}
