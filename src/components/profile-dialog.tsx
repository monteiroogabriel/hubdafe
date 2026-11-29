"use client";

import { useEffect, useRef } from "react";
import { TriangleAlert, X } from "lucide-react";
import { ProfileEntry } from "./profile-entry";
import styles from "./profile-dialog.module.css";

const editorHash = "#editar-perfil";

export function ProfileDialog({
  children, autoOpen, underReview, published, approved, draftSaved, changes, busy, formId, onOpen, onDiscard,
}: {
  children: React.ReactNode;
  autoOpen: boolean;
  underReview: boolean;
  published: boolean;
  approved: boolean;
  draftSaved: boolean;
  changes: string[];
  busy: boolean;
  formId: string;
  onOpen: () => void;
  onDiscard: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const confirmation = useRef<HTMLDialogElement>(null);
  const historyEntry = useRef(false);
  const dirty = changes.length > 0;

  function open() {
    if (!dialog.current || dialog.current.open) return;
    onOpen();
    const url = new URL(window.location.href);
    url.searchParams.delete("editar");
    if (url.hash !== editorHash) {
      window.history.replaceState(null, "", url);
      url.hash = editorHash;
      window.history.pushState(null, "", url);
      historyEntry.current = true;
    }
    dialog.current.showModal();
  }

  useEffect(() => {
    if (autoOpen) trigger.current?.click();
  }, [autoOpen]);

  function requestClose() {
    if (busy) return;
    if (dirty) {
      if (!confirmation.current?.open) confirmation.current?.showModal();
    } else {
      dialog.current?.close();
    }
  }

  useEffect(() => {
    function onBack() {
      const target = dialog.current;
      if (!target) return;
      if (!target.open) {
        if (window.location.hash === editorHash) target.showModal();
        return;
      }
      if (window.location.hash === editorHash) return;
      historyEntry.current = false;
      if (dirty || busy) {
        const url = new URL(window.location.href);
        url.hash = editorHash;
        window.history.pushState(null, "", url);
        historyEntry.current = true;
        if (!busy && !confirmation.current?.open) confirmation.current?.showModal();
      } else {
        target.close();
      }
    }

    function onUnload(event: BeforeUnloadEvent) {
      if (!dialog.current?.open || (!dirty && !busy)) return;
      event.preventDefault();
      event.returnValue = true;
    }

    window.addEventListener("popstate", onBack);
    window.addEventListener("beforeunload", onUnload);
    return () => {
      window.removeEventListener("popstate", onBack);
      window.removeEventListener("beforeunload", onUnload);
    };
  }, [dirty, busy]);

  function closeHistoryEntry() {
    if (window.location.hash !== editorHash) return;
    if (historyEntry.current) {
      // Retain this flag so Forward can reopen the editor and Back still closes it.
      window.history.back();
    } else {
      const url = new URL(window.location.href);
      url.hash = "";
      window.history.replaceState(null, "", url);
    }
  }

  return (
    <>
      <ProfileEntry
        status={underReview ? "pending_review" : approved ? "approved" : undefined}
        title={underReview ? (published ? "Alterações em revisão" : "Seu perfil está em revisão")
          : published ? "Edite seu perfil e serviços" : undefined}
        description={underReview
          ? "Consulte o que você enviou ou atualize as informações e envie novamente."
          : published ? "Atualize seus dados e os serviços que você oferece. As mudanças vão para revisão." : undefined}>
        {draftSaved && <p className="notice success" role="status">Rascunho salvo.</p>}
        <button ref={trigger} type="button" className="primary" onClick={open}>Editar perfil</button>
      </ProfileEntry>
      <dialog className="profile-dialog" ref={dialog} aria-labelledby="profile-dialog-title"
        onClose={closeHistoryEntry} onCancel={event => {
          event.preventDefault();
          requestClose();
        }}>
        <div className="profile-dialog-header">
          <h2 id="profile-dialog-title">Meu perfil de prestador</h2>
          <button type="button" className="subtle-button" aria-label="Fechar formulário" disabled={busy}
            onClick={requestClose}><X size={20} /></button>
        </div>
        <div className="profile-dialog-body">{children}</div>
      </dialog>
      <dialog className={styles.confirmation} ref={confirmation} aria-labelledby="profile-changes-title"
        aria-describedby="profile-changes-question">
        <h2 id="profile-changes-title" className={styles.warning}>
          <TriangleAlert size={22} aria-hidden="true" />
          Alterações não salvas
        </h2>
        <ul>{changes.map((label, index) => <li key={`${index}:${label}`}>{label}</li>)}</ul>
        <p id="profile-changes-question">Quer salvar essas alterações e enviar o perfil para revisão antes de sair?</p>
        <div className={styles.actions}>
          <button type="button" className={`primary ${styles.save}`} onClick={() => {
            confirmation.current?.close();
            const form = document.getElementById(formId);
            if (form instanceof HTMLFormElement) form.requestSubmit();
          }}>Salvar e enviar para revisão</button>
          <button type="button" className={`button danger small ${styles.discard}`} onClick={() => {
            onDiscard();
            confirmation.current?.close();
            dialog.current?.close();
          }}>Descartar</button>
          <button type="button" className="button secondary small" onClick={() => confirmation.current?.close()}>
            Continuar editando
          </button>
        </div>
      </dialog>
    </>
  );
}
