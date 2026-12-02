import { WebhookSignatureValidator } from 'mercadopago';
import { z } from 'zod';
import { technicalClient } from '@/lib/supabase/server';
import { mercadoRequest, merchantAccounts, paymentEnvironment, syncOrder } from '@/features/provider-plan/mercado-pago';

export const runtime = 'nodejs';
export async function POST(request: Request) {
  const configured = merchantAccounts();
  if (!configured) return new Response(null, { status: 503 });
  const id = new URL(request.url).searchParams.get('data.id');
  if (!id || !/^ORD[a-z0-9]+$/i.test(id)) return new Response(null, { status: 400 });

  const merchant = configured.accounts.find(({ webhookSecret }) => {
    if (!webhookSecret) return false;
    try {
      WebhookSignatureValidator.validate({
        xSignature: request.headers.get('x-signature') || '',
        xRequestId: request.headers.get('x-request-id') || '',
        dataId: id,
        secret: webhookSecret,
      });
      return true;
    } catch { return false; }
  });
  if (!merchant) return new Response(null, { status: 401 });

  try {
    const order = await mercadoRequest(`/${encodeURIComponent(id)}`, undefined, merchant);
    if (order.id !== id || !z.uuid().safeParse(order.external_reference).success) return new Response(null, { status: 200 });
    const { data: local, error } = await technicalClient().from('plan_pix_orders').select('id,merchant_key')
      .eq('id', order.external_reference).eq('environment', paymentEnvironment()).maybeSingle();
    if (error) throw error;
    if (!local) return new Response(null, { status: 200 });
    if (local.merchant_key !== merchant.key) {
      console.error('[pix] Webhook receiver does not match local order', { id: local.id });
      return new Response(null, { status: 409 });
    }
    await syncOrder(local.id, order, merchant);
    return new Response(null, { status: 200 });
  } catch {
    return new Response(null, { status: 503 });
  }
}
