const required=['NEXT_PUBLIC_APP_URL','NEXT_PUBLIC_SUPABASE_URL','NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY','SUPABASE_SECRET_KEY','ABUSE_HMAC_SECRET','CRON_SECRET','PRIVACY_CONTACT_EMAIL','PRIVACY_CONTROLLER_NAME'];
if (process.env.MERCADO_PAGO_ENVIRONMENT === 'production' || process.argv.includes('--billing')) {
 required.push('MERCADO_PAGO_ACCESS_TOKEN', 'MERCADO_PAGO_WEBHOOK_SECRET');
}
const missing=required.filter(key=>!process.env[key]);
if(process.env.LEGAL_APPROVED!=='true')missing.push('LEGAL_APPROVED=true');
for(const key of ['ABUSE_HMAC_SECRET','CRON_SECRET'])if(process.env[key]&&process.env[key].length<32)missing.push(`${key}: mínimo 32 caracteres`);
if(process.env.NEXT_PUBLIC_APP_URL&&!process.env.NEXT_PUBLIC_APP_URL.startsWith('https://'))missing.push('NEXT_PUBLIC_APP_URL: HTTPS obrigatório em produção');
if (process.argv.includes('--billing') && process.env.MERCADO_PAGO_ENVIRONMENT !== 'production') {
 missing.push('MERCADO_PAGO_ENVIRONMENT=production');
}
if (missing.length) {
 console.error(`Publicação bloqueada. Configure: ${missing.join(', ')}`);
 process.exitCode = 1;
} else if (process.env.MERCADO_PAGO_ENVIRONMENT === 'production') {
 try {
  const activeMerchant = process.env.MERCADO_PAGO_ACCOUNT || 'legacy';
  const previous = JSON.parse(process.env.MERCADO_PAGO_PREVIOUS_ACCOUNTS || '[]');
  const merchants = [
   { key: activeMerchant, accessToken: process.env.MERCADO_PAGO_ACCESS_TOKEN, webhookSecret: process.env.MERCADO_PAGO_WEBHOOK_SECRET },
   ...previous,
  ];
  const merchantKeys = merchants.map(account => account.key);
  if (!Array.isArray(previous) || merchants.length > 6 || new Set(merchantKeys).size !== merchants.length
   || new Set(merchants.map(account => account.accessToken)).size !== merchants.length
   || new Set(merchants.map(account => account.webhookSecret)).size !== merchants.length
   || merchants.some(account => !/^[a-z0-9][a-z0-9_-]{0,39}$/.test(account.key) ||
     !/^(APP_USR|TEST)-\d{10,}-\S+$/.test(account.accessToken) || typeof account.webhookSecret !== 'string' || !account.webhookSecret)) {
   throw new Error('invalid_merchant_config');
  }
  const url = new URL('/rest/v1/rpc/pix_release_status', process.env.NEXT_PUBLIC_SUPABASE_URL);
  if (url.protocol !== 'https:') throw new Error('insecure_backend');
  const key = process.env.SUPABASE_SECRET_KEY;
  const headers = { apikey: key, 'Content-Type': 'application/json', ...(key.startsWith('eyJ') ? { Authorization: `Bearer ${key}` } : {}) };
  const response = await fetch(url, {
   method: 'POST', headers, body: JSON.stringify({ p_merchants: merchantKeys }),
   redirect: 'error', signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) throw new Error('billing_state_unavailable');
  const settings = await response.json();
  if (!settings?.enabled) throw new Error('billing_not_enabled');
  if (settings.missing_merchants.length) throw new Error('missing_merchant_credentials');
  console.log('Configuração nominal presente. Cobrança ativa e recebedores necessários configurados no banco alvo.');
 } catch (error) {
  const code = error instanceof Error ? error.message : '';
  const detail = code === 'missing_merchant_credentials' ? 'Ainda há cobranças que dependem de recebedores ausentes na configuração.'
   : code === 'invalid_merchant_config' || error instanceof SyntaxError ? 'Confira os identificadores e credenciais dos recebedores atuais e anteriores.'
   : 'Aplique a migração de Pix e confirme que a cobrança está ativa no Supabase alvo.';
  console.error(`Publicação bloqueada. ${detail}`);
  process.exitCode = 1;
 }
} else {
 console.log('Configuração nominal presente. Ainda são obrigatórios testes integrados, revisão legal e ensaio de recuperação.');
}
