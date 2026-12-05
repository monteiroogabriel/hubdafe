"use client";

import type { CSSProperties } from "react";
import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft, ArrowUpRight, CalendarDays, FolderOpen, LayoutGrid, LogOut, ShieldCheck, Tags, UserCog, UserRound, Users } from "lucide-react";
import { providerPlanPath } from "@/features/provider-plan/plan";
import { useWorkspaceSwipe } from "./workspace-swipe";
import { Brand } from "./brand";
import { ReviewNotification } from "./review-notification";

const memberLinks = [
  { href: "/dashboard", title: "Painel", icon: LayoutGrid },
  { href: "/dashboard/perfil", title: "Meu perfil", icon: UserRound },
  { href: "/dashboard/seguranca", title: "Minha conta", icon: ShieldCheck },
];

const previewMemberLinks = [...memberLinks, { href: providerPlanPath, title: "Meu plano", icon: CalendarDays }];

const adminLinks = [
  { href: "/admin", title: "Perfis", icon: Users },
  { href: "/admin/categorias", title: "Categorias", icon: Tags },
  { href: "/admin/auditoria", title: "Auditoria", icon: FolderOpen },
  { href: "/admin/administradores", title: "Administradores", mobileTitle: "Admins", icon: UserCog },
];

function WorkspaceLinkProgress() {
  const { pending } = useLinkStatus();
  return <>
    <span className="workspace-nav-progress" data-pending={pending ? "true" : undefined} aria-hidden="true" />
    <span className="sr-only" aria-live="polite" aria-atomic="true">{pending ? "Carregando…" : ""}</span>
  </>;
}

export function Workspace({ children, admin = false, canAdmin = false, canProvide = true, showPlanPreview = false }: {
  children: React.ReactNode;
  canProvide?: boolean;
  admin?: boolean;
  canAdmin?: boolean;
  showPlanPreview?: boolean;
}) {
  const pathname = usePathname();
  const links = admin ? adminLinks : !canProvide ? [
    { href: "/profissionais", title: "Serviços", icon: Users },
    { href: "/dashboard/seguranca", title: "Minha conta", icon: ShieldCheck },
  ] : showPlanPreview ? previewMemberLinks : memberLinks;
  const active = links.findIndex(({ href }, index) =>
    pathname === href || (index > 0 && pathname.startsWith(href + "/")) ||
    (admin && index === 0 && pathname.startsWith("/admin/perfis/")),
  );
  const { nav, body, selected, ...touchHandlers } = useWorkspaceSwipe(links, active, pathname);

  return (
    <div className="workspace" {...touchHandlers}>
      <header className="workspace-header">
        <Brand href="/dashboard" />
        <div className="workspace-header-actions">
          {admin ? <Link prefetch className="workspace-switch workspace-account-link" href={canProvide ? "/dashboard" : "/dashboard/seguranca"} aria-label="Voltar à área da conta">
            <ArrowLeft size={16} aria-hidden="true" />
            <span className="workspace-account-full">Área da conta</span>
            <span className="workspace-account-short">Conta</span>
          </Link> :
            canAdmin && <Link prefetch className="workspace-switch workspace-account-link" href="/admin" aria-label="Abrir administração">
              <span className="workspace-account-full">Administração</span>
              <span className="workspace-account-short">Admin</span>
              <ArrowUpRight size={16} aria-hidden="true" />
            </Link>}
          {(admin || canAdmin) && <ReviewNotification />}
          <form action="/auth/operacao" method="post">
            <input type="hidden" name="mode" value="logout" />
            <button className="workspace-logout" aria-label="Sair da conta"><LogOut size={18} aria-hidden="true" /><span>Sair</span></button>
          </form>
        </div>
      </header>
      <nav
        ref={nav}
        className="workspace-nav"
        aria-label={admin ? "Navegação administrativa" : "Navegação da conta"}
        data-has-selection={selected >= 0}
        style={{ "--glass-index": selected, "--glass-tabs": links.length } as CSSProperties}
      >
        {links.map(({ href, title, icon: Icon, ...item }, index) => {
          return (
            <Link href={href} key={href}
              prefetch={href !== "/profissionais" && href !== pathname ? true : undefined}
              aria-current={index === active ? "page" : undefined}>
              <Icon size={21} aria-hidden="true" />
              {"mobileTitle" in item && typeof item.mobileTitle === "string" ? <>
                <span className="workspace-nav-full">{title}</span>
                <span className="workspace-nav-short" aria-hidden="true">{item.mobileTitle}</span>
              </> : <span>{title}</span>}
              <WorkspaceLinkProgress />
            </Link>
          );
        })}
      </nav>
      <div ref={body} className="workspace-body page">
        {children}
      </div>
    </div>
  );
}
