import { pixDeviceId, createPix, pixError, riskRetryMessage, riskRetrySeconds } from '@/features/provider-plan/payment';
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
    if (input.orderId) {
      const { data: existing } = await db.from('plan_pix_orders').select('*').eq('id', input.orderId).eq('user_id', user.id).eq('environment', environment).maybeSingle();
      if (!existing?.order_id) return Response.json({ error: 'Cobrança não encontrada.' }, { status: 404 });
      return Response.json({ order: await syncOrder(existing.id, await mercadoRequest(`/${encodeURIComponent(existing.order_id)}`)) });
    }
    const {data:paid} = await db.from('plan_pix_orders').select('valid_until').eq('user_id',user.id).eq('environment','production').eq('status','processed').eq('status_detail','accredited').order('valid_until',{ascending:false}).limit(1).maybeSingle();
    if(paid?.valid_until && Date.parse(paid.valid_until)>Date.now()+30*86400000)return Response.json({error:'Seu plano já está ativo. A renovação fica disponível nos últimos 30 dias.'},{status:409});
    const {data:recent} = await db.from('plan_pix_orders').select('status_detail,updated_at').eq('user_id',user.id).eq('environment',environment).order('created_at',{ascending:false}).limit(1).maybeSingle();
    const retrySeconds=riskRetrySeconds(recent);
    if(retrySeconds)return Response.json({error:riskRetryMessage},{status:429,headers:{'Retry-After':String(retrySeconds)}});
    const { data: pending, error: queryError } = await db.from('plan_pix_orders').select('*').eq('user_id', user.id).eq('environment', environment).in('status', ['creating','action_required','processing']).maybeSingle();
    if (queryError) throw queryError;
    if (pending?.order_id) return Response.json({ order: await syncOrder(pending.id, await mercadoRequest(`/${encodeURIComponent(pending.order_id)}`)) });
    const { data: local, error: reserveError } = await db.rpc('reserve_pix_order', { p_user: user.id, p_environment: environment });
    if (reserveError || !local) return Response.json({ error: reserveError?.message.includes('PLAN_ACTIVE') ? 'Seu plano já está ativo. A renovação fica disponível nos últimos 30 dias.' : 'Aguarde alguns minutos antes de gerar outra cobrança.' }, { status: 409 });
    return Response.json({ order: await createPix(local, user.email!, pixDeviceId(input.deviceId)) });
  } catch (error) {
    return Response.json({ error: pixError(error) }, { status: 502 });
  }
}
