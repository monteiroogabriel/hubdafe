import { UserRound } from "lucide-react";
import type { ReactNode } from "react";
import { statusNames } from "@/types/domain";
import styles from "./profile-entry.module.css";

export function ProfileEntry({
  title = "Apresente seus serviços",
  description = "Preencha suas informações e envie para a liderança avaliar.",
  status,
  children,
}: {
  title?: string;
  description?: string;
  status?: "pending_review" | "approved";
  children: ReactNode;
}) {
  return (
    <section className="dashboard-tile profile-entry">
      <div className={styles.header}>
        <span className="tile-icon"><UserRound aria-hidden="true" /></span>
        {status && <span className={`badge ${styles.status}`} data-status={status}>{statusNames[status]}</span>}
      </div>
      <h2>{title}</h2>
      <p>{description}</p>
      {children}
    </section>
  );
}
