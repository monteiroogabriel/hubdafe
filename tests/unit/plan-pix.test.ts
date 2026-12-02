import { beforeEach, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
vi.mock('@/lib/supabase/server', () => ({ technicalClient: vi.fn() }));
import { mercadoRequest, paymentConfigured } from '@/features/provider-plan/mercado-pago';
const local = {
 id:'local-id',order_id:null,merchant_key:'legacy',environment:'production',amount:29.90,
 status:'creating',created_at:new Date().toISOString(),expires_at:new Date(Date.now()+86_400_000).toISOString(),
};
beforeEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
it('blocks requests when server credentials are missing', async () => {
  vi.stubEnv('MERCADO_PAGO_ENVIRONMENT', 'production');
  const fetchMock = vi.fn(); vi.stubGlobal('fetch', fetchMock);
  expect(paymentConfigured()).toBe(false);
  await expect(mercadoRequest('')).rejects.toThrow('PIX_NOT_CONFIGURED');
  expect(fetchMock).not.toHaveBeenCalled();
});
it('sends the private token only to the Mercado Pago orders endpoint', async () => {
  vi.stubEnv('MERCADO_PAGO_ENVIRONMENT', 'test'); vi.stubEnv('MERCADO_PAGO_ACCESS_TOKEN', 'APP_USR-1234567890123456-test-private'); vi.stubEnv('SUPABASE_SECRET_KEY', 'server-test');
  const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({
   id: 'ORD123', status: 'action_required', status_detail: 'waiting_transfer', total_amount: '50.00',
   external_reference: 'local-id', last_updated_date: new Date().toISOString(),
  }) }); vi.stubGlobal('fetch', fetchMock);
  await mercadoRequest('/ORD123');
  expect(fetchMock).toHaveBeenCalledWith('https://api.mercadopago.com/v1/orders/ORD123', expect.objectContaining({ cache: 'no-store', redirect:'error' }));
  expect(fetchMock.mock.calls[0][1].headers.get('Authorization')).toBe('Bearer APP_USR-1234567890123456-test-private');
});

it('rejects a public key supplied in place of the access token', () => {
 vi.stubEnv('MERCADO_PAGO_ENVIRONMENT','production');vi.stubEnv('MERCADO_PAGO_ACCESS_TOKEN','APP_USR-aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee');vi.stubEnv('SUPABASE_SECRET_KEY','server');vi.stubEnv('MERCADO_PAGO_WEBHOOK_SECRET','signature');expect(paymentConfigured()).toBe(false);
});

it('releases a definitively rejected Pix attempt for a safe retry', async () => {
 vi.stubEnv('MERCADO_PAGO_ENVIRONMENT','production');vi.stubEnv('MERCADO_PAGO_ACCESS_TOKEN','APP_USR-1234567890123456-private');vi.stubEnv('SUPABASE_SECRET_KEY','server');vi.stubEnv('MERCADO_PAGO_WEBHOOK_SECRET','signature');
 const update=vi.fn();const eq=vi.fn();const is=vi.fn().mockResolvedValue({error:null});update.mockReturnValue({eq});eq.mockReturnValue({eq,is});
 const {technicalClient}=await import('@/lib/supabase/server');vi.mocked(technicalClient).mockReturnValue({from:()=>({update})} as unknown as ReturnType<typeof technicalClient>);
 vi.stubGlobal('fetch',vi.fn().mockResolvedValue({ok:false,status:402,headers:new Headers(),json:async()=>({errors:[{code:'failed',details:['PAYtest: processing_error']}]})}));
 const {createPix}=await import('@/features/provider-plan/payment');
 await expect(createPix(local,'owner@example.test')).rejects.toThrow('PIX_PROVIDER_ERROR');
 expect(update).toHaveBeenCalledWith({status:'failed',status_detail:'processing_error'});
});
it('preserves the idempotency reservation on a network timeout', async()=>{
 vi.stubEnv('MERCADO_PAGO_ENVIRONMENT','production');vi.stubEnv('MERCADO_PAGO_ACCESS_TOKEN','APP_USR-1234567890123456-private');vi.stubEnv('SUPABASE_SECRET_KEY','server');vi.stubEnv('MERCADO_PAGO_WEBHOOK_SECRET','signature');
 const from=vi.fn();const {technicalClient}=await import('@/lib/supabase/server');vi.mocked(technicalClient).mockReturnValue({from} as unknown as ReturnType<typeof technicalClient>);
 vi.stubGlobal('fetch',vi.fn().mockRejectedValue(new Error('timeout')));const {createPix}=await import('@/features/provider-plan/payment');
 await expect(createPix({...local,id:'same-key'},'owner@example.test')).rejects.toThrow('timeout');expect(from).not.toHaveBeenCalled();
});
it('enforces a short cooldown after the provider reports high risk',async()=>{
 const {riskRetrySeconds}=await import('@/features/provider-plan/payment');
 const now=new Date().toISOString();expect(riskRetrySeconds({status_detail:'high_risk',updated_at:now})).toBeGreaterThan(290);
 expect(riskRetrySeconds({status_detail:'processing_error',updated_at:now})).toBe(0);
 expect(riskRetrySeconds({status_detail:'high_risk',updated_at:'2020-01-01T00:00:00Z'})).toBe(0);
});
it('forwards a validated device identifier and the actual annual plan to antifraud', async()=>{
 vi.stubEnv('MERCADO_PAGO_ENVIRONMENT','production');vi.stubEnv('MERCADO_PAGO_ACCESS_TOKEN','APP_USR-1234567890123456-private');vi.stubEnv('SUPABASE_SECRET_KEY','server');vi.stubEnv('MERCADO_PAGO_WEBHOOK_SECRET','signature');
 const fetchMock=vi.fn().mockRejectedValue(new Error('stop-after-request'));vi.stubGlobal('fetch',fetchMock);
 const {createPix,pixDeviceId}=await import('@/features/provider-plan/payment');
 const device='device-session-123456789';
 await expect(createPix(local,'payer@example.test',pixDeviceId(device))).rejects.toThrow('stop-after-request');
 const [,request]=fetchMock.mock.calls[0];
 expect(request.headers.get('X-meli-session-id')).toBe(device);
 expect(request.headers.get('X-Idempotency-Key')).toBe('local-id');
 expect(JSON.parse(request.body)).toMatchObject({payer:{email:'payer@example.test'},items:[{title:'Plano anual HUB da Fé',unit_price:'29.90',quantity:1}]});
 expect(pixDeviceId('injected\r\nheader')).toBeUndefined();expect(pixDeviceId(123)).toBeUndefined();
});

it('cancels expired Pix with the old receiver before treating it as replaceable', async () => {
 vi.stubEnv('MERCADO_PAGO_ENVIRONMENT','production');
 vi.stubEnv('MERCADO_PAGO_ACCOUNT','church');
 vi.stubEnv('MERCADO_PAGO_ACCESS_TOKEN','APP_USR-1234567890123456-church');
 vi.stubEnv('MERCADO_PAGO_WEBHOOK_SECRET','church-secret');
 vi.stubEnv('MERCADO_PAGO_PREVIOUS_ACCOUNTS',JSON.stringify([
   {key:'legacy',accessToken:'APP_USR-1234567890123456-old',webhookSecret:'old-secret'},
 ]));
 vi.stubEnv('SUPABASE_SECRET_KEY','server');
 const expired = {...local,order_id:'ORDold',status:'action_required',expires_at:'2020-01-02T00:00:00Z'};
 const response = {
  id:'ORDold',external_reference:local.id,total_amount:'29.90',last_updated_date:'2020-01-01T10:00:00Z',
  status:'action_required',status_detail:'waiting_transfer',transactions:{payments:[{payment_method:{id:'pix'}}]},
 };
 const fetchMock = vi.fn()
  .mockResolvedValueOnce(Response.json(response))
  .mockResolvedValueOnce(Response.json({...response,status:'canceled',status_detail:'canceled_transaction'}));
 vi.stubGlobal('fetch',fetchMock);
 const rpc = vi.fn(async (_name, args) => ({data:{...expired,status:args.p_status},error:null}));
 const {technicalClient} = await import('@/lib/supabase/server');
 vi.mocked(technicalClient).mockReturnValue({
  from:()=>({select:()=>({eq:()=>({single:async()=>({data:expired,error:null})})})}),rpc,
 } as unknown as ReturnType<typeof technicalClient>);
 const {refreshPix,canReplacePix} = await import('@/features/provider-plan/payment');
 expect(canReplacePix(await refreshPix(expired))).toBe(true);
 expect(fetchMock.mock.calls.map(([url,options])=>[url,options.headers.get('Authorization')])).toEqual([
  ['https://api.mercadopago.com/v1/orders/ORDold','Bearer APP_USR-1234567890123456-old'],
  ['https://api.mercadopago.com/v1/orders/ORDold/cancel','Bearer APP_USR-1234567890123456-old'],
 ]);
 expect(rpc.mock.calls.map(([,args])=>args.p_status)).toEqual(['action_required','canceled']);
});
