import test from 'node:test';import assert from 'node:assert/strict';
import {emptyControl,applyControlCommand,packageSummary,controlTotals,completedOrderSummary} from '../public/rit-control-model.mjs';
const actor='owner@example.com',at='2026-11-06T09:00:00Z';let seq=0;
const cash={id:'fund-a',plate:'B 9322 UOM',date:'2026-10-01',period:'Oktober 2026',description:'Uang jalan 5 rit',type:'Pengeluaran',category:'Uang jalan',customer:'',rit:5,income:0,expense:1000000};
const rows=[cash,{...cash,id:'fund-b',plate:'B 9794 TM'}];
const apply=(s,c)=>applyControlCommand(s,c,{actor,id:'order-event-'+(++seq),at,transactions:rows});
function seeded(){let s=apply(emptyControl(),{type:'sync-funding'});s=apply(s,{type:'record-rit',packageId:s.packages[0].id,date:'2026-10-02',description:'Order Sinergi',rit:2});s=apply(s,{type:'record-rit',packageId:s.packages[0].id,date:'2026-10-03',description:'Order Pasific',rit:1});s=apply(s,{type:'record-rit',packageId:s.packages[1].id,date:'2026-10-04',description:'Other truck order',rit:1});return s;}
test('editing an order updates its fields and totals while preserving other orders and its audit',()=>{const s=seeded(),p=s.packages[0],before=structuredClone(s),entryId=p.actuals[0].id;const next=apply(s,{type:'edit-rit',packageId:p.id,entryId,date:'2026-10-05',description:'Order Sinergi corrected',rit:3});const order=next.packages[0].actuals[0],summary=packageSummary(next.packages[0],next);assert.equal(order.id,entryId);assert.equal(order.description,'Order Sinergi corrected');assert.equal(order.date,'2026-10-05');assert.equal(order.rit,3);assert.equal(order.updatedBy,actor);assert.equal(order.history[0].rit,2);assert.equal(summary.verified,4);assert.equal(summary.remaining,1);assert.equal(summary.balance,200000);assert.deepEqual(next.packages[0].actuals[1],s.packages[0].actuals[1]);assert.deepEqual(next.packages[1],s.packages[1]);assert.deepEqual(s,before);});
test('edits can exceed the funded target and calculate the shortfall',()=>{let s=seeded();const p=s.packages[0],entryId=p.actuals[0].id;s=apply(s,{type:'edit-rit',packageId:p.id,entryId,date:'2026-10-02',description:'Four rit order',rit:4});assert.equal(packageSummary(s.packages[0],s).verified,5);const extra=apply(s,{type:'edit-rit',packageId:p.id,entryId,date:'2026-10-02',description:'Extra trip',rit:5});assert.equal(packageSummary(extra.packages[0],extra).excess,1);assert.equal(packageSummary(extra.packages[0],extra).shortfall,200000);s=apply(s,{type:'edit-rit',packageId:p.id,entryId,date:'2026-10-02',description:'Reduced order',rit:1});assert.equal(packageSummary(s.packages[0],s).remaining,3);assert.equal(s.packages[0].actuals[0].history.length,2);});
test('an order cannot be edited through another control or with invalid dates and quantities',()=>{const s=seeded(),p=s.packages[0],entryId=p.actuals[0].id,valid={type:'edit-rit',packageId:p.id,entryId,date:'2026-10-02',description:'Order',rit:1};assert.throws(()=>apply(s,{...valid,packageId:s.packages[1].id}),/tidak ditemukan/);for(const override of [{rit:0},{rit:1.5},{date:'2026-09-30'},{date:'2066-01-01'},{description:''}])assert.throws(()=>apply(s,{...valid,...override}),/valid/);});
test('deleting an edited order archives its previous versions and recalculates cash without deleting funding',()=>{let s=seeded();const p=s.packages[0],entryId=p.actuals[0].id;s=apply(s,{type:'edit-rit',packageId:p.id,entryId,date:'2026-10-02',description:'Corrected order',rit:3});s=apply(s,{type:'void-rit',packageId:p.id,entryId,note:'Duplicate order'});const m=packageSummary(s.packages[0],s);assert.equal(m.verified,1);assert.equal(m.remaining,4);assert.equal(m.funded,1000000);assert.equal(m.balance,800000);assert.equal(s.packages[0].voidedActuals[0].history[0].rit,2);assert.equal(s.packages[1].actuals.length,1);assert.throws(()=>apply(s,{type:'edit-rit',packageId:p.id,entryId,date:'2026-10-02',description:'Deleted',rit:1}),/tidak ditemukan/);});
test('settled controls remain immutable for order edits and deletions',()=>{let s=seeded();const p=s.packages[0],entryId=p.actuals[0].id;s=apply(s,{type:'close',packageId:p.id,note:'Reviewed remaining funds'});assert.throws(()=>apply(s,{type:'edit-rit',packageId:p.id,entryId,date:'2026-10-02',description:'Change',rit:1}),/dikunci/);assert.throws(()=>apply(s,{type:'void-rit',packageId:p.id,entryId,note:'Remove'}),/dikunci/);});

test('order recap sums quantities across controls and normalizes case and whitespace',()=>{const s=seeded();s.packages[1].actuals[0].description='  order   SINERGI ';const rows=completedOrderSummary(s.packages);assert.deepEqual(rows,[{description:'Order Sinergi',rit:3},{description:'Order Pasific',rit:1}]);assert.equal(completedOrderSummary([s.packages[0]])[0].rit,2);assert.deepEqual(completedOrderSummary([]),[]);});

test('order prices affect funding independently from the five-trip target',()=>{
 let s=apply(emptyControl(),{type:'sync-funding'});
 const command={type:'record-rit',packageId:s.packages[0].id,date:'2026-10-02'};
 s=apply(s,{...command,orderType:'Sinergi',ritRate:1,rit:5});
 const p=s.packages[0],m=packageSummary(p,s);
 assert.equal(p.actuals[0].ritRate,220000);
 assert.equal(m.verified,5);
 assert.equal(m.remaining,0);
 assert.equal(m.shortfall,100000);
 const totals=controlTotals([p],s);
 assert.equal(totals.netRit,0);
 assert.equal(totals.netFunds,-100000);
});

test('mixed preset and custom rates survive editing and support a surplus at five trips',()=>{
 let s=apply(emptyControl(),{type:'sync-funding'});
 const command={type:'record-rit',packageId:s.packages[0].id,date:'2026-10-02'};
 s=apply(s,{...command,orderType:'KCN',rit:3});
 assert.throws(()=>apply(s,{...command,orderType:'custom',description:'Order khusus',rit:2,ritRate:0}),/tarif/);
 s=apply(s,{...command,orderType:'custom',description:' Order khusus ',rit:2,ritRate:190000});
 let p=s.packages[0];
 assert.equal(p.actuals[1].description,'Order khusus');
 assert.equal(packageSummary(p,s).balance,80000);
 assert.equal(controlTotals([p],s).netFunds,80000);
 s=apply(s,{...command,type:'edit-rit',entryId:p.actuals[1].id,orderType:'CCIS-M',rit:2});
 p=s.packages[0];
 assert.equal(p.actuals[1].history[0].ritRate,190000);
 assert.equal(packageSummary(p,s).balance,40000);
 assert.equal(controlTotals([p],s).netRit,0);
});
