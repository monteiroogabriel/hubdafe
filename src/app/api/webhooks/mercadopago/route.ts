import { WebhookSignatureValidator } from 'mercadopago';
import { technicalClient } from '@/lib/supabase/server';
import { mercadoRequest, paymentEnvironment, syncOrder } from '@/features/provider-plan/mercado-pago';
export const runtime = 'nodejs';
export async function POST(request: Request) {
  const secret = process.env.MERCADO_PAGO_WEBHOOK_SECRET;
  if (!secret) return new Response(null, { status: 503 });
  const url = new URL(request.url);
  const id = url.searchParams.get('data.id');
  if (!id || !/^ORD[a-z0-9]+$/i.test(id)) return new Response(null, { status: 400 });
  try {
    WebhookSignatureValidator.validate({ xSignature: request.headers.get('x-signature') || '', xRequestId: request.headers.get('x-request-id') || '', dataId: id, secret });
  } catch { return new Response(null, { status: 401 }); }
  try {
    const db = technicalClient();
    const { data: local, error } = await db.from('plan_pix_orders').select('id').eq('order_id', id).eq('environment', paymentEnvironment()).maybeSingle();
    if (error) throw error;
    const order = await mercadoRequest(`/${encodeURIComponent(id)}`);
    const localId = local?.id || order.external_reference;
    if (localId && /^[a-f0-9-]{36}$/i.test(localId)) await syncOrder(localId, order);
    return new Response(null, { status: 200 });
  } catch { return new Response(null, { status: 503 }); }
}
