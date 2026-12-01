'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { annualPrice } from './plan';
import styles from './plan.module.css';
type Order = { id: string; status: string; qr_code: string | null; qr_image: string | null; expires_at: string; valid_until?: string | null };
export function ProviderCheckout() {
  const [order, setOrder] = useState<Order | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [environment, setEnvironment] = useState('test');
  const [validUntil, setValidUntil] = useState<string | null>(null);
  const inFlight = useRef(false);
  const [days, setDays] = useState<number | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/plano', { signal: controller.signal }).then(async r => { if (!r.ok) throw new Error('PLAN_UNAVAILABLE'); return r.json(); }).then(data => {
      if (data.trialEndsAt) setDays(Math.max(0, Math.ceil((Date.parse(data.trialEndsAt) - Date.now()) / 86400000)));
      setEnvironment(data.environment || 'test');
      setValidUntil(data.validUntil);
      setOrder(data.order || null);
    }).catch(() => { if (!controller.signal.aborted) setError('Não foi possível carregar o plano. Atualize a página.'); });
    return () => controller.abort();
  }, []);
  const generate = useCallback(async (orderId?: string) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true); setError(''); setCopied(false);
    try {
      const response = await fetch('/api/plano/pix', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ orderId }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Não foi possível gerar o Pix.');
      setOrder(data.order);
      if (data.order?.valid_until) setValidUntil(data.order.valid_until);
    } catch (e) { setError(e instanceof Error ? e.message : 'Tente novamente.'); }
    finally { setBusy(false); inFlight.current = false; }
  }, []);
  useEffect(() => {
    if (!order || !['action_required', 'processing'].includes(order.status)) return;
    const timer = setInterval(() => { if (!document.hidden) void generate(order.id); }, 15000);
    return () => clearInterval(timer);
  }, [order, generate]);
  return <>
    <div className="workspace-heading"><h1>Meu plano</h1><p>Acompanhe seu teste grátis e o pagamento anual.</p></div>
    <div className={styles.planGrid}>
      <section className={styles.panel}><h2>{validUntil ? 'Plano anual' : 'Teste grátis'}</h2><p>{validUntil && Date.parse(validUntil) > new Date().getTime() ? `Plano ativo até ${new Date(validUntil).toLocaleDateString('pt-BR')}.` : days === null ? 'Carregando prazo…' : days ? `Restam ${days} dias de teste.` : 'Seu período de teste terminou.'}</p><p>O plano custa {annualPrice} por ano, com renovação manual por Pix.</p></section>
      <section className={styles.panel}><h2>{environment === 'production' ? 'Pagar com Pix' : 'Pix de teste'}</h2>{environment === 'test' ? <p>Simulação de R$ 50,00 exigida pelo Mercado Pago. A aprovação é automática no teste. Nenhum pagamento real é necessário e esta simulação não ativa um plano pago.</p> : <p>Pague {annualPrice} para publicar seu perfil por um ano, sujeito à aprovação da liderança. A ativação acontece após a confirmação do Mercado Pago.</p>}
        {order && <p role="status">{order.status === 'processed' ? (environment === 'test' ? 'Pagamento de teste confirmado.' : 'Pagamento confirmado. Seu plano está ativo.') : order.status === 'action_required' ? 'QR Code gerado. Aguardando o pagamento.' : `Situação: ${order.status === 'creating' ? 'Gerando Pix' : order.status === 'processing' ? 'Processando' : 'Pagamento encerrado'}`}</p>}
        {order && ['action_required','processing'].includes(order.status) && order.qr_image && <img src={`data:image/png;base64,${order.qr_image}`} width={240} height={240} alt="QR Code Pix" style={{ maxWidth: '100%', height: 'auto' }} />}
        {order && ['action_required','processing'].includes(order.status) && order.qr_code && <div className="field"><label htmlFor="pix-code">Pix Copia e Cola</label><textarea id="pix-code" readOnly value={order.qr_code} rows={3} /><button className="button secondary" onClick={async () => { try { await navigator.clipboard.writeText(order.qr_code!); setCopied(true); } catch { setError('Selecione e copie o código acima.'); } }}>{copied ? 'Código copiado' : 'Copiar código'}</button></div>}
        <p><button className="button" disabled={busy || !!(validUntil && Date.parse(validUntil) > new Date().getTime() + 30 * 86400000)} onClick={() => void generate(order && ['creating','action_required','processing'].includes(order.status) ? order.id : undefined)}>{validUntil && Date.parse(validUntil) > new Date().getTime() + 30 * 86400000 ? 'Plano ativo' : busy ? 'Aguarde…' : order && ['creating','action_required','processing'].includes(order.status) ? 'Verificar pagamento' : (environment === 'production' ? 'Gerar Pix de R$ 29,90' : 'Gerar QR Code de teste')}</button></p>
        {error && <p role="alert" style={{ color: 'var(--danger, #a52c22)' }}>{error}</p>}
      </section>
    </div>
  </>;
}
