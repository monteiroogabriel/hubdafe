import { requireAdmin } from "@/lib/security/auth";
import { GrantForm } from "./grant-form";
import { ChevronDown, ShieldCheck } from "lucide-react";
import styles from "./administrators.module.css";

type Administrator = {
  user_id: string;
  display_name: string;
  account_active: boolean;
  granted_at: string;
};

export default async function Administrators() {
  const { client } = await requireAdmin();
  const { data, error } = await client.rpc("list_administrators");
  if (error) throw new Error("ADMINISTRATOR_LIST_UNAVAILABLE");
  const administrators = (data ?? []) as Administrator[];

  return <div className="editor">
    <h1>Administradores</h1>
    <section>
      <h2>Conceder acesso</h2>
      <p>O acesso permite revisar perfis, gerir categorias e conceder acesso a outros administradores.</p>
      <GrantForm />
      <details className={styles.adminList}>
        <summary>
          <span className={styles.summaryLabel}><ShieldCheck size={19} aria-hidden="true" />Administradores cadastrados</span>
          <span className={styles.summaryMeta}>{administrators.length}<ChevronDown className={styles.chevron} size={18} aria-hidden="true" /></span>
        </summary>
        {administrators.length ? <ul className={styles.rows}>
          {administrators.map((administrator) => <li className={styles.row} key={administrator.user_id}>
            <span className={styles.avatar} aria-hidden="true">{administrator.display_name.trim().charAt(0).toLocaleUpperCase() || "A"}</span>
            <span className={styles.identity}>
              <strong>{administrator.display_name.trim() || "Administrador sem nome"}</strong>
              <span>Acesso desde {new Date(administrator.granted_at).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}</span>
            </span>
            <span className={administrator.account_active ? styles.active : styles.inactive}>
              {administrator.account_active ? "Ativo" : "Inativo"}
            </span>
          </li>)}
        </ul> : <p className={styles.empty}>Nenhum administrador encontrado.</p>}
      </details>
    </section>
  </div>;
}
