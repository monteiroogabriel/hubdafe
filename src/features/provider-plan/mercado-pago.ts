import 'server-only';
import QRCode from 'qrcode';
import { technicalClient } from '@/lib/supabase/server';

export type PixOrder = {
  id: string; status: string; total_amount: string; external_reference: string; status_detail: string; last_updated_date: string; total_paid_amount?: string;
  transactions?: { payments?: { status: string; payment_method: { id: string; qr_code?: string; qr_code_base64?: string } }[] };
};
export function paymentEnvironment() { return process.env.MERCADO_PAGO_ENVIRONMENT === 'production' ? 'production' : 'test'; }
export function paymentConfigured() {
  return ['test', 'production'].includes(process.env.MERCADO_PAGO_ENVIRONMENT || '') && /^(APP_USR|TEST)-\d{10,}-/.test(process.env.MERCADO_PAGO_ACCESS_TOKEN || '') && !!process.env.SUPABASE_SECRET_KEY && (paymentEnvironment() === 'test' || !!process.env.MERCADO_PAGO_WEBHOOK_SECRET);
}
export class MercadoPagoError extends Error {
  constructor(public status: number, public code: string) { super('PIX_PROVIDER_ERROR'); }
}
export async function mercadoRequest(path: string, init?: RequestInit): Promise<PixOrder> {
  if (!paymentConfigured()) throw new Error('PIX_NOT_CONFIGURED');
  const response = await fetch(`https://api.mercadopago.com/v1/orders${path}`, {
    ...init, cache: 'no-store', signal: AbortSignal.timeout(20000),
    headers: { Authorization: `Bearer ${process.env.MERCADO_PAGO_ACCESS_TOKEN}`, 'Content-Type': 'application/json', ...init?.headers },
  });
  if (!response.ok) {
    // Never log provider payloads or credentials.
    const payload = await response.json().catch(() => ({}));
    const detail = payload.errors?.[0]?.details?.[0];
    const code = typeof detail === 'string' ? detail.split(':').at(-1)?.trim() || 'unknown' : String(payload.errors?.[0]?.code || 'unknown');
    console.error('Mercado Pago request failed', { status: response.status, code, requestId: response.headers.get('x-request-id') });
    throw new MercadoPagoError(response.status, code);
  }
  return response.json();
}
export async function syncOrder(localId: string, order: PixOrder) {
  const db = technicalClient();
  const { data: local, error } = await db.from('plan_pix_orders').select('*').eq('id', localId).single();
  if (error || !local || local.environment !== paymentEnvironment() || order.external_reference !== local.id || Number(order.total_amount) !== Number(local.amount)) throw new Error('PIX_ORDER_MISMATCH');
  const payment = order.transactions?.payments?.[0];
  if (payment?.payment_method.id !== 'pix') throw new Error('PIX_ORDER_MISMATCH');
  if (order.status === 'processed' && order.status_detail === 'accredited' && Number(order.total_paid_amount) !== Number(local.amount)) throw new Error('PIX_AMOUNT_MISMATCH');
  const image = payment.payment_method.qr_code_base64 || local.qr_image || (payment.payment_method.qr_code ? (await QRCode.toDataURL(payment.payment_method.qr_code)).split(',')[1] : null);
  const { data, error: saveError } = await db.rpc('record_pix_status', {
    p_id: local.id, p_status: order.status, p_detail: order.status_detail,
    p_updated: order.last_updated_date || new Date().toISOString(), p_order: order.id,
    p_qr: payment.payment_method.qr_code || null, p_image: image,
  });
  if (saveError) throw new Error('PIX_SAVE_FAILED');
  return data;
}
