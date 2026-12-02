import { z } from 'zod';
import { canReplacePix, createPix, pixDeviceId, pixError, refreshPix, riskRetryMessage, riskRetrySeconds } from '@/features/provider-plan/payment';
import { sessionClient, technicalClient } from '@/lib/supabase/server';
import { sameOrigin } from '@/lib/security/http';
import { merchantAccounts, paymentEnvironment, publicPixOrder } from '@/features/provider-plan/mercado-pago';

export const runtime = 'nodejs';
const requestSchema = z.object({ orderId: z.uuid().optional(), deviceId: z.unknown().optional() });

export async function POST(request: Request) {
  if (!sameOrigin(request)) return Response.json({ error: 'Origem inválida.' }, { status: 403 });
  const client = await sessionClient();
  const { data: { user } } = await client.auth.getUser();
  if (!user || !user.email_confirmed_at || !user.email) return Response.json({ error: 'Entre com uma conta confirmada.' }, { status: 401 });
  const { data: enabled } = await client.rpc('account_enabled');
  const { data: roles } = await client.from('user_roles').select('role').eq('user_id', user.id);
  if (!enabled || !roles?.some(r => r.role === 'provider') || roles.some(r => r.role === 'administrator')) {
    return Response.json({ error: 'Esta operação é exclusiva para prestadores com conta ativa. Administradores têm acesso gratuito.' }, { status: 403 });
  }

  const merchants = merchantAccounts();
  if (!merchants) return Response.json({ error: 'O Pix ainda precisa ser configurado no servidor.' }, { status: 503 });
  const input = requestSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) return Response.json({ error: 'Dados da cobrança inválidos.' }, { status: 400 });

  try {
    const db = technicalClient();
    const environment = paymentEnvironment();
    const email = user.email;
    if (input.data.orderId) {
      const { data: order, error } = await db.from('plan_pix_orders').select('*').eq('id', input.data.orderId)
        .eq('user_id', user.id).eq('environment', environment).maybeSingle();
      if (error) throw error;
      if (!order) return Response.json({ error: 'Cobrança não encontrada.' }, { status: 404 });
      const fresh = Date.now() - Date.parse(order.updated_at) < 10_000 ? order : await refreshPix(order);
      return Response.json({ order: publicPixOrder(fresh) });
    }

    const { data: recent, error } = await db.from('plan_pix_orders').select('status_detail,updated_at')
      .eq('user_id', user.id).eq('environment', environment).order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (error) throw error;
    const retrySeconds = riskRetrySeconds(recent);
    if (retrySeconds) return Response.json({ error: riskRetryMessage }, { status: 429, headers: { 'Retry-After': String(retrySeconds) } });

    const reserve = () => db.rpc('reserve_pix_order', { p_user: user.id, p_environment: environment, p_merchant: merchants.active.key });
    const first = await reserve();
    if (first.error || !first.data) return reservationError(first.error?.message);
    const device = pixDeviceId(input.data.deviceId);
    const existing = !!first.data.order_id || Date.parse(first.data.expires_at) <= Date.now();
    const order = await createPix(first.data, email, device);
    if (!existing || !canReplacePix(order)) return Response.json({ order: publicPixOrder(order) });

    const replacement = await reserve();
    if (replacement.error || !replacement.data) return reservationError(replacement.error?.message);
    return Response.json({ order: publicPixOrder(await createPix(replacement.data, email, device)) });
  } catch (error) {
    return Response.json({ error: pixError(error) }, { status: 502 });
  }
}

function reservationError(message?: string) {
  if (message?.includes('BILLING_DISABLED')) return Response.json({ error: 'O pagamento está temporariamente indisponível.' }, { status: 503 });
  return Response.json({
    error: message?.includes('PLAN_ACTIVE') ? 'Seu plano já está ativo. A renovação fica disponível nos últimos 30 dias.' : 'Aguarde alguns minutos antes de gerar outra cobrança.',
  }, { status: 409 });
}
