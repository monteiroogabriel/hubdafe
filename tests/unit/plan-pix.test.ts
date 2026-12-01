import { beforeEach, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
vi.mock('@/lib/supabase/server', () => ({ technicalClient: vi.fn() }));
import { mercadoRequest, paymentConfigured } from '@/features/provider-plan/mercado-pago';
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
  const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ id: 'ORD123' }) }); vi.stubGlobal('fetch', fetchMock);
  await mercadoRequest('/ORD123');
  expect(fetchMock).toHaveBeenCalledWith('https://api.mercadopago.com/v1/orders/ORD123', expect.objectContaining({ cache: 'no-store', headers: expect.objectContaining({ Authorization: 'Bearer APP_USR-1234567890123456-test-private' }) }));
});

it('rejects a public key supplied in place of the access token', () => {
 vi.stubEnv('MERCADO_PAGO_ENVIRONMENT','production');vi.stubEnv('MERCADO_PAGO_ACCESS_TOKEN','APP_USR-aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee');vi.stubEnv('SUPABASE_SECRET_KEY','server');vi.stubEnv('MERCADO_PAGO_WEBHOOK_SECRET','signature');expect(paymentConfigured()).toBe(false);
});
