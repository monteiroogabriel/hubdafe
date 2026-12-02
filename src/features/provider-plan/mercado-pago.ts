import 'server-only';
import QRCode from 'qrcode';
import { z } from 'zod';
import { technicalClient } from '@/lib/supabase/server';

const pixPayment = z.object({
  payment_method: z.object({ id: z.string(), qr_code: z.string().optional(), qr_code_base64: z.string().optional() }).optional(),
});
export const pixOrderSchema = z.object({
  id: z.string().regex(/^ORD[a-z0-9]+$/i),
  status: z.string(),
  status_detail: z.string(),
  total_amount: z.union([z.string(), z.number()]),
  currency: z.string().optional(),
  external_reference: z.string(),
  last_updated_date: z.string().refine(value => Number.isFinite(Date.parse(value))),
  total_paid_amount: z.union([z.string(), z.number()]).optional(),
  transactions: z.object({ payments: z.array(pixPayment).optional() }).optional(),
});
export type PixOrder = z.infer<typeof pixOrderSchema>;

const keyFormat = /^[a-z0-9][a-z0-9_-]{0,39}$/;
const tokenFormat = /^(APP_USR|TEST)-\d{10,}-\S+$/;
const merchantSchema = z.object({
  key: z.string().regex(keyFormat),
  accessToken: z.string().regex(tokenFormat),
  webhookSecret: z.string().min(1),
});
export type Merchant = { key: string; accessToken: string; webhookSecret?: string };

export function paymentEnvironment() {
  return process.env.MERCADO_PAGO_ENVIRONMENT === 'production' ? 'production' : 'test';
}

export function merchantAccounts() {
  const active = {
    key: process.env.MERCADO_PAGO_ACCOUNT || 'legacy',
    accessToken: process.env.MERCADO_PAGO_ACCESS_TOKEN || '',
    webhookSecret: process.env.MERCADO_PAGO_WEBHOOK_SECRET,
  };
  if (!['test', 'production'].includes(process.env.MERCADO_PAGO_ENVIRONMENT || '')
    || !keyFormat.test(active.key) || !tokenFormat.test(active.accessToken)
    || !process.env.SUPABASE_SECRET_KEY || (paymentEnvironment() === 'production' && !active.webhookSecret)) return null;

  try {
    const previous = z.array(merchantSchema).max(5).parse(JSON.parse(process.env.MERCADO_PAGO_PREVIOUS_ACCOUNTS || '[]'));
    const accounts: Merchant[] = [active, ...previous];
    if (new Set(accounts.map(account => account.key)).size !== accounts.length
      || new Set(accounts.map(account => account.accessToken)).size !== accounts.length
      || new Set(accounts.flatMap(account => account.webhookSecret ? [account.webhookSecret] : [])).size
        !== accounts.filter(account => account.webhookSecret).length) return null;
    return { active, accounts };
  } catch {
    return null;
  }
}

export function paymentConfigured() {
  return merchantAccounts() !== null;
}

export function merchantFor(key: string) {
  const merchant = merchantAccounts()?.accounts.find(account => account.key === key);
  if (!merchant) throw new Error('PIX_MERCHANT_NOT_CONFIGURED');
  return merchant;
}

export class MercadoPagoError extends Error {
  constructor(public status: number, public code: string) { super('PIX_PROVIDER_ERROR'); }
}

export async function mercadoRequest(path: string, init?: RequestInit, merchant: Merchant | undefined = merchantAccounts()?.active): Promise<PixOrder> {
  if (!merchant) throw new Error('PIX_NOT_CONFIGURED');
  return pixOrderSchema.parse(await mercadoJson(path, merchant, init));
}

export async function mercadoJson(path: string, merchant: Merchant, init?: RequestInit): Promise<unknown> {
  const headers = new Headers(init?.headers);
  headers.set('Authorization', `Bearer ${merchant.accessToken}`);
  headers.set('Content-Type', 'application/json');
  const response = await fetch(`https://api.mercadopago.com/v1/orders${path}`, {
    ...init, headers, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    const detail = payload.errors?.[0]?.details?.[0];
    const rawCode = typeof detail === 'string' ? detail.split(':').at(-1)?.trim() : payload.errors?.[0]?.code;
    const code = typeof rawCode === 'string' && /^[a-z0-9_-]{1,60}$/i.test(rawCode) ? rawCode : 'unknown';
    console.error('Mercado Pago request failed', { status: response.status, code, requestId: response.headers.get('x-request-id') });
    throw new MercadoPagoError(response.status, code);
  }
  return response.json();
}

export const pendingPixStatuses = ['creating', 'created', 'action_required', 'processing'];
const terminalStatuses = ['processed', 'refunded', 'charged_back', 'canceled', 'expired', 'failed'];

export type LocalPix = {
  id: string;
  order_id: string | null;
  merchant_key: string;
  environment: string;
  amount: number;
  status: string;
  expires_at: string;
  created_at: string;
  status_detail?: string | null;
};

export function publicPixOrder(order: Record<string, unknown>) {
  const fresh = typeof order.expires_at === 'string' && Date.parse(order.expires_at) > Date.now();
  return {
    id: order.id, status: order.status, status_detail: order.status_detail,
    qr_code: fresh ? order.qr_code : null, qr_image: fresh ? order.qr_image : null,
    expires_at: order.expires_at, valid_until: order.valid_until,
  };
}

export async function syncOrder(localId: string, order: PixOrder, merchant: Merchant) {
  const db = technicalClient();
  const { data: local, error } = await db.from('plan_pix_orders').select('*').eq('id', localId).single();
  if (error || !local || local.merchant_key !== merchant.key || local.environment !== paymentEnvironment()
    || order.external_reference !== local.id || (local.order_id && local.order_id !== order.id)
    || (order.currency && order.currency !== 'BRL') || Number(order.total_amount) !== Number(local.amount)) {
    throw new Error('PIX_ORDER_MISMATCH');
  }

  const payment = order.transactions?.payments?.[0]?.payment_method;
  const paid = order.status === 'processed' && order.status_detail === 'accredited';
  if ((payment && payment.id !== 'pix') || (paid && payment?.id !== 'pix')) throw new Error('PIX_ORDER_MISMATCH');
  if (paid && Number(order.total_paid_amount) !== Number(local.amount)) throw new Error('PIX_AMOUNT_MISMATCH');

  const knownStatus = order.status === 'processed'
    ? paid || order.status_detail === 'partially_refunded'
    : pendingPixStatuses.includes(order.status) || terminalStatuses.includes(order.status);
  const status = knownStatus ? order.status : 'processing';
  const displayQr = !local.detached_at && pendingPixStatuses.includes(status);
  const qr = displayQr ? payment?.qr_code || null : null;
  const image = displayQr ? payment?.qr_code_base64 || (qr && qr !== local.qr_code
    ? (await QRCode.toDataURL(qr)).split(',')[1] : local.qr_image) : null;
  const { data, error: saveError } = await db.rpc('record_pix_status', {
    p_id: local.id, p_status: status, p_detail: order.status_detail,
    p_updated: order.last_updated_date, p_order: order.id,
    p_qr: qr, p_image: image, p_merchant: merchant.key,
  });
  if (saveError) throw new Error('PIX_SAVE_FAILED');
  return data;
}
