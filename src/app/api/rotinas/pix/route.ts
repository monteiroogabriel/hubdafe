import { timingSafeEqual } from 'node:crypto';
import { technicalClient } from '@/lib/supabase/server';
import { reportFailure } from '@/lib/security/monitoring';
import { paymentConfigured, paymentEnvironment, type LocalPix } from '@/features/provider-plan/mercado-pago';
import { refreshPix } from '@/features/provider-plan/payment';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return new Response(null, { status: 503 });
  const expected = Buffer.from(`Bearer ${secret}`);
  const actual = Buffer.from(request.headers.get('authorization') || '');
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return new Response(null, { status: 401 });
  if (!paymentConfigured()) return new Response(null, { status: 503 });

  try {
    const { data, error } = await technicalClient().rpc('take_pix_reconciliation', { p_environment: paymentEnvironment() });
    if (error) throw error;
    const orders = (data || []) as LocalPix[];
    let failures = 0;
    for (let offset = 0; offset < orders.length; offset += 12) {
      const results = await Promise.allSettled(orders.slice(offset, offset + 12).map(async order => {
        const updated = await refreshPix(order);
        if (['creating', 'created', 'action_required', 'processing'].includes(updated.status)
          && Date.parse(order.expires_at) <= Date.now()) {
          throw new Error('PIX_EXPIRED_RESERVATION_STILL_OPEN');
        }
      }));
      results.forEach((result, index) => {
        if (result.status === 'rejected') {
          failures++;
          console.error('[pix] Reconciliation failed', { id: orders[offset + index].id, merchant: orders[offset + index].merchant_key });
        }
      });
    }
    if (failures) reportFailure('PIX_RECONCILIATION_ORDERS_FAILED');
    return Response.json({ scanned: orders.length, failures }, { status: failures ? 503 : 200 });
  } catch {
    reportFailure('PIX_RECONCILIATION_BATCH_FAILED');
    return new Response(null, { status: 503 });
  }
}
