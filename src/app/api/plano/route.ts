import { sessionClient } from '@/lib/supabase/server';
import { paymentConfigured, paymentEnvironment } from '@/features/provider-plan/mercado-pago';
export async function GET() {
  const client = await sessionClient();
  const { data: { user } } = await client.auth.getUser();
  if (!user) return Response.json({ error: 'Entre na sua conta.' }, { status: 401 });
  const { data: roles } = await client.from('user_roles').select('role').eq('user_id', user.id);
  const { data: orders } = await client.from('plan_pix_orders').select('id,status,qr_code,qr_image,expires_at,valid_until').eq('user_id', user.id).eq('environment', paymentEnvironment()).order('created_at', { ascending: false }).limit(1);
  const { data: paid } = await client.from('plan_pix_orders').select('valid_until').eq('user_id', user.id).eq('environment', 'production').eq('status', 'processed').eq('status_detail', 'accredited').order('valid_until', { ascending: false }).limit(1);
  return Response.json({ validUntil: paid?.[0]?.valid_until || null, configured: paymentConfigured(), environment: paymentEnvironment(), administrator: roles?.some(r => r.role === 'administrator'), trialEndsAt: new Date(Date.parse(user.created_at) + 7 * 86400000).toISOString(), order: orders?.[0] || null }, { headers: { 'Cache-Control': 'no-store' } });
}
