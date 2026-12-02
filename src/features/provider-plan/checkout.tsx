'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, ArrowRight, Check, CheckCircle2, Copy, QrCode, RefreshCw, ShieldCheck } from 'lucide-react';
import { PaymentDevice, paymentDeviceId } from './device';
import { annualPrice } from './plan';
import { PlanStatusCard } from './status-card';
import { paymentLabel, planDate, planState, type PlanData, type PlanOrder } from './state';
import styles from './plan.module.css';
async function readPlan(signal?:AbortSignal):Promise<PlanData>{
 const r=await fetch('/api/plano',{signal,cache:'no-store'});const body=await r.json();if(!r.ok)throw Error(body.error||'Não foi possível carregar seu plano.');return body;
}
export function ProviderCheckout(){
 const [data,setData]=useState<PlanData|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[copied,setCopied]=useState(false);
 const inFlight=useRef(false);
 useEffect(()=>{const abort=new AbortController();readPlan(abort.signal).then(setData).catch(e=>{if(!abort.signal.aborted)setError(e.message);});return()=>abort.abort();},[]);
 const generate=useCallback(async(orderId?:string)=>{
  if(inFlight.current)return;inFlight.current=true;setBusy(true);setError('');setCopied(false);
  try{const response=await fetch('/api/plano/pix',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({orderId,deviceId:orderId?undefined:await paymentDeviceId()})});const result=await response.json();if(!response.ok)throw Error(result.error||'Não foi possível gerar o Pix.');
   const order=result.order as PlanOrder;setData(previous=>previous?{...previous,order,validUntil:order.valid_until||previous.validUntil}:previous);setData(await readPlan());
  }catch(e){setError(e instanceof Error?e.message:'Tente novamente.');}finally{setBusy(false);inFlight.current=false;}
 },[]);
 const order=data?.order;
 const pending=!!order&&['created','action_required','processing'].includes(order.status);
 useEffect(()=>{if(!pending||!order)return;const timer=setInterval(()=>{if(!document.hidden)void generate(order.id);},15000);return()=>clearInterval(timer);},[pending,order,generate]);
 const summary=data?planState(data):null;
 return <><PaymentDevice/>
  <div className="workspace-heading"><h1>Meu plano</h1><p>Sua assinatura, pagamentos e renovação em um só lugar.</p></div>
  {!data?<section className={styles.panel} aria-busy={!error}><p>{error||'Carregando seu plano…'}</p>{error&&<button className="button secondary" onClick={()=>{setError('');void readPlan().then(setData).catch(e=>setError(e.message));}}>Tentar novamente</button>}</section>:<div className={styles.subscriptionLayout}>
   <div><PlanStatusCard data={data}/>
    <div className={styles.planReassurance}><ShieldCheck size={18} aria-hidden="true"/><span>Renovação manual. Você nunca será cobrado automaticamente.</span></div>
    {data.history?.length>0&&<details className={styles.paymentHistory}><summary>Histórico de pagamentos <span>{data.history.length}</span></summary><ul>{data.history.map(item=><li key={item.id}><div><strong>{new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(Number(item.amount))}</strong><small>{planDate(item.paid_at||item.created_at)}</small></div><span className={styles.historyStatus} data-paid={item.status==='processed'&&item.status_detail==='accredited'}>{paymentLabel(item.status,item.status_detail)}</span></li>)}</ul></details>}
   </div>
   {summary?.canRenew?<section className={styles.checkoutPanel} aria-labelledby="pix-title">
    <span className={styles.checkoutEyebrow}><QrCode size={18} aria-hidden="true"/>Pagamento via Pix</span>
    <h2 id="pix-title">{pending&&order?.qr_code?'Seu Pix está pronto':data.validUntil?'Renovar plano anual':'Ativar plano anual'}</h2>
    <p className={styles.subscriptionPrice}><strong>{annualPrice}</strong><span>por ano</span></p>
    {data.environment==='test'&&<p className="notice">Ambiente de teste: simulação de R$ 50,00. Não pague pelo banco.</p>}
    {pending&&order?.qr_code?<>
     <div className={styles.pixImageFrame}>{order.qr_image&&<img src={`data:image/png;base64,${order.qr_image}`} width={220} height={220} alt="QR Code Pix para pagar o plano anual"/>}</div>
     <p className={styles.pixHint}>Escaneie pelo aplicativo do seu banco ou use o código abaixo.</p>
     <label className="field" htmlFor="pix-code">Pix Copia e Cola<textarea id="pix-code" readOnly value={order.qr_code} rows={2}/></label>
     <button className="button" onClick={async()=>{try{await navigator.clipboard.writeText(order.qr_code!);setCopied(true);}catch{setError('Selecione e copie o código acima.');}}}><Copy size={17} aria-hidden="true"/>{copied?'Código copiado':'Copiar código Pix'}</button>
     <div className={styles.waitingPayment} role="status"><span/>Aguardando pagamento</div><p className={styles.pixHint}>A confirmação aparece automaticamente. Pague até {planDate(order.expires_at, true)}.</p>
     <button className={styles.refreshPayment} disabled={busy} onClick={()=>void generate(order.id)}><RefreshCw size={15} aria-hidden="true"/>{busy?'Verificando…':'Já paguei, verificar'}</button>
    </>:<><p>Um pagamento para um ano de acesso ao plano. Sem renovação automática.</p><ul className={styles.checkoutBenefits}><li><Check size={16}/>Plano ativado após a confirmação</li><li><Check size={16}/>Informações do perfil preservadas</li></ul><button className="button" disabled={busy||!data.configured} onClick={()=>void generate()}>{busy?'Gerando seu Pix…':'Gerar Pix de R$ 29,90'}<ArrowRight size={17} aria-hidden="true"/></button>{!data.configured&&<p className={styles.pixHint}>O pagamento está temporariamente indisponível.</p>}<p className={styles.pixHint}>A publicação do perfil depende da aprovação da liderança.</p></>}
    {error&&<div className={styles.checkoutError} role="alert"><AlertCircle size={18} aria-hidden="true"/><span>{error}</span></div>}
   </section>:<section className={styles.renewalPanel}><CheckCircle2 size={30} aria-hidden="true"/><h2>Tudo certo por aqui</h2><p>Seu pagamento está confirmado. A renovação ficará disponível a partir de <strong>{planDate(summary?.renewalAt)}</strong>.</p><p className={styles.pixHint}>Você poderá gerar um novo Pix aqui, nos últimos 30 dias do plano.</p></section>}
  </div>}
 </>;
}
