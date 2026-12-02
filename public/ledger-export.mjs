import {isSharedTransaction,plates,fleetLedgerRows,fleetTotals,totals,displayPlate,clientName,categoryLabel,today} from './domain.mjs';
import {financialLabel} from './labels.mjs';
const escape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const headers=['Tanggal','Periode','Armada','Keterangan','Jenis','Kategori','Klien','Revenue (Rp)','Expenses (Rp)','Rit'];
export function ledgerExportData(rows,{vehicleIncome=false}={}){return {headers:[...headers],body:rows.map(t=>[t.date||'',t.period, isSharedTransaction(t)&&!vehicleIncome?'Semua armada':displayPlate(t.plate),t.description,financialLabel(t.type),financialLabel(categoryLabel(t.category)),clientName(t.customer),t.income,t.expense,t.rit||0]),summary:totals(rows)};}
const loaded=new Map();
async function script(path){if(!loaded.has(path))loaded.set(path,new Promise((resolve,reject)=>{const el=document.createElement('script');el.src=path;el.onload=resolve;el.onerror=()=>{loaded.delete(path);el.remove();reject(Error('Komponen ekspor belum dapat dimuat. Coba lagi.'));};document.head.append(el);}));return loaded.get(path);}
function detailSheet(x,data,title,scope,note=''){const sheet=x.utils.aoa_to_sheet([['PT JAYA BINTANG TERANG'],[title],[scope],[`${data.body.length} transaksi sesuai filter`],[note],data.headers,...data.body,[],['TOTAL','','','','','','',data.summary.income,data.summary.expense],['SELISIH','','','','','','',data.summary.income-data.summary.expense]]);sheet['!cols']=[{wch:13},{wch:23},{wch:17},{wch:55},{wch:15},{wch:25},{wch:32},{wch:20},{wch:20},{wch:9}];sheet['!autofilter']={ref:`A6:J${6+data.body.length}`};for(let i=7;i<=6+data.body.length;i++)for(const col of ['H','I'])if(sheet[col+i]?.t==='n')sheet[col+i].z='#,##0';return sheet;}
export async function excelWorkbook(rows,scope){await script('/vendor/exports/xlsx.min.js');const x=globalThis.XLSX,book=x.utils.book_new();x.utils.book_append_sheet(book,detailSheet(x,ledgerExportData(rows),'Buku transaksi',scope),'Buku Transaksi');return x.write(book,{bookType:'xlsx',type:'array'});}
export function fleetExportData(rows){const data=ledgerExportData(fleetLedgerRows(rows),{vehicleIncome:true});data.headers[7]='Revenue bagi hasil (Rp)';data.headers[8]='Biaya armada (Rp)';data.headers[9]='Rit bagi hasil';return data;}
export async function fleetWorkbook(rows,units=plates,scope='Seluruh periode'){await script('/vendor/exports/xlsx.min.js');const x=globalThis.XLSX,book=x.utils.book_new(),note='Revenue Armada berasal dari Revenue Bagi Hasil. Biaya Armada tidak menghitung Bagi Hasil atau Uang jalan. Revenue untuk Semua armada tidak dialokasikan ke mobil. Gaji dibagi menurut laba positif bulanan sebelum gaji.';
 const summaries=units.map(plate=>{const t=fleetTotals(rows.filter(r=>r.plate===plate));return [displayPlate(plate),t.income,t.expense,t.income-t.expense,t.rit];});
 const all=summaries.reduce((a,r)=>a.map((n,i)=>n+r[i+1]),[0,0,0,0]);const summary=x.utils.aoa_to_sheet([['PT JAYA BINTANG TERANG'],['Ringkasan Armada'],[scope],[note],[],['Armada','Revenue bagi hasil (Rp)','Biaya armada (Rp)','Selisih (Rp)','Rit bagi hasil'],...summaries,[],['TOTAL',...all]]);summary['!cols']=[{wch:19},{wch:27},{wch:25},{wch:25},{wch:17}];summary['!autofilter']={ref:`A6:E${6+units.length}`};for(let i=7;i<=6+units.length;i++)for(const col of ['B','C','D'])summary[col+i].z='#,##0';x.utils.book_append_sheet(book,summary,'Ringkasan Armada');
 for(const plate of units){const source=rows.filter(t=>t.plate===plate).slice().sort((a,b)=>(b.date||'').localeCompare(a.date||'')||a.id.localeCompare(b.id));x.utils.book_append_sheet(book,detailSheet(x,fleetExportData(source),'Keuangan Armada · '+displayPlate(plate),scope,note),displayPlate(plate));}return x.write(book,{bookType:'xlsx',type:'array'});}
const ledgerColumns = [
  {width:19}, {width:24}, {width:23}, {width:55}, {width:19},
  {width:27}, {width:35}, {width:28,money:true}, {width:28,money:true}, {width:11,number:true},
];
const fleetColumns = [
  ledgerColumns[0], {width:99}, ledgerColumns[4], ledgerColumns[5], ledgerColumns[6],
  {...ledgerColumns[7],dashWhenEmpty:true}, ledgerColumns[8], {width:14,number:true,dashWhenEmpty:true},
];
const formatDate = value => String(value ?? '').replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$3-$2-$1');
const sortedFleetRows = (rows,plate) => rows.filter(t=>t.plate===plate)
  .sort((a,b)=>Number(!a.date)-Number(!b.date)||(a.date||'').localeCompare(b.date||'')||a.id.localeCompare(b.id));

function fleetReportSections(rows,units,period) {
  return units.map(plate => {
    const data = fleetExportData(sortedFleetRows(rows,plate));
    const visible = [0,3,4,5,6,7,8,9];
    return {
      title:'Keuangan Armada - '+displayPlate(plate),
      scope:period,
      fleet:true,
      data:{
        ...data,
        headers:visible.map(index=>data.headers[index]),
        body:data.body.map(row=>visible.map(index=>index===0?formatDate(row[index]):row[index])),
      },
    };
  });
}

function reportTable(section, money) {
  const {data,fleet} = section;
  const columns = fleet ? fleetColumns : ledgerColumns;
  const leadingColumns = columns.length-3;
  const body = data.body.map(row=>row.map((value,index)=>{
    const column = columns[index];
    if(column.dashWhenEmpty && !value) return '-';
    return column.money ? money(value) : value;
  }));
  return {
    columns, leadingColumns, body,
    income:fleet && !data.summary.income ? '-' : money(data.summary.income),
    expense:money(data.summary.expense),
    difference:money(data.summary.income-data.summary.expense),
    rit:fleet ? data.summary.rit || '-' : '',
  };
}

function printDateLine(section) {
  return section.fleet
    ? 'Tanggal cetak '+formatDate(today())
    : `${section.data.body.length} transaksi sesuai filter · ${today()}`;
}

async function pdfReports(sections,reportTitle) {
  await script('/vendor/exports/jspdf.umd.min.js');
  await script('/vendor/exports/jspdf.plugin.autotable.min.js');
  const {jsPDF} = globalThis.jspdf;
  const doc = new jsPDF({orientation:'landscape',unit:'mm',format:'a4'});
  const money = value => value===null ? 'Belum diisi' : Number(value).toLocaleString('id-ID');
  for(const [index,section] of sections.entries()) {
    if(index) doc.addPage();
    const {data,title,scope} = section;
    const table = reportTable(section,money);
    doc.setFontSize(16);
    doc.setTextColor(23,54,93);
    doc.text('PT JAYA BINTANG TERANG',14,15);
    doc.setFontSize(12);
    doc.text(title,14,23);
    doc.setFontSize(9);
    const scopeLines = doc.splitTextToSize(scope,269);
    doc.text(scopeLines,14,30);
    const start = 34+scopeLines.length*4;
    doc.text(printDateLine(section),14,start);
    const tableOptions = {
      margin:{top:14,bottom:16,left:14,right:14},
      styles:{fontSize:7,cellPadding:2,overflow:'linebreak',textColor:[33,56,84]},
      columnStyles:Object.fromEntries(table.columns.map((column,index)=>[
        index,{cellWidth:column.width,...(column.money||column.number?{halign:'right'}:{})},
      ])),
    };
    doc.autoTable({
      ...tableOptions,
      startY:start+4,head:[data.headers],body:table.body,
      headStyles:{fillColor:[23,54,93]},
    });
    // Lay out both totals as one block so a page boundary cannot split them.
    doc.autoTable({
      ...tableOptions,
      columns:data.headers,
      startY:doc.lastAutoTable.finalY,
      showHead:'never',
      pageBreak:'avoid',
      body:[
        [{content:'TOTAL',colSpan:table.leadingColumns},table.income,table.expense,table.rit],
        [{content:'SELISIH',colSpan:table.leadingColumns},{content:table.difference,colSpan:3,styles:{halign:'left'}}],
      ],
      theme:'plain',
      bodyStyles:{fillColor:[234,240,247],textColor:[23,54,93],fontStyle:'bold'},
    });
  }
  const pages = doc.getNumberOfPages();
  for(let i=1;i<=pages;i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(83,104,129);
    doc.text(`${reportTitle} - Halaman ${i} / ${pages}`,14,202);
  }
  return doc.output('arraybuffer');
}
export async function pdfDocument(rows,scope) {
  return pdfReports([{title:'Buku transaksi',scope,data:ledgerExportData(rows)}],'Buku transaksi');
}
function printReportHtml(section) {
  const {data,title,scope,fleet} = section;
  const money = value => value===null ? 'Belum diisi' : 'Rp '+Number(value).toLocaleString('id-ID');
  const table = reportTable(section,money);
  const totalWidth = table.columns.reduce((total,column)=>total+column.width,0);
  const widths = fleet ? `<colgroup>${table.columns.map(column=>`<col style="width:${100*column.width/totalWidth}%">`).join('')}</colgroup>` : '';
  const rows = table.body.map(row=>`<tr>${row.map((value,index)=>`<td class="${index>=table.leadingColumns?'number':''}">${escape(value)}</td>`).join('')}</tr>`).join('');
  return `<header><strong>PT JAYA BINTANG TERANG</strong><h1>${escape(title)}</h1><p>${escape(scope)}</p><p>${escape(printDateLine(section))}</p></header>
<table>${widths}<thead><tr>${data.headers.map(heading=>`<th>${escape(heading)}</th>`).join('')}</tr></thead>
<tbody>${rows||`<tr><td colspan="${table.columns.length}">Tidak ada transaksi sesuai filter.</td></tr>`}</tbody>
<tfoot><tr><th colspan="${table.leadingColumns}">TOTAL</th><th class="number">${table.income}</th><th class="number">${table.expense}</th><th class="number">${table.rit}</th></tr>
<tr><th colspan="${table.leadingColumns}">SELISIH</th><th colspan="3">${table.difference}</th></tr></tfoot></table>`;
}
export function ledgerPrintHtml(rows,scope) {
  return printReportHtml({data:ledgerExportData(rows),title:'Buku transaksi',scope});
}
export function fleetPrintHtml(rows,units,period) {
  return fleetReportSections(rows,units,period).map(section=>`<section class="fleet-print-unit">${printReportHtml(section)}</section>`).join('');
}
function printHtml(html,title){document.querySelector('.ledger-print-report')?.remove();const el=document.createElement('section');el.className='ledger-print-report';el.innerHTML=html;document.body.append(el);const original=document.title;document.title=title+'-'+today();document.body.classList.add('ledger-printing');const clean=()=>{el.remove();document.body.classList.remove('ledger-printing');document.title=original;window.removeEventListener('afterprint',clean);};window.addEventListener('afterprint',clean);try{window.print();}catch(e){clean();throw e;}}
export function printLedger(rows,scope){printHtml(ledgerPrintHtml(rows,scope),'JBT-Buku-Transaksi');}
export function printFleet(rows,units,period) {
  const name = units.length===1 ? displayPlate(units[0]).replaceAll(' ','-') : 'Semua-Mobil';
  printHtml(fleetPrintHtml(rows,units,period),'JBT-Armada-'+name);
}
