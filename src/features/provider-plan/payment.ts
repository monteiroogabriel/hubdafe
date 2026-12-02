import 'server-only';
import { z } from 'zod';
import { technicalClient } from '@/lib/supabase/server';
import {
  mercadoJson, mercadoRequest, merchantAccounts, merchantFor,
  syncOrder, MercadoPagoError, type LocalPix, type Merchant,
} from './mercado-pago';

export async function createPix(local: LocalPix, email: string, deviceId?: string) {
  if (local.order_id || Date.parse(local.expires_at) <= Date.now()
    || local.merchant_key !== merchantAccounts()?.active.key) return refreshPix(local);
  const merchant = merchantFor(local.merchant_key);
  const amount = Number(local.amount).toFixed(2);
  try {
    const order = await mercadoRequest('', {
      method: 'POST',
      headers: { 'X-Idempotency-Key': local.id, ...(deviceId ? { 'X-meli-session-id': deviceId } : {}) },
      body: JSON.stringify({
        type: 'online', processing_mode: 'automatic', external_reference: local.id, total_amount: amount,
        description: 'HUB da Fé — plano anual',
        items: [{ title: 'Plano anual HUB da Fé', description: 'Um ano de divulgação do perfil profissional', unit_price: amount, quantity: 1, external_code: 'hub-annual-plan' }],
        payer: local.environment === 'test' ? { email: 'test_payer@example.com', first_name: 'APRO' } : { email },
        transactions: { payments: [{ amount, payment_method: { id: 'pix', type: 'bank_transfer' } }] },
      }),
    }, merchant);
    return await syncOrder(local.id, order, merchant);
  } catch (error) {
    // Definitive creation rejections allow a fresh reservation. Ambiguous failures keep the same reference.
    if (error instanceof MercadoPagoError && [400, 402, 422].includes(error.status)) {
      const { error: saveError } = await technicalClient().from('plan_pix_orders')
        .update({ status: 'failed', status_detail: error.code })
        .eq('id', local.id).eq('status', 'creating').is('order_id', null);
      if (saveError) console.error('[pix] Could not close rejected reservation', { id: local.id });
    }
    throw error;
  }
}

async function findPix(local: LocalPix, merchant: Merchant) {
  const created = Date.parse(local.created_at);
  const expires = Date.parse(local.expires_at);
  const filters = new URLSearchParams({
    begin_date: new Date(created - 60_000).toISOString(),
    end_date: new Date(Math.min(Date.now(), expires + 60 * 60_000)).toISOString(),
    external_reference: local.id,
    type: 'online',
  });
  const result = z.object({ data: z.array(z.object({ id: z.string() })) })
    .parse(await mercadoJson(`?${filters}`, merchant));
  if (result.data.length > 1) throw new Error('PIX_DUPLICATE_REMOTE_ORDERS');
  const id = result.data[0]?.id;
  if (!id) return null;
  return mercadoRequest(`/${encodeURIComponent(id)}`, undefined, merchant);
}

export async function refreshPix(local: LocalPix) {
  const merchant = merchantFor(local.merchant_key);
  const expired = Date.parse(local.expires_at) <= Date.now();
  const order = local.order_id
    ? await mercadoRequest(`/${encodeURIComponent(local.order_id)}`, undefined, merchant)
    : await findPix(local, merchant);
  if (!order) {
    // An empty search may be delayed. Keep the reservation until it is reconciled or reviewed.
    if (expired) throw new Error('PIX_CREATION_REQUIRES_RECONCILIATION');
    return local;
  }
  const saved = await syncOrder(local.id, order, merchant);
  if (!expired || !['created', 'action_required'].includes(saved.status)) return saved;

  const path = `/${encodeURIComponent(order.id)}`;
  try {
    const canceled = await mercadoRequest(`${path}/cancel`, {
      method: 'POST', headers: { 'X-Idempotency-Key': `cancel-${local.id}` },
    }, merchant);
    return await syncOrder(local.id, canceled, merchant);
  } catch (error) {
    // A payment may have settled while cancellation was requested. A fresh query is authoritative.
    if (!(error instanceof MercadoPagoError) || ![400, 409].includes(error.status)) throw error;
    return syncOrder(local.id, await mercadoRequest(path, undefined, merchant), merchant);
  }
}

export function canReplacePix(order: { status: string }) {
  return ['canceled', 'expired', 'failed'].includes(order.status);
}

export function pixError(error: unknown) {
  if (error instanceof MercadoPagoError && error.code === 'high_risk') return riskRetryMessage;
  if (error instanceof Error && error.message === 'PIX_CREATION_REQUIRES_RECONCILIATION') {
    return 'Ainda estamos verificando o Pix anterior. Se o problema persistir, entre em contato com o HUB.';
  }
  return error instanceof MercadoPagoError && error.status === 402
    ? 'O Mercado Pago não conseguiu gerar o Pix. Tente novamente em alguns minutos. Nenhum pagamento foi realizado.'
    : 'Não foi possível gerar ou consultar o Pix agora. Tente novamente em alguns minutos.';
}

export function riskRetrySeconds(order: { status_detail?: string | null; updated_at?: string | null } | null) {
  if (order?.status_detail !== 'high_risk' || !order.updated_at) return 0;
  return Math.max(0, Math.ceil((Date.parse(order.updated_at) + 5 * 60000 - Date.now()) / 1000));
}
export const riskRetryMessage = 'O Mercado Pago não autorizou esta tentativa. Aguarde alguns minutos antes de tentar novamente. Se persistir, procure o suporte do Mercado Pago.';

export function pixDeviceId(value: unknown): string | undefined {
  return typeof value === 'string' && /^[a-zA-Z0-9_-]{10,256}$/.test(value) ? value : undefined;
}
