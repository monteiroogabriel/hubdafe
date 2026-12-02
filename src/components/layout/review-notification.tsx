"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell } from "lucide-react";
import { useEffect, useState } from "react";

export function ReviewNotification() {
  const pathname = usePathname();
  const [count, setCount] = useState<number | null>(null);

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
        if (response.status === 403 && !lifetime.signal.aborted) setCount(null);
        if (!response.ok) return;
        const result = await response.json();
        if (!lifetime.signal.aborted) setCount(result.count);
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
  }, [pathname]);

  const label = count === null ? "Revisões pendentes"
    : count === 0 ? "Nenhum perfil aguardando revisão"
    : count === 1 ? "1 perfil aguardando revisão"
    : `${count} perfis aguardando revisão`;

  return (
    <Link href="/admin?estado=revisoes" className="workspace-review-alert" aria-label={label} title={label}>
      <Bell size={19} aria-hidden="true" />
      {count !== null && count > 0 && <span aria-hidden="true">{count > 99 ? "99+" : count}</span>}
    </Link>
  );
}
