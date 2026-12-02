'use client';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, QrCode } from 'lucide-react';
import styles from './plan.module.css';
import { PaymentDevice, paymentDeviceId } from './device';
import { annualPrice } from './plan';
type Order={id:string;status:string;status_detail:string;qr_code:string|null;qr_image:string|null};
export function GuestCheckout(){
 const [email,setEmail]=useState('');const [order,setOrder]=useState<Order|null>(null);const [error,setError]=useState('');const [fieldError,setFieldError]=useState('');const [busy,setBusy]=useState(false);const [copied,setCopied]=useState(false);const [mode,setMode]=useState('production');const pending=useRef(false);
 useEffect(()=>{const abort=new AbortController();fetch('/api/checkout/pix',{signal:abort.signal}).then(async r=>{const data=await r.json();if(!r.ok)throw Error(data.error);return data;}).then(d=>{setOrder(d.order);setMode(d.environment);}).catch(e=>{if(!abort.signal.aborted)setError(e.message);});return()=>abort.abort();},[]);
 const submit=useCallback(async(action:'create'|'status',payerEmail?:string)=>{
  if(pending.current)return;pending.current=true;setBusy(true);setError('');setFieldError('');
  try{const response=await fetch('/api/checkout/pix',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,email:payerEmail,deviceId:action==='create'?await paymentDeviceId():undefined})});const data=await response.json();if(!response.ok){if(data.field==='email'){setFieldError(data.error);return;}throw Error(data.error);}setOrder(data.order);}
  catch(e){setError(e instanceof Error?e.message:'Tente novamente.');}finally{pending.current=false;setBusy(false);}
 },[]);
 useEffect(()=>{if(!order || !['created','action_required','processing'].includes(order.status))return;const timer=setInterval(()=>{if(!document.hidden)void submit('status');},15000);return()=>clearInterval(timer);},[order,submit]);
 const paid=mode==='production'&&order?.status==='processed'&&order.status_detail==='accredited';
 const simulated=mode==='test'&&order?.status==='processed'&&order.status_detail==='accredited';
 const hasQr=!!order?.qr_code&&['created','action_required','processing'].includes(order.status);
 return <><PaymentDevice/><div className={styles.checkoutSteps} aria-label="Etapas"><span>1. Pagar com Pix</span><span>2. Criar sua conta</span><span>3. Publicar seu perfil</span></div><section className={styles.panel}>
 {paid?<><CheckCircle2 size={32} color="#39724a"/><h1>Pagamento confirmado!</h1><p>Seu plano anual está reservado. Agora crie sua conta com <strong>o mesmo e-mail informado no pagamento</strong> e confirme seu endereço para ativá-lo.</p><Link className="button" href="/cadastro?plano=pago">Criar minha conta</Link><p className="fine">Já tem uma conta com esse e-mail? <Link href="/entrar">Entrar</Link></p></>:<><QrCode size={28}/><h1>Um ano para divulgar seu trabalho</h1><p className={styles.price}><strong>{annualPrice}</strong><span>por ano · pagamento único</span></p>{mode==='test'&&<p className="notice">Ambiente de teste: a simulação Pix usa R$ 50,00. Não pague pelo banco.</p>}
 {simulated&&<p role="status">Pagamento de teste concluído.</p>}
 {!hasQr&&!simulated&&<form noValidate onSubmit={e=>{e.preventDefault();void submit('create',email);}}><label className="field" htmlFor="checkout-email">Seu e-mail<input id="checkout-email" type="email" autoComplete="email" required maxLength={254} value={email} onChange={e=>{setEmail(e.target.value);setFieldError('');}} aria-invalid={!!fieldError} aria-describedby="email-help"/></label><p id="email-help" className={fieldError?styles.checkoutError:'fine'}>{fieldError||'Você usará esse mesmo e-mail para criar a conta após o pagamento.'}</p><button className="button" type="submit" disabled={busy}>{busy?'Gerando Pix…':'Gerar QR Code Pix'}</button></form>}
 {hasQr&&<>{order?.qr_image&&<img className={styles.checkoutImage} src={`data:image/png;base64,${order.qr_image}`} width={220} height={220} alt="QR Code para pagamento Pix"/>}<label className="field" htmlFor="guest-pix">Pix Copia e Cola<textarea id="guest-pix" readOnly value={order?.qr_code||''} rows={3}/></label><button className="button" onClick={async()=>{try{await navigator.clipboard.writeText(order!.qr_code!);setCopied(true);}catch{setError('Selecione e copie o código acima.');}}}>{copied?'Copiado!':'Copiar código Pix'}</button><p role="status">Aguardando pagamento. A confirmação aparece automaticamente aqui.</p><button className="button secondary" disabled={busy} onClick={()=>void submit('status')}>Verificar pagamento</button></>}
 <p className="fine" style={{marginTop:20}}>Sem renovação automática. A aprovação do perfil pela liderança continua necessária. <Link href="/termos">Termos</Link> · <Link href="/privacidade">Privacidade</Link></p></>}
 {error&&<p className={styles.checkoutError} role="alert">{error}</p>}</section></>;
}
