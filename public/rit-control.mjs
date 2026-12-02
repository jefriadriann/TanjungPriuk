import {printRit,selectedControls,ritReportScope,ritOrderNotes} from './rit-export.mjs';
import {fleetPlates,displayPlate,today,monthLabel,monthKey,isTravelCash,selectRows} from './domain.mjs';
import {RIT_ORDER_RATES,TRAVEL_CASH_PER_RIT,controlTotals,completedOrderSummary,packageSummary,fundingNeedsSync,sourceConflicts,unlinkedTravelCash} from './rit-control-model.mjs';
import {removedTransactionIds} from './transaction-lifecycle.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>Number(v).toLocaleString('id-ID'),money=v=>'Rp '+num(v);
const label=(title,field)=>`<label class="rc-field"><span>${title}</span>${field}</label>`;
const input=(name,value='',extra='')=>`<input name="${name}" value="${esc(value)}" ${extra}>`;
const fiveRitCash={description:'Uang Jalan 5 Rit',amount:5*TRAVEL_CASH_PER_RIT,target:5,rate:TRAVEL_CASH_PER_RIT};
export class RitControl{
 get plates(){return fleetPlates(this.getState());}
 constructor({api,getState,onWorkspace,onNavigate,toast,isSharedWorkspace=()=>false}){Object.assign(this,{api,getState,onWorkspace,onNavigate,toast,isSharedWorkspace});this.data=null;this.filter='all';this.period='all';this.view='active';this.busy=false;this.dialog=document.createElement('dialog');this.dialog.className='rc-dialog';this.dialog.setAttribute('aria-labelledby','rc-dialog-title');document.body.append(this.dialog);this.dialog.addEventListener('click',e=>this.click(e));this.dialog.addEventListener('submit',e=>this.submit(e));this.dialog.addEventListener('change',e=>this.changeRecordForm(e));}
 reset(){this.dialog.close();this.data=null;this.root=null;}
 html(){return '<section id="rit-control" class="rc-page" aria-label="Kontrol Rit"><div class="panel rc-loading" role="status">Memuat Kontrol Rit…</div></section>';}
 rows(){return (this.data?.workspace||this.getState()).transactions;}
 async mount(root){this.root=root;root.addEventListener('click',e=>{if(e.target.closest('[data-rc-action]'))return this.click(e);if(e.target.closest('button,a,input,select,textarea'))return;const row=e.target.closest('[data-rc-row]');if(row&&!this.busy)this.detail(row.dataset.rcRow);});root.addEventListener('keydown',e=>{if(e.target.matches('[data-rc-row]')&&['Enter',' '].includes(e.key)){e.preventDefault();if(!this.busy)this.detail(e.target.dataset.rcRow);}});root.addEventListener('change',e=>{if(e.target.name==='rc-truck')this.filter=e.target.value;if(e.target.name==='rc-period')this.period=e.target.value;if(e.target.name==='rc-view')this.view=e.target.value;this.paint();});await this.load();}
 async load(){try{this.error='';this.data=await this.api('rit-control');if(this.data.workspace)this.onWorkspace(this.data.workspace);if(!this.isSharedWorkspace()&&fundingNeedsSync(this.data,this.rows(),removedTransactionIds(this.getState())))await this.save({type:'sync-funding'},false);this.paint();}catch(e){this.error=e.message;if(this.data)this.paint();else if(this.root?.isConnected)this.root.innerHTML=`<div class="panel rc-loading"><h2>Kontrol Rit belum berhasil dimuat</h2><p>${esc(e.message)}</p><button class="btn" data-rc-action="refresh">Coba lagi</button></div>`;}}
 visible(p){return(this.filter==='all'||p.plate===this.filter)&&(this.period==='all'||p.date.slice(0,7)===this.period);}
 paint(){if(!this.root?.isConnected||!this.data)return;const shown=selectedControls(this.data,{plate:this.filter,period:this.period,status:this.view});const totals=controlTotals(shown,this.data);const pending=unlinkedTravelCash(this.data,this.rows());
 const months=[...new Set([...this.data.packages.map(p=>p.date.slice(0,7)),...pending.map(monthKey).filter(Boolean)])].sort().reverse();
 const incomplete=selectRows({transactions:pending},{month:this.period,plate:this.filter});
 this.root.innerHTML=`<section class="rc-overview"><div><h2>Uang jalan & rit selesai</h2><p>Catat uang jalan dan ritase yang sudah dijalankan untuk setiap armada.</p><span class="rc-sync">● Kontrol bersama · diperbarui saat menu dibuka atau dimuat ulang</span></div><div class="rc-overview-actions">${this.isSharedWorkspace()?`<button class="btn rc-gold" data-rc-action="new-cash">+ Tambah uang jalan</button>`: ''}<button class="btn" data-rc-action="record-rit">+ Input ritase</button><button class="btn" data-rc-action="refresh">Muat ulang</button><button class="text-btn" data-rc-action="export">Unduh cadangan kontrol</button></div></section>${this.error?`<p class="rc-warning" role="alert">Sinkronisasi belum selesai: ${esc(this.error)}. <button class="text-btn" data-rc-action="refresh">Coba lagi</button></p>`:''}
 <div class="rc-filters">${label('Armada',`<select name="rc-truck"><option value="all">Semua armada</option>${this.plates.map(p=>`<option value="${p}" ${p===this.filter?'selected':''}>${displayPlate(p)}</option>`).join('')}</select>`)}${label('Periode uang jalan',`<select name="rc-period"><option value="all">Seluruh periode</option>${months.map(m=>`<option value="${m}" ${m===this.period?'selected':''}>${monthLabel(m)}</option>`).join('')}</select>`)}${label('Status',`<select name="rc-view"><option value="active" ${this.view==='active'?'selected':''}>Aktif</option><option value="closed" ${this.view==='closed'?'selected':''}>Selesai</option><option value="all" ${this.view==='all'?'selected':''}>Semua</option></select>`)}</div>
 ${this.incompleteCash(incomplete)}
 <div class="ledger-export-actions"><button class="btn" data-rc-action="pdf" title="Simpan sebagai PDF melalui dialog cetak"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 2H5v20h14V7zM14 2v6h5M8 12h7M8 16h7"/></svg>PDF</button><button class="btn" data-rc-action="print"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 8V3h12v5M6 17H3V8h18v9h-3M6 14h12v7H6z"/></svg>Cetak</button><small>Seluruh catatan sesuai filter armada, periode, dan status.</small></div>
 <div class="rc-metrics"><article><span>Uang jalan diterima</span><strong>${money(totals.funded)}</strong><small>${shown.length} catatan sesuai filter</small></article><article class="rc-completed-metric"><span>Rit selesai</span><strong>${num(totals.verified)} rit</strong><small aria-hidden="true">&nbsp;</small><button class="rc-metric-action" data-rc-action="completed-summary" aria-label="Lihat rekap rit selesai"></button></article><article class="${totals.netRit<0?'rc-green':totals.netRit>0?'rc-red':''}"><span>${totals.netRit<0?'Rit lebih':'Sisa rit'}</span><strong>${Math.abs(totals.netRit).toLocaleString('id-ID',{maximumFractionDigits:6})+' rit'}</strong><small>Kapasitas dari total dana dikurangi rit selesai</small></article><article class="rc-red"><span>${totals.netFunds<0?'Kekurangan dana':'Sisa dana'}</span><strong>${money(Math.abs(totals.netFunds))}</strong><small>Uang jalan dikurangi biaya rit selesai</small></article></div>
 <section class="panel"><div class="rc-section-head"><h3>Daftar kontrol rit</h3><span>${shown.length} catatan</span></div><div class="rc-table-wrap"><table><thead><tr><th>Tanggal / Armada</th><th>Uraian</th><th>Catatan rit</th><th>Uang jalan</th><th>Ritase dijalankan / target</th><th>Sisa rit</th><th>Sisa dana</th><th></th></tr></thead><tbody>${shown.slice().sort((a,b)=>b.date.localeCompare(a.date)||a.plate.localeCompare(b.plate)).map(p=>{const m=packageSummary(p,this.data),notes=ritOrderNotes(p);return `<tr data-rc-row="${esc(p.id)}" tabindex="0" aria-label="Lihat daftar order ${esc(p.name)} ${displayPlate(p.plate)}"><td>${esc(p.date)}<br><strong>${displayPlate(p.plate)}</strong></td><td>${esc(p.name)}${p.closed?' · Selesai':''}</td><td>${notes.length?`<ul class="rc-rit-notes">${notes.map(note=>`<li>${esc(note)}</li>`).join('')}</ul>`:'—'}</td><td>${money(m.funded)}</td><td>${m.verified}${p.target===null?'':' / '+p.target}</td><td>${m.excess?`Rit Lebih ${m.excess}`:m.remaining??'—'}</td><td>${m.shortfall?`Kekurangan dana ${money(m.shortfall)}`:m.balance===null?'—':money(m.balance)}</td><td><button class="text-btn" data-rc-action="detail" data-id="${esc(p.id)}">Lihat order (${(p.actuals||[]).length}) ↗</button><button class="text-btn negative" data-rc-action="delete-package" data-id="${esc(p.id)}">Hapus</button></td></tr>`;}).join('')||'<tr><td colspan="8">Belum ada kontrol rit sesuai filter.</td></tr>'}</tbody></table></div></section><p class="rc-footnote">Satu transaksi uang jalan dihitung sekali. Pencatatan rit tidak menambah pengeluaran baru. Transaksi keuangan dan catatan kontrol mengikuti database bersama.</p>`;}
 open(title,body){this.dialog.innerHTML=`<div class="rc-dialog-head"><div><span class="rc-kicker">JBT · KONTROL RIT</span><h2 id="rc-dialog-title">${esc(title)}</h2></div><button class="close" data-rc-action="dismiss" aria-label="Tutup">×</button></div><div class="rc-dialog-body">${body}</div>`;if(!this.dialog.open)this.dialog.showModal();}
 form(title,p,type,body){this.open(title,`<form data-rc-form="${type}" data-id="${esc(p.id)}">${body}<p class="rc-form-error" role="alert"></p><div class="rc-form-footer"><button type="button" class="btn" data-rc-action="${p.id?'detail':'dismiss'}" data-id="${esc(p.id)}">Kembali</button><button class="btn primary" type="submit">${type==='delete-package'?'Hapus kontrol':type==='void-rit'?'Hapus order':'Simpan'}</button></div></form>`);}
 detail(id){const p=this.data.packages.find(x=>x.id===id);if(!p)return;const m=packageSummary(p,this.data);const missing=p.payments.filter(x=>x.sourceId&&!this.rows().some(t=>t.id===x.sourceId&&isTravelCash(t)&&t.expense===x.amount&&t.date===x.date));const conflicts=sourceConflicts(p,this.rows());
 this.open(p.name,`<p><strong>${displayPlate(p.plate)}</strong> · ${esc(p.date)} · ${p.closed?'Selesai':'Aktif'} <button class="text-btn" data-rc-action="fleet" data-id="${esc(p.plate)}">Lihat Armada ↗</button></p><div class="rc-detail-metrics"><div><span>Uang jalan</span><strong>${money(m.funded)}</strong></div><div><span>Rit selesai${p.target===null?'':' / target'}</span><strong>${m.verified}${p.target===null?'':' / '+p.target}</strong><small>${p.target===null?'Tanpa target rit':(m.excess?`Rit Lebih ${m.excess}`:`sisa ${m.remaining} rit`)}</small></div><div><span>${m.shortfall?'Kekurangan dana':'Sisa dana'}</span><strong>${m.balance===null?'—':money(m.shortfall||m.balance)}</strong><small>${m.shortfall?'Pendanaan kurang '+money(m.shortfall):m.accounted===null?'Tanpa tarif per rit':'Terpakai '+money(m.accounted)}</small></div></div>${missing.length?'<p class="rc-warning">Rincian uang jalan berbeda dari catatan pendanaan. Periksa rincian sebelum menyelesaikan kontrol.</p>':''}${!p.closed?`<div class="rc-detail-actions"><button class="btn primary" data-rc-action="record-rit" data-id="${esc(id)}">+ Catat rit selesai</button><button class="btn" data-rc-action="edit-simple" data-id="${esc(id)}">Ubah uraian / target</button></div>`:''}
 <section class="rc-detail-section rc-order-section"><div class="rc-section-head"><div><h3>Catatan rit selesai</h3><p class="rc-footnote">Daftar order: ${num((p.actuals||[]).length)} order · ${displayPlate(p.plate)} · hanya order pada kontrol ini</p></div>${!p.closed?`<button class="btn small" data-rc-action="record-rit" data-id="${esc(id)}">+ Tambah order</button>`:''}</div><div class="rc-table-wrap"><table class="rc-order-table"><thead><tr><th>Tanggal</th><th>Uraian order</th><th>Jumlah rit</th><th>Tarif per rit</th><th></th></tr></thead><tbody>${(p.actuals||[]).map(x=>`<tr data-order-id="${esc(x.id)}"><td>${esc(x.date)}</td><td><strong>${esc(x.description)}</strong><br><small class="muted">${x.updatedBy?'Diubah '+esc(x.updatedBy):'Dicatat '+esc(x.by)}</small></td><td>${num(x.rit)} rit</td><td>${x.ritRate===undefined?(p.rate===null?'—':money(p.rate)):money(x.ritRate)}</td><td>${!p.closed?`<div class="rc-order-actions"><button class="btn small" data-rc-action="edit-rit" data-id="${esc(id)}" data-entry="${esc(x.id)}">Edit</button><button class="text-btn negative" data-rc-action="void-rit" data-id="${esc(id)}" data-entry="${esc(x.id)}">Hapus</button></div>`:'<span class="rc-tag">Selesai</span>'}</td></tr>`).join('')||'<tr><td colspan="5">Belum ada order pada kontrol ini. Gunakan Tambah order untuk mencatat rit yang sudah dijalankan.</td></tr>'}</tbody></table></div>${p.closed?'<p class="rc-footnote">Kontrol sudah diselesaikan. Order ditampilkan sebagai riwayat dan tidak dapat diubah.</p>':''}${p.proofs.length?`<h4>Bukti rit sebelumnya</h4><ul class="rc-records">${p.proofs.map(x=>`<li><div><strong>${esc(x.reference)}</strong><span>${esc(x.date)} · ${esc(x.status)}</span><a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">Buka bukti</a></div>${!p.closed&&x.status==='pending'?`<button class="btn" data-rc-action="review" data-id="${esc(id)}" data-proof="${esc(x.id)}" data-status="verified">Setujui</button><button class="text-btn" data-rc-action="review" data-id="${esc(id)}" data-proof="${esc(x.id)}" data-status="rejected">Tolak</button>`:''}</li>`).join('')}</ul>`:''}</section> <section class="rc-detail-section"><h3>Rincian uang jalan</h3><ul class="rc-records">${p.payments.map(x=>{
 const row=this.rows().find(t=>t.id===x.sourceId);
 return `<li><div><strong>${esc(row?.description||x.reference)}</strong><span>${esc(row?row.date||'Tanpa tanggal':x.date)}${row?.period?' · '+esc(row.period):''}</span><span>${row&&row.expense===null?'Nominal belum diisi':money(row?.expense??x.amount)}${row?.customer?' · '+esc(row.customer):''}</span>${row?.rit?'<span>Rit pada catatan asal: '+num(row.rit)+'</span>':''}</div>${row&&this.isSharedWorkspace()&&!p.closed?`<button class="text-btn" data-rc-action="edit-cash" data-id="${esc(p.id)}" data-source="${esc(row.id)}">Koreksi</button>`:''}</li>`;
 }).join('')||'<li>Belum ada uang jalan terhubung.</li>'}</ul></section>
${conflicts.length&&!p.closed?`<p class="rc-warning">Sumber revenue lama berubah atau tidak tersedia. <button class="text-btn" data-rc-action="reconcile" data-id="${esc(id)}">Periksa tautan lama</button></p>`:''}${p.closed?`<p class="rc-footnote">Diselesaikan: ${esc(p.closed.note)}</p>`:`<button class="btn" data-rc-action="close" data-id="${esc(id)}">Selesaikan kontrol</button>`}`);}
 recordForm(id='',values={},entryId=''){const selected=this.data.packages.find(p=>p.id===id),entry=entryId?(selected?.actuals||[]).find(x=>x.id===entryId):null;if(entryId&&!entry)return this.toast('Catatan rit tidak ditemukan. Muat ulang kontrol.');const editing=Boolean(entry),draft=editing?{...entry,...values}:values,plate=editing?selected.plate:draft.plate||selected?.plate||(this.filter==='all'?this.plates[0]:this.filter);const eligible=editing?[selected]:this.data.packages.filter(p=>p.plate===plate&&!p.closed).sort((a,b)=>b.date.localeCompare(a.date)||a.id.localeCompare(b.id));const p=eligible.find(p=>p.id===id)||eligible[0];
 const orderType=draft.orderType||(editing?'legacy':'');
 this.form(editing?'Edit catatan rit selesai':'Input ritase yang sudah dijalankan',{id:p?.id||''},editing?'edit-rit':'record-rit',`<div class="rc-form-grid">${label('Uraian',`<select name="orderType" required><option value="">Pilih order</option>${entry?.ritRate===undefined&&editing?`<option value="legacy" ${orderType==='legacy'?'selected':''}>Uraian sebelumnya</option>`:''}${Object.keys(RIT_ORDER_RATES).map(name=>`<option value="${name}" ${orderType===name?'selected':''}>${name}</option>`).join('')}<option value="custom" ${orderType==='custom'?'selected':''}>Lainnya</option></select>`)}${label('Tanggal rit',input('date',draft.date||today(),`type="date" min="${p?.date||''}" max="${today()}" required`))}${label('Armada',`<select name="plate" ${editing?'disabled':''}>${this.plates.map(v=>`<option value="${v}" ${v===plate?'selected':''}>${displayPlate(v)}</option>`).join('')}</select>`)}${label('Ritase sudah dijalankan',input('rit',draft.rit??1,`type="number" min="1" step="1" required`))}</div><div class="rc-form-grid" data-rc-order-fields>
 ${label('Uraian order',input('description',draft.description||'','maxlength="500" required'))}
 ${label('Tarif per rit','<input data-preset-rit-rate readonly placeholder="Pilih order">')}
 ${label('Tarif per rit (Rp)',input('ritRate',draft.ritRate??'','type="number" min="1" max="1000000000" step="1" required'))}
 </div>${label('Uang jalan',`<select name="fundingPackage" ${editing?'disabled':'required'}><option value="">Pilih uang jalan</option>${eligible.map(x=>`<option value="${esc(x.id)}" ${x.id===p?.id?'selected':''}>${esc(x.date)} · ${esc(x.name)} · ${money(packageSummary(x,this.data).funded)}</option>`).join('')}</select>`)}${editing?`<input type="hidden" name="entryId" value="${esc(entry.id)}">`:''}${p?this.fundingComparison(p):'<p class="rc-warning">Belum ada uang jalan aktif untuk armada ini.</p>'}<p class="rc-footnote">${editing?'Armada dan uang jalan mengikuti kontrol yang dipilih. Perubahan uraian, tanggal, dan jumlah rit memperbarui catatan ini beserta sisa dananya.':'Isi uraian dan jumlah ritase yang sudah dijalankan.'}</p>`);
 this.toggleOrderFields(this.dialog.querySelector('form'));
 this.dialog.querySelector('[type="submit"]').disabled=!p||Boolean(editing&&p.closed);
 }
 fundingComparison(p){const m=packageSummary(p,this.data);return `<section class="rc-input-comparison" aria-label="Uang jalan dan realisasi rit"><div><span>Uang jalan sudah diberikan</span><strong>${money(m.funded)}</strong><small>${esc(p.date)} · ${displayPlate(p.plate)}</small></div><div><span>Ritase sudah dijalankan</span><strong>${m.verified}${p.target===null?'':' / '+p.target} rit</strong><small>${p.target===null?'Tanpa target rit':(m.excess?`Rit Lebih ${m.excess}`:`Sisa ${m.remaining} rit`)}</small></div><div><span>${m.shortfall?'Kekurangan dana':'Sisa dana saat ini'}</span><strong>${m.balance===null?'—':money(m.shortfall||m.balance)}</strong><small>${m.accounted===null?'Setelah '+m.verified+' rit dijalankan':'Terpakai '+money(m.accounted)}</small></div></section>`;}
 toggleOrderFields(form){
 const type=form.elements.orderType.value;
 const description=form.elements.description,rate=form.elements.ritRate;
 description.closest('label').hidden=description.disabled=type!=='custom'&&type!=='legacy';
 rate.closest('label').hidden=rate.disabled=type!=='custom';
 const presetRate=form.querySelector('[data-preset-rit-rate]');
 presetRate.closest('label').hidden=type==='custom'||type==='legacy';
 presetRate.value=Object.hasOwn(RIT_ORDER_RATES,type)?money(RIT_ORDER_RATES[type]):'';
 }
 changeRecordForm(e){
 const f=e.target.closest('[data-rc-form="record-rit"],[data-rc-form="edit-rit"]');
 if(!f)return;
 if(e.target.name==='orderType')this.toggleOrderFields(f);
 if(f.dataset.rcForm!=='record-rit'||!['plate','fundingPackage'].includes(e.target.name))return;
 const values=Object.fromEntries(new FormData(f));
 values.description=f.elements.description.value;
 values.ritRate=f.elements.ritRate.value;
 this.recordForm(e.target.name==='fundingPackage'?values.fundingPackage:'',values);
 }
 incompleteCash(rows){
 if(!rows.length)return '';
 return `<section class="panel section-gap"><div class="rc-section-head"><h3>Uang jalan perlu dilengkapi</h3><span>${rows.length} catatan</span></div><div class="rc-table-wrap"><table><thead><tr><th>Tanggal / periode</th><th>Armada</th><th>Uraian</th><th>Nominal</th><th></th></tr></thead><tbody>${rows.map(row=>`<tr><td>${esc(row.date||'Tanpa tanggal')}<br>${esc(row.period)}</td><td>${displayPlate(row.plate)}</td><td>${esc(row.description)}${row.customer?'<br>'+esc(row.customer):''}</td><td>${row.expense===null?'Belum diisi':money(row.expense)}</td><td>${this.isSharedWorkspace()?`<button class="text-btn" data-rc-action="edit-cash" data-source="${esc(row.id)}">Lengkapi</button>`:''}</td></tr>`).join('')}</tbody></table></div></section>`;
 }
 cashForm(row,linked){
 const plate=row?.plate||(this.filter==='all'?this.plates[0]:this.filter);
 const target=Math.min(100,Number(row?.description.match(/(\d+)\s*rit\b/i)?.[1])||row?.rit||fiveRitCash.target);
 const unit=(row?.expense??fiveRitCash.amount)/target;
 const presetFields=row?'':' readonly';
 this.form(row?'Koreksi uang jalan':'Tambah uang jalan',{id:linked?.id||''},'save-cash',`
 ${row?`<input type="hidden" name="sourceId" value="${esc(row.id)}">`:''}
 ${row?'':label('Pilihan uang jalan',`<select data-cash-choice><option value="five">Uang jalan 5 rit (${money(fiveRitCash.amount)})</option><option value="custom">Lainnya (isi sendiri)</option></select>`)}
 <div class="rc-form-grid">
 ${label('Armada',`<select name="plate" ${row?'disabled':''}>${this.plates.map(v=>`<option value="${v}" ${v===plate?'selected':''}>${displayPlate(v)}</option>`).join('')}</select>`)}
 ${label('Tanggal',input('date',row?row.date||'':today(),`type="date" max="${today()}" required`))}
 ${label('Uraian',input('description',row?.description??fiveRitCash.description,'required maxlength="500"'+presetFields))}
 ${label('Nominal (Rp)',input('amount',row?.expense??(row?'':fiveRitCash.amount),'type="number" min="1" max="10000000000000" step="1" required'+presetFields))}
 ${linked?'':label('Target rit',input('target',target,'type="number" min="1" max="100" step="1" required'+presetFields))+label('Tarif per rit (Rp)',input('rate',Number.isSafeInteger(unit)&&unit>0&&unit<=1e9?unit:fiveRitCash.rate,'type="number" min="1" max="1000000000" step="1" required'+presetFields))}
 </div>`);
 if(row)return;
 const choice=this.dialog.querySelector('[data-cash-choice]');
 const custom={description:'',amount:''};
 choice.addEventListener('change',()=>{
  const preset=choice.value==='five';
  for(const name of ['target','rate']){
   const field=choice.form.elements.namedItem(name);
   field.closest('label').hidden=!preset;
   field.disabled=!preset;
  }
  for(const name of Object.keys(custom)){
   const field=choice.form.elements.namedItem(name);
   if(preset)custom[name]=field.value;
   field.value=preset?fiveRitCash[name]:custom[name];
   field.readOnly=preset;
  }
 });
 }
 async save(command,notify=true){
 if(this.busy)throw Error('Penyimpanan sedang berlangsung.');
 this.busy=true;
 try{
  const input={revision:this.data.revision,command};
  if(!this.isSharedWorkspace())Object.assign(input,{transactions:this.rows(),fleet:this.getState().fleet,deletedTransactionIds:removedTransactionIds(this.getState())});
  this.data=await this.api('rit-control','PUT',input);
  if(this.data.workspace)this.onWorkspace(this.data.workspace);
  this.paint();if(notify)this.toast('Kontrol Rit tersimpan.');
 }finally{this.busy=false;}
 }
 async click(e){
 const b=e.target.closest('[data-rc-action]');if(!b)return;e.preventDefault();
 const a=b.dataset.rcAction,id=b.dataset.id,p=this.data?.packages.find(x=>x.id===id);
 if(a==='dismiss'){this.dialog.close();return;}
 if(this.busy)return;
 if(a==='refresh'){await this.load();return;}
 if(!this.data)return;
 if(a==='fleet'){this.dialog.close();this.onNavigate({plate:id});return;}
 if(a==='new-cash'){this.cashForm();return;}
 if(a==='edit-cash'){
  const row=this.rows().find(t=>t.id===b.dataset.source);
  if(row)this.cashForm(row,p);
  return;
 }
 if(a==='pdf'||a==='print'){
 b.disabled=true;
 try{
 const filters={plate:this.filter,period:this.period,status:this.view};
 await printRit({packages:selectedControls(this.data,filters),state:this.data,scope:ritReportScope(filters),plate:filters.plate});
 }catch(err){this.toast(err.message);}finally{b.disabled=false;}return;
 }
 if(a==='completed-summary'){
 const packs=this.data.packages.filter(p=>this.visible(p)&&(this.view==='all'||(this.view==='closed'?Boolean(p.closed):!p.closed))),rows=completedOrderSummary(packs);
 this.open('Rekap rit selesai',`<p>${this.filter==='all'?'Semua armada':displayPlate(this.filter)} · ${this.period==='all'?'Seluruh periode uang jalan':esc(monthLabel(this.period))} · ${this.view==='all'?'Semua status':this.view==='closed'?'Selesai':'Aktif'}</p><p>Total <strong>${num(rows.reduce((n,x)=>n+x.rit,0))} rit</strong></p><div class="rc-table-wrap"><table><thead><tr><th>Uraian order</th><th>Rit selesai</th></tr></thead><tbody>${rows.map(x=>`<tr><td>${esc(x.description)}</td><td>${num(x.rit)} rit</td></tr>`).join('')||'<tr><td colspan="2">Belum ada rit selesai sesuai filter.</td></tr>'}</tbody></table></div><p class="rc-footnote">Dikelompokkan berdasarkan uraian order yang sama, tanpa membedakan huruf besar dan kecil. Periode mengikuti tanggal uang jalan.</p>`);
 }
 else if(a==='detail')this.detail(id);
 else if(a==='record-rit')this.recordForm(p?.id);
 else if(a==='edit-simple'&&p)this.form('Ubah kontrol rit',p,a,`<div class="rc-form-grid">${label('Uraian',input('name',p.name,'required maxlength="200"'))}${label('Tanggal mulai',input('date',p.date,'type="date" disabled'))}${label('Armada',input('plate',displayPlate(p.plate),'disabled'))}${label('Target rit',input('target',p.target??'','type="number" min="1" max="100" step="1"'+(p.target===null?'':' required')))}${label('Uang jalan per rit (Rp)',input('rate',p.rate??'','type="number" min="1" max="1000000000" step="1"'+(p.target===null?'':' required')))}</div><p class="rc-footnote">Tanggal dan armada mengikuti catatan uang jalan.</p>`);
 else if(a==='delete-package'&&p)this.form('Hapus kontrol rit',p,a,`<p>${esc(p.name)} · ${displayPlate(p.plate)}</p><p>Kontrol ini dikeluarkan dari daftar dan perhitungan; riwayatnya tetap masuk cadangan kontrol. Rincian uang jalan tetap tersimpan dalam riwayat.</p>${label('Alasan penghapusan',input('note','','required maxlength="1000"'))}<label class="rc-confirm"><input type="checkbox" required> Hapus kontrol rit ini</label>`);
 else if(a==='edit-rit'&&p)this.recordForm(p.id,{},b.dataset.entry);
 else if(a==='void-rit'&&p){const entry=(p.actuals||[]).find(x=>x.id===b.dataset.entry);if(!entry)return this.toast('Order tidak ditemukan. Muat ulang kontrol.');this.form('Hapus order',p,a,`<p><strong>${esc(entry.description)}</strong> · ${esc(entry.date)} · ${num(entry.rit)} rit</p>${label('Alasan penghapusan',input('note','','required maxlength="1000"'))}<input type="hidden" name="entryId" value="${esc(entry.id)}"><label class="rc-confirm"><input type="checkbox" required> Hapus order ini</label><p class="rc-footnote">Rit dan sisa dana akan dihitung ulang. Riwayat order tetap disimpan dalam cadangan kontrol.</p>`);}
 else if(a==='close'&&p)this.form('Selesaikan kontrol',p,a,`<p>Rit selesai ${packageSummary(p,this.data).verified}${p.target===null?' rit.':' / '+p.target+'. Sisa dana '+money(packageSummary(p,this.data).balance)+'.'}</p>${label('Catatan penyelesaian',input('note','','required maxlength="1000"'))}<label class="rc-confirm"><input type="checkbox" required> Saya telah memeriksa rit dan uang jalan. Catatan akan dikunci.</label>`);
 else if(a==='reconcile'&&p)this.form('Periksa tautan revenue lama',p,a,`<p class="rc-footnote">Tautan revenue lama disimpan terpisah dari rit selesai. Gunakan 0 untuk melepas sumber yang sudah tidak ada setelah pembaruan Query1.</p>${p.sources.map(x=>label(esc(x.row.description),input('source:'+x.row.id,Math.min(x.rit,this.rows().find(t=>t.id===x.row.id)?.rit||0),'type="number" min="0" step="1" required'))).join('')}`);
 else if(a==='review'&&p){try{b.disabled=true;await this.save({type:'review',packageId:id,proofId:b.dataset.proof,status:b.dataset.status});this.detail(id);}catch(err){this.toast(err.message);}finally{b.disabled=false;}}
 else if(a==='export'){const url=URL.createObjectURL(new Blob([JSON.stringify(this.data,null,2)],{type:'application/json'}));const link=document.createElement('a');link.href=url;link.download='jbt-kontrol-rit-'+today()+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}}
 async submit(e){const form=e.target.closest('[data-rc-form]');if(!form)return;e.preventDefault();const fd=new FormData(form),command={type:form.dataset.rcForm,packageId:form.dataset.id};for(const [k,v]of fd)command[k]=v;for(const k of ['rit','target','rate','amount','ritRate'])if(fd.has(k))command[k]=fd.get(k)===''?null:Number(fd.get(k));if(command.orderType==='legacy')delete command.orderType;if(command.type==='reconcile')command.sources=[...fd].filter(([k])=>k.startsWith('source:')).map(([k,v])=>({id:k.slice(7),rit:Number(v)}));if(command.type==='record-rit'){command.packageId=fd.get('fundingPackage');delete command.fundingPackage;}const button=form.querySelector('[type="submit"]');button.disabled=true;try{await this.save(command);if(command.type==='delete-package')this.dialog.close();
 else if(command.type==='save-cash'){
  const audit=this.data.audit[0],sourceId=command.sourceId||audit.id;
  const p=this.data.packages.find(item=>item.payments.some(pay=>pay.sourceId===sourceId));
  if(p){this.filter=p.plate;this.period='all';this.view='active';this.paint();this.detail(p.id);}
  else this.dialog.close();
 }else this.detail(command.packageId);}catch(err){form.querySelector('.rc-form-error').textContent=err.message;}finally{button.disabled=false;}}
}
