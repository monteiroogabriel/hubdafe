import { test,expect } from '@playwright/test';
test('home, navigation and mobile overflow',async({page})=>{
 await page.goto('/');await expect(page.getByRole('heading',{name:'Encontre profissionais e contrate serviços.'})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
 await page.getByRole('main').getByRole('link',{name:'Encontrar serviços',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Encontre profissionais',exact:true})).toBeVisible();
 await page.getByLabel('Serviço ou profissional').fill('Elétrica');
 await expect(page).toHaveURL(/profissionais\?q=El%C3%A9trica/);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
});
test('private routes redirect and signup has no false success',async({page})=>{
 await page.goto('/admin');await expect(page).toHaveURL(/entrar/);await page.goto('/dashboard');await expect(page).toHaveURL(/entrar/);
 await page.goto('/cadastro');await expect(page.getByRole('heading',{name:'Crie sua conta.'})).toBeVisible();await expect(page.getByRole('button',{name:'Criar minha conta'})).toBeDisabled();
});
test('checkout is unavailable when Supabase is not configured', async ({ page }) => {
  const response = await page.goto('/assinar');
  expect(response?.ok()).toBe(true);
  await expect(page.getByRole('heading', { name: 'Plano anual via Pix' })).toBeVisible();
  await expect(page.getByRole('status')).toContainText('O pagamento via Pix está temporariamente indisponível.');
});
test('manifest, safe offline shell and API restrictions',async({request})=>{
 const manifest=await request.get('/manifest.webmanifest');expect(manifest.ok()).toBe(true);expect((await manifest.json()).icons).toHaveLength(3);
 const sw=await request.get('/sw.js');expect(await sw.text()).not.toContain("cache.put(event.request");
 const offline=await request.get('/offline.html');expect(await offline.text()).toContain('Nenhuma informação privada');
 const upload=await request.post('/api/uploads',{data:{name:'a.jpg',size:100,type:'image/jpeg'},headers:{origin:'https://attacker.example'}});expect(upload.status()).toBe(403);
});
test('privacy and terms are transparent about launch readiness',async({page})=>{await page.goto('/privacidade');await expect(page.getByRole('heading',{name:'Privacidade e seus dados'})).toBeVisible();await expect(page.getByText(/Documento em revisão/)).toBeVisible();await page.goto('/termos');await expect(page.getByRole('heading',{name:'Termos de uso',exact:true})).toBeVisible();});

test('offline retry restores the directory search', async ({ context, page }) => {
  await page.goto('/profissionais?q=eletricista');
  await page.evaluate(async () => {
    await navigator.serviceWorker.register('/sw.js');
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  const searchUrl = page.url();

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Você está sem conexão.' })).toBeVisible();

  await context.setOffline(false);
  await page.getByRole('button', { name: 'Tentar novamente' }).click();
  await expect(page.getByRole('heading', { name: 'Encontre profissionais', exact: true })).toBeVisible();
  await expect(page).toHaveURL(searchUrl);
  await expect(page.getByLabel('Serviço ou profissional')).toHaveValue('eletricista');
});
