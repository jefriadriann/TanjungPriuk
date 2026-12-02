import {displayPlate,monthLabel,today} from './domain.mjs';
import {packageSummary,controlTotals,completedOrderSummary} from './rit-control-model.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>Number(v).toLocaleString('id-ID'),money=v=>'Rp '+num(v);
const logoPath='/brand/logo-mark.png';
export function selectedControls(state,{plate='all',period='all',status='active'}={}){
 return state.packages.filter(p=>(plate==='all'||p.plate===plate)&&(period==='all'||p.date.slice(0,7)===period)&&(status==='all'||(status==='closed'?Boolean(p.closed):!p.closed))).sort((a,b)=>b.date.localeCompare(a.date)||a.plate.localeCompare(b.plate)||a.id.localeCompare(b.id));
}
export const ritReportScope = ({plate='all',period='all',status='active'}={}) => [
 plate==='all'?'Semua armada':'',
 period==='all'?'Seluruh periode uang jalan':monthLabel(period),
 status==='all'?'Semua status':status==='closed'?'Selesai':'Aktif',
].filter(Boolean).join(' · ');

export function ritOrderNotes(p){
 return [
  ...(p.actuals||[]).map(x=>`${x.date} · ${x.description} · ${num(x.rit)} rit${x.ritRate===undefined?'':' · '+money(x.ritRate)+'/rit'}`),
  ...p.proofs.filter(x=>x.status==='verified').map(x=>`${x.date} · ${x.reference} · 1 rit (terverifikasi)`),
 ];
}
export function ritExportData({packages,state,scope,plate='all'}){
 const allVehicles=plate==='all';
 const totals=controlTotals(packages,state);
 return {
  title:allVehicles?'Laporan Kontrol Rit':'Laporan Kontrol Rit - '+displayPlate(plate),
  scope,
  headers:[allVehicles?'Tanggal / Armada':'Tanggal','Uraian','Catatan rit','Uang jalan','Rit selesai / target','Sisa rit / lebih','Sisa / kekurangan dana'],
  widths:allVehicles?[15,17,22,12,10,9,15]:[10,19,25,12,10,9,15],
  summary:[['Uang jalan diterima',money(totals.funded)],['Rit selesai',num(totals.verified)+' rit'],[totals.netRit<0?'Rit lebih':'Sisa rit',Math.abs(totals.netRit).toLocaleString('id-ID',{maximumFractionDigits:6})+' rit'],[totals.netFunds<0?'Kekurangan dana':'Sisa dana',money(Math.abs(totals.netFunds))]],
  body:packages.map(p=>{
   const m=packageSummary(p,state);
   return [
    allVehicles?p.date+'\n'+displayPlate(p.plate):p.date,
    p.name,
    ritOrderNotes(p).join('\n'),
    money(m.funded),
    `${num(m.verified)}${p.target===null?'':' / '+num(p.target)}`,
    m.excess?'Rit lebih '+num(m.excess):m.remaining===null?'—':num(m.remaining),
    m.shortfall?'Kekurangan '+money(m.shortfall):m.balance===null?'—':money(m.balance),
   ];
  }),
  orders:completedOrderSummary(packages),
 };
}

export function ritPrintHtml(report){
 const d=ritExportData(report);
 const body=d.body.map(row=>`<tr>${row.map((value,index)=>`<td class="${index>=3?'number':''}">${esc(value).replaceAll('\n','<br>')}</td>`).join('')}</tr>`).join('');
 return `<header class="rc-print-header"><img src="${logoPath}" alt="Logo PT Jaya Bintang Terang"><div><strong>PT JAYA BINTANG TERANG</strong><h1>${esc(d.title)}</h1><p>${esc(d.scope)}</p><p>${d.body.length} catatan sesuai filter · Dicetak ${today()}</p></div></header>
 <div class="rc-print-summary print-keep-together">${d.summary.map(([label,value])=>`<div><span>${esc(label)}</span><strong>${esc(value)}</strong></div>`).join('')}</div>
 <table><colgroup>${d.widths.map(width=>`<col style="width:${width}%">`).join('')}</colgroup><thead><tr>${d.headers.map(x=>`<th>${esc(x)}</th>`).join('')}</tr></thead><tbody>${body||`<tr><td colspan="${d.headers.length}">Tidak ada catatan sesuai filter.</td></tr>`}</tbody></table>
 <section class="rc-print-orders print-keep-together"><h2>Rekap rit selesai per uraian order</h2><table><thead><tr><th>Uraian order</th><th>Rit selesai</th></tr></thead><tbody>${d.orders.map(x=>`<tr><td>${esc(x.description)}</td><td class="number">${num(x.rit)} rit</td></tr>`).join('')||'<tr><td colspan="2">Belum ada rit selesai sesuai filter.</td></tr>'}</tbody></table></section>
 <p>Periode mengikuti tanggal uang jalan. Sisa dana dihitung dari uang jalan dikurangi biaya rit selesai.</p>`;
}
export async function printRit(report){
 document.querySelector('.ledger-print-report')?.remove();const el=document.createElement('section');el.className='ledger-print-report rit-print-report';el.innerHTML=ritPrintHtml(report);document.body.append(el);
 const original=document.title;let clean;
 try{await Promise.all([...el.querySelectorAll('img')].map(img=>img.decode()));document.title='JBT-Kontrol-Rit-'+today();document.body.classList.add('ledger-printing');clean=()=>{el.remove();document.body.classList.remove('ledger-printing');document.title=original;window.removeEventListener('afterprint',clean);};window.addEventListener('afterprint',clean);window.print();}
 catch(e){if(clean)clean();else el.remove();throw Error('Laporan belum dapat dicetak. '+e.message);}
}
