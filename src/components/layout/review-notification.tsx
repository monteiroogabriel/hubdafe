"use client";

import { usePathname } from "next/navigation";
import { Bell } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

type PendingReviews = {
  count: number;
  reviews: { id: string; display_name: string; submitted_at: string | null }[];
};

const reviewDate = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo",
});

export function ReviewNotification() {
  const pathname = usePathname();
  const panelId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const container = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<PendingReviews | null>(null);
  const count = pending?.count ?? 0;

  useEffect(() => {
    if (!open) return;

    function dismissOutside(event: PointerEvent) {
      if (event.target instanceof Node && !container.current?.contains(event.target)) setOpen(false);
    }

    function dismissWithEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setOpen(false);
      trigger.current?.focus();
    }

    document.addEventListener("pointerdown", dismissOutside);
    document.addEventListener("keydown", dismissWithEscape);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside);
      document.removeEventListener("keydown", dismissWithEscape);
    };
  }, [open]);

  useEffect(() => {
    const lifetime = new AbortController();
    let loading = false;

    async function refresh() {
      if (document.hidden || loading) return;
      loading = true;
      try {
        const response = await fetch("/api/admin/reviews/pending", {
          cache: "no-store",
          signal: lifetime.signal,
        });
        if (response.status === 403 && !lifetime.signal.aborted) setPending(null);
        if (!response.ok) return;
        const result: PendingReviews = await response.json();
        if (!lifetime.signal.aborted) setPending(result);
      } catch {
        // Keep the last count and try again at the next refresh.
      } finally {
        loading = false;
      }
    }

    void refresh();
    const timer = window.setInterval(refresh, 30_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      lifetime.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [pathname, open]);

  const label = count === 0 ? "Notificações"
    : `Notificações: ${count} ${count === 1 ? "perfil" : "perfis"} aguardando revisão`;

  return (
    <div ref={container}>
      <button ref={trigger} type="button" className="workspace-review-alert"
        aria-label={label} aria-expanded={open} aria-controls={panelId} onClick={() => setOpen(!open)}>
        <Bell size={19} aria-hidden="true" />
        {count > 0 && <span aria-hidden="true">{count > 99 ? "99+" : count}</span>}
      </button>
      <section id={panelId} hidden={!open} className="workspace-notifications" aria-label="Notificações">
        <h2>Notificações</h2>
        {open && !!pending?.reviews.length && (
          <ul>
            {pending.reviews.map(review => (
              <li key={review.id}>
                <strong>{review.display_name || "Perfil sem nome"}</strong>
                <span>Perfil enviado para revisão</span>
                {review.submitted_at && <time dateTime={review.submitted_at}>
                  {reviewDate.format(new Date(review.submitted_at))}
                </time>}
              </li>
            ))}
          </ul>
        )}
        {count > (pending?.reviews.length ?? 0) && <p>Mostrando as 20 mais recentes de {count} pendências.</p>}
      </section>
    </div>
  );
}
