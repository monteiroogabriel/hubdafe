"use client";

import { useEffect, useRef, useState } from "react";
import { FileText, X } from "lucide-react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import styles from "./service-presentation.module.css";

async function openPdf(url: string) {
  const { getDocument, GlobalWorkerOptions } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url).toString();
  return getDocument({ url, useWasm: false, maxImageSize: 16_000_000, enableXfa: false });
}

function PdfPage({ document, page, cover = false }: { document: PDFDocumentProxy; page: number; cover?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    const target = canvas.current;
    if (!target) return;
    let active = true;
    let render: RenderTask | undefined;
    void document.getPage(page).then(pdfPage => {
      if (!active) return;
      const original = pdfPage.getViewport({ scale: 1 });
      const limit = cover ? 256 : 1600;
      const viewport = pdfPage.getViewport({ scale: limit / Math.max(original.width, original.height) });
      target.width = Math.ceil(viewport.width);
      target.height = Math.ceil(viewport.height);
      render = pdfPage.render({ canvas: target, viewport, annotationMode: 0 });
      return render.promise.then(() => { if (active) setStatus("ready"); });
    }).catch(() => { if (active) setStatus("error"); });

    return () => {
      active = false;
      render?.cancel();
    };
  }, [document, page, cover]);

  return <>
    <canvas ref={canvas} hidden={status !== "ready"} aria-hidden={cover || undefined}
      aria-label={cover ? undefined : `Página ${page} do PDF`} />
    {cover && status !== "ready" && <FileText size={28} aria-hidden="true" />}
    {!cover && status === "loading" && <p role="status">Carregando página…</p>}
    {!cover && status === "error" && <p role="status">Não foi possível exibir esta página. Você pode baixar o PDF.</p>}
  </>;
}

export function ServicePresentation({ fileKey, title }: { fileKey: string; title: string }) {
  const url = `/api/arquivos/${fileKey}`;
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [requested, setRequested] = useState(false);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [failed, setFailed] = useState(false);
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const button = trigger.current;
    if (!button || requested) return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) setRequested(true);
    }, { rootMargin: "150px" });
    observer.observe(button);
    return () => observer.disconnect();
  }, [requested]);

  useEffect(() => {
    if (!requested) return;
    let active = true;
    let task: Awaited<ReturnType<typeof openPdf>> | undefined;
    void openPdf(url).then(async next => {
      if (!active) {
        await next.destroy();
        return;
      }
      task = next;
      const loaded = await next.promise;
      if (active) setPdf(loaded);
    }).catch(() => { if (active) setFailed(true); });
    return () => {
      active = false;
      void task?.destroy().catch(() => {});
    };
  }, [requested, url]);

  return <div className={styles.presentation}>
    <button ref={trigger} type="button" className={styles.preview} aria-haspopup="dialog" onClick={() => {
      dialog.current?.showModal();
      setRequested(true);
      setPage(1);
      setOpen(true);
    }}>
      <span className={styles.thumbnail} aria-hidden="true">
        {pdf ? <PdfPage document={pdf} page={1} cover /> : <FileText size={28} />}
      </span>
      <span><strong>Apresentação em PDF</strong><small>Ver apresentação</small></span>
    </button>
    <dialog ref={dialog} className={styles.dialog} aria-label={`Apresentação de ${title}`}
      onClose={() => setOpen(false)}>
      <div className={styles.header}>
        <h2>{title}</h2>
        <button type="button" className="subtle-button" aria-label="Fechar apresentação"
          onClick={() => dialog.current?.close()}><X size={20} aria-hidden="true" /></button>
      </div>
      <div className={styles.controls}>
        <a href={url} className="button secondary small" download>Baixar PDF</a>
        {pdf && pdf.numPages > 1 && <div className={styles.pagination}>
          <button type="button" className="subtle-button" disabled={page === 1}
            onClick={() => setPage(current => Math.max(1, current - 1))}>Anterior</button>
          <span role="status">{page} de {pdf.numPages}</span>
          <button type="button" className="subtle-button" disabled={page === pdf.numPages}
            onClick={() => setPage(current => Math.min(pdf.numPages, current + 1))}>Próxima</button>
        </div>}
      </div>
      {open && <div className={styles.page}>
        {pdf ? <PdfPage key={page} document={pdf} page={page} />
          : <p role="status">{failed ? "Não foi possível abrir a apresentação. Você pode baixar o PDF." : "Carregando PDF…"}</p>}
      </div>}
    </dialog>
  </div>;
}
