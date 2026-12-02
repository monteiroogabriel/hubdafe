import { sessionClient } from '@/lib/supabase/server';
import { paymentConfigured, paymentEnvironment } from '@/features/provider-plan/mercado-pago';
import { trialEndsAt } from '@/features/provider-plan/plan';
export async function GET() {
 const client=await sessionClient();
 const {data:{user}}=await client.auth.getUser();
 if(!user)return Response.json({error:'Entre na sua conta.'},{status:401});
 const [enabled,roles,orders,paid,history]=await Promise.all([
  client.rpc('account_enabled'),
  client.from('user_roles').select('role').eq('user_id',user.id),
  client.from('plan_pix_orders').select('id,status,status_detail,qr_code,qr_image,expires_at,valid_until').eq('user_id',user.id).eq('environment',paymentEnvironment()).order('created_at',{ascending:false}).limit(1),
  client.from('plan_pix_orders').select('valid_until').eq('user_id',user.id).eq('environment','production').eq('status','processed').eq('status_detail','accredited').order('valid_until',{ascending:false}).limit(1),
  client.from('plan_pix_orders').select('id,status,status_detail,amount,paid_at,created_at').eq('user_id',user.id).eq('environment',paymentEnvironment()).order('created_at',{ascending:false}).limit(5),
 ]);
 if(enabled.error||roles.error||orders.error||paid.error||history.error)return Response.json({error:'Não foi possível consultar seu plano agora. Tente novamente.'},{status:503});
 if(!enabled.data)return Response.json({error:'Esta conta está indisponível.'},{status:403});
 return Response.json({serverNow:new Date().toISOString(),history:history.data||[],validUntil:paid.data?.[0]?.valid_until||null,configured:paymentConfigured(),environment:paymentEnvironment(),administrator:roles.data?.some(r=>r.role==='administrator'),trialEndsAt:trialEndsAt(user.created_at),order:orders.data?.[0]||null},{headers:{'Cache-Control':'private, no-store'}});
}
