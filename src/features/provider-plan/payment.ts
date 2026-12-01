import 'server-only';
import { technicalClient } from '@/lib/supabase/server';
import { mercadoRequest, paymentEnvironment, syncOrder, MercadoPagoError } from './mercado-pago';
export async function createPix(local: { id: string; order_id: string | null; environment: string; amount: number }, email: string, deviceId?: string) {
  if (local.order_id) return syncOrder(local.id, await mercadoRequest(`/${encodeURIComponent(local.order_id)}`));
  const amount = Number(local.amount).toFixed(2);
  try {
    const order = await mercadoRequest('', { method: 'POST', headers: { 'X-Idempotency-Key': local.id, ...(deviceId ? { 'X-meli-session-id': deviceId } : {}) }, body: JSON.stringify({
      type: 'online', processing_mode: 'automatic', external_reference: local.id, total_amount: amount,
      description: 'HUB da Fé — plano anual',
      items: [{ title: 'Plano anual HUB da Fé', description: 'Um ano de divulgação do perfil profissional', unit_price: amount, quantity: 1, external_code: 'hub-annual-plan' }],
      payer: paymentEnvironment() === 'test' ? { email: 'test_payer@example.com', first_name: 'APRO' } : { email },
      transactions: { payments: [{ amount, payment_method: { id: 'pix', type: 'bank_transfer' } }] },
    }) });
    return await syncOrder(local.id, order);
  } catch (error) {
    // A definitive provider rejection is safe to retry with a NEW reservation.
    // Timeouts/5xx retain the original idempotency key for safe recovery.
    if (error instanceof MercadoPagoError && [400, 402, 422].includes(error.status)) {
      await technicalClient().from('plan_pix_orders').update({ status: 'failed', status_detail: error.code }).eq('id', local.id).eq('status', 'creating').is('order_id', null);
    }
    throw error;
  }
}
export function pixError(error: unknown) {
  if(error instanceof MercadoPagoError&&error.code==='high_risk')return riskRetryMessage;
  return error instanceof MercadoPagoError && error.status === 402
    ? 'O Mercado Pago não conseguiu gerar o Pix. Tente novamente em alguns minutos. Nenhum pagamento foi realizado.'
    : 'Não foi possível gerar ou consultar o Pix agora. Tente novamente em alguns minutos.';
}

export function riskRetrySeconds(order:{status_detail?:string|null;updated_at?:string|null}|null) {
 if(order?.status_detail!=='high_risk'||!order.updated_at)return 0;
 return Math.max(0,Math.ceil((Date.parse(order.updated_at)+5*60000-Date.now())/1000));
}
export const riskRetryMessage='O Mercado Pago não autorizou esta tentativa. Aguarde alguns minutos antes de tentar novamente. Se persistir, procure o suporte do Mercado Pago.';

export function pixDeviceId(value: unknown): string | undefined {
  return typeof value === 'string' && /^[a-zA-Z0-9_-]{10,256}$/.test(value) ? value : undefined;
}
