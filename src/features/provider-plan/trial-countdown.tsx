'use client';

import { useEffect, useState } from 'react';
import styles from './plan.module.css';

const minute = 60_000;
const list = new Intl.ListFormat('pt-BR', { type: 'unit', style: 'short' });

function countdownParts(remaining: number) {
  if (!(remaining > 0)) return ['Período encerrado'];

  const totalMinutes = Math.floor(remaining / minute);
  if (totalMinutes === 0) return ['Menos de 1 minuto'];

  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor(totalMinutes / 60) % 24;
  const minutes = totalMinutes % 60;
  const parts: string[] = [];

  if (days) parts.push(`${days} ${days === 1 ? 'dia' : 'dias'}`);
  if (hours) parts.push(`${hours} ${hours === 1 ? 'hora' : 'horas'}`);
  if (minutes) parts.push(`${minutes} ${minutes === 1 ? 'minuto' : 'minutos'}`);

  return parts;
}

export function TrialCountdown({ endsAt, serverNow }: { endsAt: string; serverNow: number }) {
  const expiresAt = Date.parse(endsAt);
  const [parts, setParts] = useState(() => countdownParts(expiresAt - serverNow));

  useEffect(() => {
    let timer: number;

    function update() {
      window.clearTimeout(timer);
      const remaining = expiresAt - Date.now();
      setParts(countdownParts(remaining));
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

  return <strong className={styles.bannerTime}>
    {list.formatToParts(parts).map((part, index) =>
      part.type === 'element'
        ? <span className={styles.bannerTimeUnit} key={index}>{part.value}</span>
        : part.value,
    )}
  </strong>;
}
