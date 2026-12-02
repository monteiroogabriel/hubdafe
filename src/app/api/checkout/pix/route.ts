import { createHash, createHmac, randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { z } from 'zod';
import { technicalClient } from '@/lib/supabase/server';
import { sameOrigin } from '@/lib/security/http';
import { canReplacePix, createPix, pixDeviceId, pixError, refreshPix, riskRetryMessage, riskRetrySeconds } from '@/features/provider-plan/payment';
import { merchantAccounts, paymentConfigured, paymentEnvironment, publicPixOrder } from '@/features/provider-plan/mercado-pago';

export const runtime = 'nodejs';
const cookieName = 'hub_pix_checkout';
const hash = (token: string) => createHash('sha256').update(token).digest('hex');
const validToken = (token: string | undefined): token is string => !!token && /^[a-f0-9]{64}$/.test(token);
const checkoutInput = z.object({
  action: z.enum(['create', 'status']).optional(),
  email: z.unknown().optional(),
  deviceId: z.unknown().optional(),
});
const privateHeaders = { 'Cache-Control': 'private, no-store' };

async function currentOrder() {
  const token = (await cookies()).get(cookieName)?.value;
  if (!validToken(token)) return null;
  const { data, error } = await technicalClient().from('plan_pix_orders').select('*')
    .eq('guest_token_hash', hash(token)).eq('environment', paymentEnvironment())
    .order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (error) throw error;
  return data;
}

export async function GET() {
  if (!paymentConfigured()) return Response.json({ error: 'O pagamento está temporariamente indisponível.' }, { status: 503 });
  try {
    const order = await currentOrder();
    return Response.json({ order: order ? publicPixOrder(order) : null, environment: paymentEnvironment() }, { headers: privateHeaders });
  } catch {
    return Response.json({ error: 'Não foi possível consultar o pagamento.' }, { status: 503 });
  }
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return Response.json({ error: 'Origem inválida.' }, { status: 403 });
  const merchants = merchantAccounts();
  if (!merchants) return Response.json({ error: 'O pagamento está temporariamente indisponível.' }, { status: 503 });
  const input = checkoutInput.safeParse(await request.json().catch(() => null));
  if (!input.success) return Response.json({ error: 'Dados da cobrança inválidos.' }, { status: 400 });

  try {
    const existing = await currentOrder();
    if (input.data.action === 'status') {
      if (!existing) return Response.json({ error: 'Cobrança não encontrada neste navegador.' }, { status: 404 });
      const fresh = Date.now() - Date.parse(existing.updated_at) < 10_000 ? existing : await refreshPix(existing);
      return Response.json({ order: publicPixOrder(fresh) }, { headers: privateHeaders });
    }
    const retrySeconds = riskRetrySeconds(existing);
    if (retrySeconds) return Response.json({ error: riskRetryMessage }, { status: 429, headers: { 'Retry-After': String(retrySeconds) } });

    const email = z.email().max(254).safeParse(typeof input.data.email === 'string' ? input.data.email.trim().toLowerCase() : '');
    if (!email.success) return Response.json({ error: 'Informe um e-mail válido para vincular seu plano.', field: 'email' }, { status: 400 });
    const jar = await cookies();
    const cookie = jar.get(cookieName)?.value;
    const token = validToken(cookie) ? cookie : randomBytes(32).toString('hex');
    jar.set(cookieName, token, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: 30 * 86400 });

    const ip = (request.headers.get('x-vercel-forwarded-for') || 'local').split(',')[0].trim();
    const clientHash = createHmac('sha256', process.env.ABUSE_HMAC_SECRET || process.env.SUPABASE_SECRET_KEY!).update(ip).digest('hex');
    const reserve = () => technicalClient().rpc('reserve_guest_pix', {
      p_email: email.data, p_token: hash(token), p_client: clientHash,
      p_environment: paymentEnvironment(), p_merchant: merchants.active.key,
    });
    const first = await reserve();
    if (first.error || !first.data) return reservationError(first.error?.message);
    const local = first.data;
    const device = pixDeviceId(input.data.deviceId);
    if (local.status === 'processed') return Response.json({ order: publicPixOrder(local) }, { headers: privateHeaders });

    const order = await createPix(local, email.data, device);
    const hadOrder = !!local.order_id || Date.parse(local.expires_at) <= Date.now();
    if (!hadOrder || !canReplacePix(order)) return Response.json({ order: publicPixOrder(order) }, { headers: privateHeaders });

    const replacement = await reserve();
    if (replacement.error || !replacement.data) return reservationError(replacement.error?.message);
    return Response.json({ order: publicPixOrder(await createPix(replacement.data, email.data, device)) }, { headers: privateHeaders });
  } catch (error) {
    return Response.json({ error: pixError(error) }, { status: 502 });
  }
}

function reservationError(message?: string) {
  if (message?.includes('BILLING_DISABLED')) return Response.json({ error: 'O pagamento está temporariamente indisponível.' }, { status: 503 });
  return Response.json({
    error: message?.includes('CHECKOUT_EMAIL_LOCKED')
      ? 'Já existe um Pix vinculado a outro e-mail neste navegador. Conclua esse pagamento ou aguarde a expiração.'
      : 'Aguarde alguns minutos antes de gerar outra cobrança.',
  }, { status: 409 });
}
