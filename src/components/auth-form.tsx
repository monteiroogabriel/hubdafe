"use client";
import { useState, type FormEvent } from "react";
import { PhoneInput } from "@/components/phone-input";
import { getSignupErrorMessage } from "@/lib/auth/signup-errors";
export function AuthForm({mode,configured}:{mode:'login'|'signup'|'recover';configured:boolean}){
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 async function submit(event:FormEvent<HTMLFormElement>){
 event.preventDefault();
 const form=event.currentTarget;
 if(!form.reportValidity())return;
 setError('');setBusy(true);
 try{
 const response=await fetch('/auth/operacao',{method:'POST',headers:{Accept:'application/json'},body:new FormData(form)});
 const result=await response.json();
 if(!response.ok){
 setError(mode==='login'?'Não foi possível entrar. Confira o e-mail e a senha e confirme seu e-mail de cadastro.':getSignupErrorMessage(result.error));
 setBusy(false);return;
 }
 window.location.assign(result.next);
 }catch{setError('Não foi possível conectar. Confira sua conexão e tente novamente.');setBusy(false);}
 }

 return <form action="/auth/operacao" method="post" onSubmit={submit}><input type="hidden" name="mode" value={mode}/>{mode==='signup'&&<><label className="field">Seu nome<input name="name" required minLength={2} maxLength={100} autoComplete="name"/></label><PhoneInput /></>}<label className="field">E-mail<input name="email" type="email" autoComplete="email" required maxLength={254}/></label>{mode!=='recover'&&<label className="field">Senha<input name="password" type="password" autoComplete={mode==='signup'?'new-password':'current-password'} minLength={mode==='signup'?8:1} maxLength={128} required/><span className="fine">{mode==='signup'?'Pelo menos 8 caracteres.':''}</span></label>}{mode==='signup'&&<label className="check"><input type="checkbox" name="terms" required/>Li os termos de uso e o aviso de privacidade. Minha conta não publica automaticamente meus dados.</label>}{error&&<p className="notice error" role="alert">{error}</p>}{!configured&&<p className="notice error" role="alert">Ainda falta configurar a conexão com o Supabase neste ambiente.</p>}<button className="primary" disabled={!configured||busy} style={{width:'100%',marginTop:18}}>{busy?'Aguarde…':mode==='login'?'Entrar':mode==='signup'?'Criar minha conta':'Enviar instruções'}</button></form>;
}
