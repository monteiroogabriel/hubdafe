import { createPix, pixError } from '@/features/provider-plan/payment';
import { sessionClient, technicalClient } from '@/lib/supabase/server';
import { sameOrigin } from '@/lib/security/http';
import { mercadoRequest, paymentConfigured, paymentEnvironment, syncOrder } from '@/features/provider-plan/mercado-pago';

export const runtime = 'nodejs';
export async function POST(request: Request) {
  if (!sameOrigin(request)) return Response.json({ error: 'Origem inválida.' }, { status: 403 });
  const client = await sessionClient();
  const { data: { user } } = await client.auth.getUser();
  if (!user || !user.email_confirmed_at) return Response.json({ error: 'Entre com uma conta confirmada.' }, { status: 401 });
  const { data: enabled } = await client.rpc('account_enabled');
  const { data: roles } = await client.from('user_roles').select('role').eq('user_id', user.id);
  if (!enabled || !roles?.some(r => r.role === 'provider') || roles.some(r => r.role === 'administrator')) return Response.json({ error: 'Administradores têm acesso gratuito. Esta operação é exclusiva para prestadores.' }, { status: 403 });
  if (!paymentConfigured()) return Response.json({ error: 'O Pix ainda precisa ser configurado no servidor.' }, { status: 503 });
  const input = await request.json().catch(() => ({}));
  try {
    const db = technicalClient();
    const environment = paymentEnvironment();
    const { data: pending, error: queryError } = await db.from('plan_pix_orders').select('*').eq('user_id', user.id).eq('environment', environment).in('status', ['creating','action_required','processing']).maybeSingle();
    if (queryError) throw queryError;
    if (pending?.order_id) return Response.json({ order: await syncOrder(pending.id, await mercadoRequest(`/${encodeURIComponent(pending.order_id)}`)) });
    if (input.orderId) {
      const { data: existing } = await db.from('plan_pix_orders').select('*').eq('id', input.orderId).eq('user_id', user.id).eq('environment', environment).maybeSingle();
      if (!existing?.order_id) return Response.json({ error: 'Cobrança não encontrada.' }, { status: 404 });
      return Response.json({ order: await syncOrder(existing.id, await mercadoRequest(`/${encodeURIComponent(existing.order_id)}`)) });
    }
    const { data: local, error: reserveError } = await db.rpc('reserve_pix_order', { p_user: user.id, p_environment: environment });
    if (reserveError || !local) return Response.json({ error: reserveError?.message.includes('PLAN_ACTIVE') ? 'Seu plano já está ativo. A renovação fica disponível nos últimos 30 dias.' : 'Aguarde alguns minutos antes de gerar outra cobrança.' }, { status: 409 });
    return Response.json({ order: await createPix(local, user.email!) });
  } catch (error) {
    return Response.json({ error: pixError(error) }, { status: 502 });
  }
}
