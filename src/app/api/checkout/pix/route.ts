import { createHash, createHmac, randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { z } from 'zod';
import { technicalClient } from '@/lib/supabase/server';
import { sameOrigin } from '@/lib/security/http';
import { pixDeviceId, createPix, pixError, riskRetryMessage, riskRetrySeconds } from '@/features/provider-plan/payment';
import { mercadoRequest, paymentConfigured, paymentEnvironment, syncOrder } from '@/features/provider-plan/mercado-pago';
export const runtime='nodejs';
const cookieName='hub_pix_checkout';
const hash=(token:string)=>createHash('sha256').update(token).digest('hex');
const publicOrder=(o:Record<string,unknown>)=>({ id:o.id,status:o.status,status_detail:o.status_detail,qr_code:o.qr_code,qr_image:o.qr_image,expires_at:o.expires_at });
async function currentOrder() {
 const token=(await cookies()).get(cookieName)?.value;
 if(!token || !/^[a-f0-9]{64}$/.test(token)) return null;
 const {data,error}=await technicalClient().from('plan_pix_orders').select('*').eq('guest_token_hash',hash(token)).eq('environment',paymentEnvironment()).order('created_at',{ascending:false}).limit(1).maybeSingle();
 if(error) throw error;
 return data;
}
export async function GET() {
 if(!paymentConfigured())return Response.json({error:'O pagamento está temporariamente indisponível.'},{status:503});
 try { const order=await currentOrder();return Response.json({order:order?publicOrder(order):null,environment:paymentEnvironment()},{headers:{'Cache-Control':'no-store'}}); }
 catch{return Response.json({error:'Não foi possível consultar o pagamento.'},{status:503});}
}
export async function POST(request:Request) {
 if(!sameOrigin(request))return Response.json({error:'Origem inválida.'},{status:403});
 if(!paymentConfigured())return Response.json({error:'O pagamento está temporariamente indisponível.'},{status:503});
 const input=await request.json().catch(()=>({}));
 try {
  const existing=await currentOrder();
  if(input.action==='status') {
   if(!existing)return Response.json({error:'Cobrança não encontrada neste navegador.'},{status:404});
   if(!existing.order_id)return Response.json({order:publicOrder(existing)});
   const fresh=Date.now()-Date.parse(existing.updated_at)<10000?existing:await syncOrder(existing.id,await mercadoRequest(`/${encodeURIComponent(existing.order_id)}`));
   return Response.json({order:publicOrder(fresh)});
  }
  const retrySeconds=riskRetrySeconds(existing);
  if(retrySeconds)return Response.json({error:riskRetryMessage},{status:429,headers:{'Retry-After':String(retrySeconds)}});
  const email=z.email().max(254).safeParse(typeof input.email==='string'?input.email.trim().toLowerCase():'');
  if(!email.success)return Response.json({error:'Informe um e-mail válido para vincular seu plano.',field:'email'},{status:400});
  const jar=await cookies(); let token=jar.get(cookieName)?.value;
  if(!token || !/^[a-f0-9]{64}$/.test(token))token=randomBytes(32).toString('hex');
  jar.set(cookieName,token,{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax',path:'/',maxAge:30*86400});
  const ip=(request.headers.get('x-vercel-forwarded-for')||request.headers.get('x-forwarded-for')||'local').split(',')[0].trim();
  const clientHash=createHmac('sha256',process.env.SUPABASE_SECRET_KEY!).update(ip).digest('hex');
  const {data:local,error}=await technicalClient().rpc('reserve_guest_pix',{p_email:email.data,p_token:hash(token),p_client:clientHash,p_environment:paymentEnvironment()});
  if(error) return Response.json({error:error.message.includes('CHECKOUT_EMAIL_LOCKED')?'Já existe um Pix vinculado a outro e-mail neste navegador. Conclua esse pagamento ou aguarde a expiração.':'Aguarde alguns minutos antes de gerar outra cobrança.'},{status:409});
  const order=local.status==='processed'?local:await createPix(local,email.data,pixDeviceId(input.deviceId));
  return Response.json({order:publicOrder(order)});
 }catch(error){return Response.json({error:pixError(error)},{status:502});}
}
