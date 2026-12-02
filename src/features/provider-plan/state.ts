export type PlanOrder = { id:string;status:string;status_detail?:string|null;qr_code:string|null;qr_image:string|null;expires_at:string;valid_until?:string|null;paid_at?:string|null;created_at?:string;amount?:number };
export type PlanData = { configured:boolean;environment:string;validUntil:string|null;trialEndsAt:string;serverNow:string;order:PlanOrder|null;history:PlanOrder[] };
export function planState(data: Pick<PlanData,'validUntil'|'trialEndsAt'|'serverNow'>) {
 const now=Date.parse(data.serverNow), until=Date.parse(data.validUntil||'');
 const active=Number.isFinite(until)&&until>now;
 const renewalAt=Number.isFinite(until)?until-30*86400000:null;
 const trial=Date.parse(data.trialEndsAt)>now;
 const status=active?'active':data.validUntil?'expired':trial?'trial':'trial-ended';
 return {status,active,canRenew:!active||(renewalAt!==null&&renewalAt<=now),renewalAt:renewalAt?new Date(renewalAt).toISOString():null,
  badge:active?'Plano ativo':data.validUntil?'Plano vencido':trial?'Em teste':'Teste encerrado',
  title:active?'Seu plano está ativo':data.validUntil?'Hora de renovar seu plano':trial?'Seu espaço no HUB começa aqui':'Continue fazendo parte do HUB',
  description:active?'Pagamento confirmado. A publicação do perfil continua sujeita à aprovação da liderança.':data.validUntil?'Renove a anuidade para continuar divulgando seu trabalho. Suas informações estão salvas.':trial?'Conheça o HUB e prepare seu perfil durante o período gratuito.':'Seu período gratuito terminou. Ative o plano anual para continuar.',
 };
}
export function planDate(value:string|null|undefined, withTime = false) {
 if(!value||!Number.isFinite(Date.parse(value)))return '—';
 const time: Intl.DateTimeFormatOptions = withTime ? {hour:'2-digit',minute:'2-digit',hourCycle:'h23'} : {};
 return new Intl.DateTimeFormat('pt-BR',{day:'2-digit',month:'2-digit',year:'numeric',timeZone:'America/Sao_Paulo',...time}).format(new Date(value));
}
export function paymentLabel(status:string,detail?:string|null) {
 if(status==='processed'&&detail==='accredited')return 'Confirmado';
 if(status==='processed'&&detail==='partially_refunded')return 'Reembolsado em parte';
 if(status==='failed')return 'Não concluído';
 if(status==='refunded'||status==='charged_back')return 'Estornado';
 if(status==='canceled'||status==='expired')return 'Expirado ou cancelado';
 return 'Aguardando pagamento';
}
