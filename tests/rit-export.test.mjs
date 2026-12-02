import test from 'node:test';
import assert from 'node:assert/strict';
import {selectedControls,ritExportData,ritPrintHtml,ritReportScope} from '../public/rit-export.mjs';
const mk=(id,{plate='B 9794 TM',date='2026-11-01',rit=6,closed=null,description='CCIS',...rest}={})=>({id,plate,date,name:'Uang Jalan 5 Rit',target:5,rate:200000,payments:[{amount:1000000}],proofs:[],actuals:[{description,rit,date}],closed,...rest});
test('PDF and print selection follows vehicle, funding period, status, and sorts without mutating stored records',()=>{
 const state={packages:[mk('older',{date:'2026-10-01'}),mk('closed',{closed:{balance:0}}),mk('other',{plate:'B 9322 UOM'}),mk('selected',{date:'2026-11-02'})]},before=structuredClone(state);
 const filters={plate:'B 9794 TM',period:'2026-11',status:'active'},packages=selectedControls(state,filters);
 assert.deepEqual(packages.map(p=>p.id),['selected']);assert.deepEqual(state,before);
 assert.equal(selectedControls(state,{status:'all'}).length,4);assert.deepEqual(selectedControls(state,{status:'closed'}).map(p=>p.id),['closed']);assert.equal(selectedControls(state,{period:'2027-01'}).length,0);
 assert.equal(ritReportScope(filters),'November 2026 · Aktif');
});
test('export uses the same signed summary and rates as Kontrol Rit',()=>{
 const state={packages:[mk('a'),mk('b',{rit:5}),mk('c')]},data=ritExportData({packages:state.packages,state,scope:'Test'});
 assert.deepEqual(data.summary,[['Uang jalan diterima','Rp 3.000.000'],['Rit selesai','17 rit'],['Rit lebih','2 rit'],['Kekurangan dana','Rp 400.000']]);assert.equal(data.orders[0].rit,17);assert.match(data.body[0][6],/200.000/);
});
test('reports contain all orders and all matching records, not the last three notes or the current page',()=>{
 const actuals=Array.from({length:8},(_,i)=>({description:'Order '+i,date:'2026-11-01',rit:1})),state={packages:Array.from({length:60},(_,i)=>mk('control-'+i,{actuals}))},data=ritExportData({packages:state.packages,state,scope:'All'});
 assert.equal(data.body.length,60);assert.match(data.body[0][2],/Order 0/);assert.match(data.body[0][2],/Order 7/);assert.equal(data.orders.length,8);assert.equal(data.orders[0].rit,60);
});
test('print includes company logo, scope, summary, verified proofs and safe text without operational buttons',()=>{
 const p=mk('test',{name:'<script>alert(1)</script>',description:'CCIS & Sinergi',proofs:[{date:'2026-11-02',reference:'Proof & test',status:'verified'}]}),state={packages:[p]},html=ritPrintHtml({packages:[p],state,scope:'Test <filter>'});
 assert.match(html,/src="\/brand\/logo-mark.png"/);assert.match(html,/PT JAYA BINTANG TERANG/);assert.match(html,/Test &lt;filter&gt;/);assert.match(html,/&lt;script&gt;/);assert.doesNotMatch(html,/<script>|<button|data-rc-action/);assert.match(html,/Proof &amp; test/);assert.match(html,/Kekurangan dana/);
});
test('empty filters produce a valid report with zero totals and no unrelated records',()=>{
 const html=ritPrintHtml({packages:[],state:{packages:[mk('other')]},scope:'No results'});assert.match(html,/Tidak ada catatan sesuai filter/);assert.match(html,/Rp 0/);assert.doesNotMatch(html,/CCIS/);
});

test('single-vehicle reports put the plate beside the title and separate description from trip notes',()=>{
 const plate='B 9794 TM',p=mk('one',{plate}),state={packages:[p]},scope=ritReportScope({plate,period:'2026-11'});
 const html=ritPrintHtml({packages:[p],state,scope,plate});
 assert.match(html,/<h1>Laporan Kontrol Rit - B 9794 TM<\/h1><p>November 2026 · Aktif<\/p>/);
 assert.match(html,/<th>Tanggal<\/th><th>Uraian<\/th><th>Catatan rit<\/th>/);
 assert.doesNotMatch(html,/Tanggal \/ Armada|<th>Status<\/th>/);
 assert.equal(html.match(/B 9794 TM/g).length,1);
 assert.match(html,/<td class="">2026-11-01<\/td><td class="">Uang Jalan 5 Rit<\/td><td class="">2026-11-01 · CCIS · 6 rit<\/td>/);
 const all=ritPrintHtml({packages:[p],state,scope:ritReportScope()});
 assert.match(all,/<td class="">2026-11-01<br>B 9794 TM<\/td>/);
});

test('reports show the priced order and funding shortfall even when the target is met',()=>{
 const p=mk('priced',{actuals:[{description:'Sinergi',rit:5,ritRate:220000,date:'2026-11-01'}]});
 const report={packages:[p],state:{packages:[p]},scope:'Test'};
 const data=ritExportData(report);
 assert.equal(data.body[0][4],'5 / 5');
 assert.equal(data.body[0][1],'Uang Jalan 5 Rit');
 assert.match(data.body[0][2],/2026-11-01 · Sinergi · 5 rit · Rp 220.000\/rit/);
 assert.deepEqual(data.summary.slice(-2),[['Sisa rit','0 rit'],['Kekurangan dana','Rp 100.000']]);
 assert.match(ritPrintHtml(report),/Rp 100.000/);
});
