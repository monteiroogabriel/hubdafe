"use client";

import { useActionState, useState } from "react";
import { decision, type ReviewDecisionErrors } from "@/features/moderation/actions";
import styles from "./review.module.css";

const initialErrors: ReviewDecisionErrors = {};

export function ReviewDecision({ revision, allowReject = true }: { revision: string; allowReject?: boolean }) {
  const [errors, submit, pending] = useActionState(decision, initialErrors);
  const [message, setMessage] = useState("");
  const [note, setNote] = useState("");
  const [membership, setMembership] = useState(false);

  return (
    <section>
      <h2>Decisão sobre esta revisão</h2>
      <form action={submit}>
        <input type="hidden" name="revision" value={revision} />
        <div className="field">
          <label htmlFor="review-message">Mensagem para o prestador</label>
          <span id="review-message-hint" className={styles.fieldHint}>Obrigatória ao rejeitar</span>
          <textarea id="review-message" name="message" maxLength={1000}
            value={message} onChange={event => setMessage(event.target.value)}
            aria-invalid={Boolean(errors.message)}
            aria-describedby={errors.message ? "review-message-hint review-message-error" : "review-message-hint"} />
          {errors.message && <span id="review-message-error" className="field-error" role="alert">{errors.message}</span>}
        </div>
        <label className="field">Nota interna (opcional)
          <textarea name="note" maxLength={2000} value={note} onChange={event => setNote(event.target.value)} />
        </label>
        <label className="check">
          <input type="checkbox" name="membership" required checked={membership}
            onChange={event => setMembership(event.target.checked)}
            onInvalid={event => event.currentTarget.setCustomValidity("Confirme que você revisou o perfil.")}
            onInput={event => event.currentTarget.setCustomValidity("")}
            aria-invalid={Boolean(errors.membership)} aria-describedby={errors.membership ? "review-confirmation-error" : undefined} />
          <span>Confirmo que revisei o perfil.</span>
        </label>
        {errors.membership && <p id="review-confirmation-error" className="field-error" role="alert">{errors.membership}</p>}
        {errors.form && <p className="notice error" role="alert">{errors.form}</p>}
        <div className={styles.decisionButtons}>
          <button type="submit" className="primary" name="decision" value="approve" disabled={pending}>Aprovar esta revisão</button>
          {allowReject && <button type="submit" className="button secondary" name="decision" value="reject" disabled={pending}>Rejeitar e solicitar correção</button>}
        </div>
        {pending && <p className="fine" role="status">Registrando a decisão…</p>}
      </form>
    </section>
  );
}
