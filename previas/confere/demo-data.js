'use strict';
// [PRÉVIA DO PORTFÓLIO] Únicas alterações neste arquivo: os nomes dos dois primeiros produtos e um código
// de produto (SKU) foram trocados por nomes genéricos. O simulador (pedidos, fotos, devoluções) não mudou.
// Intentionally ephemeral: no backend, cookies, localStorage, IndexedDB or service worker.
window.DemoStore = (() => {
 const now=()=>new Date().toISOString().slice(0,19).replace('T',' ');
 const item=(name,sku,quantity,units_per_item=1)=>({name,sku,quantity,units_per_item});
 const orders=[
  {id:1,order_sn:'DEMO2610091234',package_no:'PACOTE-DEMO-01',tracking:'BRDEMO1234',units:2,items:[item('Produto de exemplo A','DEMO-A',2)]},
  {id:2,order_sn:'DEMO2610095678',package_no:'PACOTE-DEMO-02',tracking:'BRDEMO5678',units:3,items:[item('Kit de exemplo com 3 unidades','DEMO-KIT3',1,3)]},
  {id:3,order_sn:'DEMO2610099012',package_no:'PACOTE-DEMO-03',tracking:'BRDEMO9012',units:1,items:[item('Produto avulso de exemplo','DEMO-AVULSO',1)]},
 ].map(o=>({...o,status:'pending',platform_status:'READY_TO_SHIP',fingerprint:'demo-content-'+o.id,photos:[],returns:[]}));
 const returns=[];
 function order(id) {
  const o=orders.find(o=>String(o.id)===String(id));
  if(!o)throw new Error('Pedido de exemplo não encontrado.');
  return o;
 }
 return {async request(action,data,params={}) {
  switch(action) {
   case 'session':return {user:{id:1,name:'Equipe Demo',role:'admin'},csrf:'demo',demo:true};
   case 'dashboard':return {pending:orders.filter(o=>o.units>=2 && o.status==='pending').length,verified:orders.filter(o=>o.status==='verified').length,returns:returns.filter(r=>r.status!=='closed').length,photos:orders.reduce((n,o)=>n+o.photos.length,0),backup_days:30,last_backup:null};
   case 'orders': {
    const q=String(params.q||'').trim().toUpperCase();
    let rows=orders.filter(o=>{
     if(q) {
      const codes=[o.order_sn,o.tracking,o.package_no].map(c=>c.toUpperCase());
      return params.exact==='1'?codes.includes(q):codes.some(c=>c===q || (q.length>=4 && c.endsWith(q)));
     }
     return params.filter==='all' || (params.filter==='verified'?o.status==='verified':o.units>=2 && o.status==='pending');
    });
    const total=rows.length, page=Math.max(1,Number(params.page)||1);
    return {rows:structuredClone(rows.slice((page-1)*30,page*30)),total};
   }
   case 'order': return structuredClone(order(params.id));
   case 'photo': {
    const o=order(data.get('order_id')),photo=data.get('photo'),id=data.get('photo_id');
    if(o.photos.some(p=>p.id===id))return {ok:true};
    if(orders.reduce((n,o)=>n+o.photos.length,0)>=20)throw new Error('Limite de 20 fotos de teste. Reinicie a demonstração para liberar a memória.');
    if(!(photo instanceof Blob) || !photo.type.startsWith('image/') || !photo.size || photo.size>8*1024*1024)throw new Error('Foto inválida ou maior que 8 MB.');
    if(data.get('fingerprint')!==o.fingerprint)throw new Error('Pedido alterado. Abra-o novamente.');
    const kind=data.get('kind');
    if(!['shipment','return'].includes(kind))throw new Error('Tipo de foto inválido.');
    o.photos.push({id,url:URL.createObjectURL(photo),kind,fingerprint:o.fingerprint,created_at:now()});
    return {ok:true};
   }
   case 'confirm': {
    const o=order(data.id);
    if(!o.photos.some(p=>p.kind==='shipment' && p.fingerprint===o.fingerprint))throw new Error('Adicione uma foto de envio antes de concluir.');
    o.status='verified';return {ok:true};
   }
   case 'returns':return structuredClone(returns);
   case 'return_create': {
    const o=order(data.order_id),reason=String(data.reason||'').trim();
    if(!reason)throw new Error('Informe o motivo.');
    const r={id:returns.length+1,order_id:o.id,order_sn:o.order_sn,reason,status:'expected',notes:'',created_at:now()};
    returns.unshift(r);o.returns.unshift(r);return {ok:true};
   }
   case 'return_update': {
    const r=returns.find(r=>String(r.id)===String(data.id));
    if(!r)throw new Error('Devolução não encontrada.');
    const next={expected:'received',received:'reviewing',reviewing:'closed'};
    if(data.status!==r.status && data.status!==next[r.status])throw new Error('Etapa inválida.');
    r.status=data.status;r.notes=String(data.notes||'');return {ok:true};
   }
   default:throw new Error('Este recurso será ativado na versão com banco de dados.');
  }
 }};
})();
