import {expect,it} from 'vitest';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {planState,planDate,type PlanData} from '@/features/provider-plan/state';
import {PlanStatusCard} from '@/features/provider-plan/status-card';
const base:PlanData={configured:true,environment:'production',validUntil:null,trialEndsAt:'2026-12-08T12:00:00Z',serverNow:'2026-12-01T12:00:00Z',order:null,history:[]};
it('shows trial dates only until payment grants an active plan',()=>{
 expect(planState(base).status).toBe('trial');
 const active={...base,validUntil:'2027-12-01T12:00:00Z'};
 expect(planState(active)).toMatchObject({status:'active',active:true,canRenew:false});
 const html=renderToStaticMarkup(createElement(PlanStatusCard,{data:active}));expect(html).toContain('data-state="active"');expect(html).toContain('Seu plano está ativo');expect(html).toContain('01/12/2027');expect(html).not.toContain('Seu teste termina em');
});
it('allows renewal only in the last thirty days',()=>{
 expect(planState({...base,validUntil:'2026-12-31T12:00:00Z'}).canRenew).toBe(true);
 expect(planState({...base,validUntil:'2027-01-01T12:00:00Z'}).canRenew).toBe(false);
});
it('distinguishes expired annual access from an ended trial',()=>{
 expect(planState({...base,validUntil:'2026-11-01T12:00:00Z'}).status).toBe('expired');
 expect(planState({...base,trialEndsAt:'2026-11-01T12:00:00Z'}).status).toBe('trial-ended');
 expect(planDate('invalid')).toBe('—');
});
