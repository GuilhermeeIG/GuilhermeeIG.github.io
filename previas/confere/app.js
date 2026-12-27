/*
 * PRÉVIA DO PORTFÓLIO · o que foi alterado neste arquivo em relação à demonstração original do projeto.
 * Tudo o mais (telas, busca, câmera, leitura de QR code e código de barras, devoluções) está como no original.
 *
 * 1. Nome da plataforma de vendas trocado por "Loja online" em 4 textos da interface
 *    (tabela de pedidos, selo e aviso da página do pedido, aviso de Devoluções).
 * 2. Nova função demoGuideHTML(): quadro "Sem câmera? Dá para testar mesmo assim." no topo da tela inicial,
 *    com 4 botões de exemplo (1234, 5678, 9012 e 0000). homeHTML() chama essa função logo após o título.
 * 3. Novo botão "Usar foto de exemplo" (data-action="sample-photo") na página do pedido e dentro da
 *    janela da câmera, ao lado de "Tirar foto".
 * 4. Nova função samplePhoto(kind): desenha uma imagem num canvas (em pé no celular, deitada no computador),
 *    gera um JPEG e preenche a mesma variável pendingPhoto que takePhoto() preenche. Daí em diante vale o
 *    fluxo original (prévia da foto -> uploadPhoto() -> "Concluir conferência"). Nesse caminho o botão da
 *    janela se chama "Usar esta foto"; com a câmera de verdade continua "Usar foto de teste", como no original.
 * 5. cameraError(): no modo foto, a mensagem de erro da câmera ganha a frase que aponta para a foto de exemplo.
 * 6. settingsHTML() (tela Configurações): textos reescritos para quem visita a prévia. Título "Como testar",
 *    bloco "Passo a passo" com uma frase a mais sobre o caminho sem câmera, bloco "O que esta demonstração
 *    não tem", aviso de permissão da câmera e frase final sobre a versão completa. O original falava com o
 *    dono da loja ("antes de conectar a operação real", "abra o endereço com HTTPS").
 * 7. Tratador de cliques: dois casos novos, 'sample-photo' e 'demo-search' (preenche a busca, abre Pedidos
 *    e leva o foco do teclado e a rolagem para o resultado).
 * 8. Singular e plural de "unidade" em 4 pontos: tabela de pedidos, página do pedido e janela da câmera
 *    (título pequeno e mensagem). O original escrevia sempre "unidades", mesmo com 1.
 */
'use strict';
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const state = {user:null, csrf:'', filter:'pending', page:1, query:'', exact:false, order:null, summary:null};
let syncRunning=false, syncStop=false;
let renderVersion = 0, cameraVersion = 0, stream = null, scanControls = null, pendingPhoto = null, photoUrl = null, uploading = false, cameraMode = 'scan', scanHandled = false;
const formatDate = (s) => s ? new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Sao_Paulo'}).format(new Date(s.replace(' ','T')+'Z')) : 'Ainda não realizado';
const returnLabels = {expected:'Aguardando chegada',received:'Recebida',reviewing:'Em conferência',closed:'Encerrada'};
const platformLabels = {READY_TO_SHIP:'Liberado para envio',PROCESSED:'Envio preparado',RETRY_SHIP:'Nova tentativa',SHIPPED:'Enviado',COMPLETED:'Concluído',CANCELLED:'Cancelado',TO_RETURN:'Em devolução',UNPAID:'Aguardando pagamento',IN_CANCEL:'Cancelamento em análise'};
function toast(message, error = false) {
  const el = $('#toast'); el.textContent = message; el.className = error ? 'error' : ''; el.hidden = false;
  clearTimeout(toast.timer); toast.timer = setTimeout(() => el.hidden = true, 6500);
}
async function api(action, data, params = {}) {
  return DemoStore.request(action, data, params);
}
async function showLogin() {
  try {const s=await api('session'); state.csrf=s.csrf;} catch {}
  if (!$('#login-dialog').open) $('#login-dialog').showModal();
}
function profile() {
  $('#user-name').textContent=state.user.name; $('#user-role').textContent=state.user.role==='admin'?'Administrador':'Operador';
  $('#avatar').textContent=state.user.name.slice(0,1).toUpperCase();
}
function heading(title, subtitle, action='') {return '<div class="page-heading"><div><p class="eyebrow">SEU DIA, MAIS ORGANIZADO</p><h1>'+title+'</h1><p class="muted">'+subtitle+'</p></div>'+action+'</div>';}
function scanButton(label='Escanear pedido') {return '<button class="button primary" data-action="scan"><span>▣</span>'+label+'</button>';}
function badge(o) {
  if (o.status==='verified') return '<span class="badge green">✓ Conferido</span>';
  if (!['READY_TO_SHIP','PROCESSED','RETRY_SHIP'].includes(o.platform_status)) return '<span class="badge gray">'+esc(platformLabels[o.platform_status] || o.platform_status)+'</span>';
  return '<span class="badge">● Aguardando foto</span>';
}
function ordersTable(rows, compact=false) {
  if (!rows.length) return '<div class="empty"><span class="empty-symbol">✓</span><h3>Nenhum pedido nesta lista</h3><p>Use 1234 ou 5678 para buscar os pedidos fictícios. Etiquetas reais ainda não estão conectadas.</p><a class="button" href="#settings">Como testar →</a></div>';
  return '<div class="table-wrap"><table><thead><tr><th>PEDIDO / PACOTE</th><th>UNIDADES</th><th>CONFERÊNCIA</th>'+(!compact?'<th>RASTREIO</th>':'')+'<th></th></tr></thead><tbody>'+rows.map(o=>'<tr><td><strong>#'+esc(o.order_sn)+'</strong><small>Loja online'+(o.package_no?' · '+esc(o.package_no):'')+'</small></td><td>'+o.units+(o.units===1?' unidade':' unidades')+'</td><td>'+badge(o)+'</td>'+(!compact?'<td>'+esc(o.tracking || 'Aguardando etiqueta')+'</td>':'')+'<td><a class="row-link" href="#order/'+o.id+'" aria-label="Abrir pedido '+esc(o.order_sn)+'">Conferir →</a></td></tr>').join('')+'</tbody></table></div>';
}
function demoGuideHTML() {
  return '<section class="panel demo-guide" aria-labelledby="guide-title"><p class="eyebrow">COMECE POR AQUI</p><h2 id="guide-title">Sem câmera? Dá para testar mesmo assim.</h2>'+
  '<ol class="guide-steps"><li>Escolha um exemplo abaixo. É o mesmo que ir em <strong>Pedidos</strong> e digitar <strong>1234</strong> ou <strong>5678</strong> na busca.</li><li>Clique em <strong>Conferir</strong> para abrir o pedido e ver os produtos.</li><li>Clique em <strong>Usar foto de exemplo</strong>, depois em <strong>Usar esta foto</strong> e, por fim, em <strong>Concluir conferência</strong>.</li></ol>'+
  '<div class="guide-buttons">'+[
    ['1234','Buscar 1234','2 unidades',' primary'],
    ['5678','Buscar 5678','kit com 3',''],
    ['9012','Buscar 9012','1 unidade · não entra na fila de foto',''],
    ['0000','Buscar 0000','não existe','']
  ].map(([q,label,hint,cls])=>'<button class="button'+cls+'" type="button" data-action="demo-search" data-q="'+q+'">'+label+' <small>· '+hint+'</small></button>').join('')+'</div>'+
  '<p class="muted">A leitura da etiqueta pela câmera só funciona em aparelho com câmera, como o celular.</p></section>';
}
function homeHTML(d,list) {
  const first=esc(state.user.name.split(' ')[0]);
  return heading('Tudo pronto para conferir, '+first+'?','Uma foto agora. Mais segurança em cada envio.')+demoGuideHTML()+
  '<div class="stats">'+[
    ['Aguardando foto',d.pending,'Pedidos com 2 ou mais unidades','▣','attention'],
    ['Conferidos',d.verified,'Com foto temporária de teste','✓',''],
    ['Devoluções abertas',d.returns,'Acompanhe até a conferência','↩',''],
    ['Fotos de teste',d.photos,'Temporárias nesta aba','▧','']
  ].map(([title,n,hint,icon,color])=>'<div class="stat"><div class="stat-title">'+title+'<span class="stat-icon">'+icon+'</span></div><div class="stat-number">'+n+'</div><div class="stat-hint '+color+'">'+hint+'</div></div>').join('')+'</div>'+
  '<section class="hero"><div class="hero-copy"><p class="eyebrow">CONFERÊNCIA DE ENVIO</p><h2>Escaneou. Fotografou.<br>Conferiu.</h2><p>Leia a etiqueta, confira os produtos e registre uma foto antes de fechar o pacote.</p><div class="hero-buttons"><button class="button lime" data-action="scan">▣ &nbsp; Escanear pedido <span>→</span></button><a class="button ghost" href="#orders">Digitar pedido / etiqueta</a></div></div><div class="scan-art" aria-hidden="true"><div class="scan-corner"></div><div class="parcel"><div class="parcel-label"><strong>PRONTO PARA CONFERIR</strong><div class="barcode"></div>SEU PEDIDO · SUA EVIDÊNCIA</div></div><div class="proof-chip"><b>✓</b> Tudo no mesmo pedido</div></div></section>'+
  '<div class="section-title"><h3>Simples do começo ao fim</h3><span class="muted">3 passos, mais tranquilidade</span></div><div class="steps">'+[
    ['01','Leia a etiqueta','QR code, código de barras ou número do pedido.'],
    ['02','Mostre os produtos','Fotografe todas as unidades com a etiqueta visível.'],
    ['03','Confirme o envio','Veja a foto junto ao pedido de teste.']
  ].map(([n,t,p])=>'<div class="step"><span class="step-num">'+n+'</span><div><strong>'+t+'</strong><p>'+p+'</p></div></div>').join('')+'</div>'+
  '<div class="section-title"><h3>Próximos da conferência <span class="badge gray">'+d.pending+'</span></h3><a href="#orders">Ver todos os pedidos →</a></div><div class="panel flush">'+ordersTable(list.rows.slice(0,5),true)+'</div>'+
  '<div class="notice demo-help"><strong>Experimente agora:</strong> digite 1234 ou 5678 em Pedidos. Para testar a câmera, abra as etiquetas em outro aparelho.<br><a class="button small" href="etiquetas.html" target="_blank" rel="noopener">Abrir etiquetas de teste ↗</a></div>';
}
function ordersHTML(data) {
 return heading('Seus pedidos','Localize pela etiqueta ou escolha o próximo da fila.',scanButton())+
 '<form class="search-form" id="search-form"><input id="order-search" name="query" value="'+esc(state.query)+'" placeholder="Pedido, rastreio ou últimos 4 caracteres" aria-label="Buscar pedido" minlength="4" maxlength="300"><button class="button primary" type="submit">Buscar pedido</button><button class="button" type="button" data-action="clear-search">Limpar</button></form>'+
 '<div class="tabs">'+[['pending','Aguardando foto'],['verified','Conferidos'],['all','Todos os pedidos']].map(([value,label])=>'<button class="tab '+(state.filter===value?'selected':'')+'" data-filter="'+value+'">'+label+'</button>').join('')+'</div>'+
 (state.exact?'<div class="notice">Busca pelo código completo lido na etiqueta. Confira o número antes de fotografar.</div>':'')+
 (data.total>1 && state.query?'<div class="notice warning">Encontramos '+data.total+' resultados. Selecione o pedido e o pacote corretos.</div>':'')+
 '<p class="count-label">'+data.total+' pacote(s) encontrado(s)</p><div class="panel flush">'+ordersTable(data.rows)+'</div>'+
 (data.total>30?'<div class="pagination"><button class="button" data-page="'+Math.max(1,state.page-1)+'" '+(state.page===1?'disabled':'')+'>← Anterior</button><span>Página '+state.page+'</span><button class="button" data-page="'+(state.page+1)+'" '+(state.page*30>=data.total?'disabled':'')+'>Próxima →</button></div>':'');
}
function detailHTML(o) {
 const valid=o.photos.some(p=>p.kind==='shipment' && p.fingerprint===o.fingerprint);
 const shippable=['READY_TO_SHIP','PROCESSED','RETRY_SHIP'].includes(o.platform_status);
 return '<a class="back" href="#orders">← Voltar aos pedidos</a>'+heading('Pedido #'+esc(o.order_sn),'Confira o pedido e o pacote antes de tirar a foto.',badge(o))+
 '<div class="two-col"><section><div class="panel"><div class="detail-summary"><div><p class="eyebrow">PRODUTOS NESTE PACOTE</p><span class="big-units">'+o.units+'</span> <span class="muted">'+(o.units===1?'unidade física':'unidades físicas')+'</span></div><span class="store-mark">Loja online</span></div>'+
 '<ul class="items">'+o.items.map(i=>'<li><span class="product-icon">▥</span><div class="item-copy"><strong>'+esc(i.name)+'</strong><small>SKU '+esc(i.sku || 'não informado')+' · '+i.quantity+' × '+i.units_per_item+' unidade(s)</small></div><span class="qty">'+(i.quantity*i.units_per_item)+'</span></li>').join('')+'</ul>'+
 '<div class="notice">Pacote: <strong>'+esc(o.package_no || 'não informado')+'</strong><br>Rastreio: <strong>'+esc(o.tracking || 'aguardando etiqueta')+'</strong><br>Situação na loja online: '+esc(platformLabels[o.platform_status] || o.platform_status)+'</div>'+
 '<div class="detail-actions"><button class="button primary" data-action="capture" data-kind="shipment">▧ Adicionar foto do envio</button><button class="button" type="button" data-action="sample-photo" data-kind="shipment">Usar foto de exemplo</button>'+
 '<button class="button" data-action="confirm" '+(!valid || !shippable || o.status==='verified'?'disabled':'')+'>'+(o.status==='verified'?'✓ Conferência concluída':'Concluir conferência')+'</button></div>'+
 '<p class="muted">'+(valid?'A foto está na memória desta aba até recarregar.':'Adicione ao menos uma foto nítida com todos os produtos e a etiqueta.')+'</p></div>'+
 '<div class="panel"><h3>Registrar devolução</h3><p class="muted">Acompanhe a chegada e compare com as fotos do envio.</p><form id="return-create"><label>Motivo<textarea name="reason" maxlength="1000" required placeholder="Ex.: cliente informou falta de um produto"></textarea></label><button class="button" type="submit">Abrir devolução →</button></form></div></section>'+
 '<section><div class="panel"><div class="toolbar"><h3>Evidências do pedido</h3><span class="badge gray">'+o.photos.length+' foto(s)</span></div>'+
 (o.photos.length?'<div class="photos">'+o.photos.map(p=>'<a class="photo-card" href="'+esc(p.url)+'" target="_blank" rel="noopener"><img src="'+esc(p.url)+'" alt="Foto de '+(p.kind==='shipment'?'envio':'devolução')+'" loading="lazy"><small>'+(p.kind==='shipment'?'Envio':'Devolução')+' · '+esc(formatDate(p.created_at))+'</small>'+(p.fingerprint!==o.fingerprint?'<small>Conteúdo anterior à atualização</small>':'')+'</a>').join('')+'</div>':'<div class="empty"><span class="empty-symbol">▧</span><h3>A primeira foto começa aqui</h3><p>Deixe todos os produtos e a etiqueta visíveis.</p></div>')+
 '<p class="privacy-note">Fotos temporárias da demonstração. Não são enviadas ao servidor.</p></div>'+
 (o.returns.length?'<div class="panel"><h3>Devoluções deste pacote</h3>'+o.returns.map(r=>returnCard(r)).join('')+'<button class="button full" data-action="capture" data-kind="return">Adicionar foto da devolução</button></div>':'')+'</section></div>';
}
function returnCard(r) {
 const next={expected:'received',received:'reviewing',reviewing:'closed'};
 return '<div class="return-item"><div class="toolbar"><a href="#order/'+r.order_id+'"><strong>'+esc(r.order_sn || 'Este pedido')+'</strong></a><span class="badge '+(r.status==='closed'?'green':'')+'">'+returnLabels[r.status]+'</span></div><p>'+esc(r.reason)+'</p><p class="muted">Aberta em '+formatDate(r.created_at)+'</p>'+
 (r.status!=='closed'?'<form class="return-form" data-return="'+r.id+'"><label>Observações da conferência<textarea name="notes" maxlength="3000" placeholder="Condição, quantidade recebida e resultado">'+esc(r.notes)+'</textarea></label><select name="status" aria-label="Etapa da devolução"><option value="'+r.status+'">Manter etapa atual</option><option value="'+next[r.status]+'">'+returnLabels[next[r.status]]+'</option></select><button class="button" type="submit">Salvar</button></form>':'<p>'+esc(r.notes)+'</p>')+'</div>';
}
function settingsHTML() {
 return heading('Como testar','Tudo aqui é demonstração. Nada está ligado a uma loja de verdade.')+
 '<div class="two-col"><section class="panel"><h3>Passo a passo</h3><p>Digite <strong>1234</strong> para encontrar um pedido com 2 unidades ou <strong>5678</strong> para encontrar um kit com 3 unidades.</p><p>Abra as etiquetas em outro aparelho e use a câmera do celular para ler o QR code ou o código de barras.</p><a class="button primary" href="etiquetas.html" target="_blank" rel="noopener">Abrir etiquetas de teste ↗</a><p>Depois, adicione uma foto e conclua a conferência. Sem câmera? Abra o pedido e clique em <strong>Usar foto de exemplo</strong>. Você também pode registrar e acompanhar uma devolução.</p></section>'+
 '<section class="panel"><h3>O que esta demonstração não tem</h3><p>Esta versão usa somente pedidos fictícios. As fotos e alterações ficam na memória desta aba e desaparecem ao recarregar ou fechar a página.</p><p>A foto não sai do seu aparelho e não é salva na galeria. Não há sincronização entre aparelhos nesta demonstração.</p><div class="notice">Para usar a câmera, o navegador pede permissão. Clique em Permitir.</div><p class="muted">A versão completa do sistema tem login, banco de dados e servidor. Nada disso roda nesta prévia.</p><button class="button full" data-action="logout">Reiniciar demonstração</button></section></div>';
}
async function render() {
 if (!state.user) return;
 const version=++renderVersion, hash=location.hash.slice(1) || 'home';
 const route=hash.split('/')[0];
 const names={home:'Visão geral',orders:'Pedidos',order:'Conferência',returns:'Devoluções',settings:'Configurações'};
 $('#breadcrumb').textContent=names[route] || 'Visão geral';
 document.querySelectorAll('[data-nav]').forEach(el=>el.classList.toggle('active',el.dataset.nav===(route==='order'?'orders':route)));
 try {
   let html='';
   if (route==='home') {
     const [d,list]=await Promise.all([api('dashboard'),api('orders')]);
     state.summary=d; $('#nav-count').textContent=d.pending; html=homeHTML(d,list);
   } else if (route==='orders') {
     const d=await api('orders',undefined,{q:state.query,filter:state.filter,exact:state.exact?'1':'0',page:state.page});
     html=ordersHTML(d);
   } else if (route==='order') {
     const o=await api('order',undefined,{id:hash.split('/')[1]}); if(version!==renderVersion)return; state.order=o; html=detailHTML(o);
   } else if (route==='returns') {
     const rows=await api('returns');
     html=heading('Devoluções','Da chegada do pacote à conferência dos produtos.')+'<div class="notice">Registros de acompanhamento interno. Abra uma devolução na página do pedido. As alterações aqui não enviam reembolsos nem disputas à loja online.</div><div class="panel">'+(rows.length?rows.map(returnCard).join(''):'<div class="empty"><span class="empty-symbol">↩</span><h3>Nenhuma devolução registrada</h3><p>Quando precisar, abra o pedido e registre o motivo da devolução.</p><a class="button" href="#orders">Localizar pedido →</a></div>')+'</div>';
   } else {
     const d=await api('dashboard'); html=settingsHTML(d);
   }
   if(version===renderVersion) $('#main').innerHTML=html;
 } catch(e) {if(version===renderVersion && state.user) {$('#main').innerHTML='<div class="panel empty"><h3>Não foi possível carregar</h3><p>'+esc(e.message)+'</p><button class="button" data-action="reload">Tentar novamente</button></div>';}}
}
function stopCamera() {
 cameraVersion++;
 if(scanControls) {scanControls.stop();scanControls=null;}
 if(stream) {stream.getTracks().forEach(t=>t.stop());stream=null;}
 const video=$('#camera-video');
 if(video.srcObject) video.srcObject.getTracks().forEach(t=>t.stop());
 video.srcObject=null;
}
function discardPhoto() {
 if(photoUrl) URL.revokeObjectURL(photoUrl);
 photoUrl=null; pendingPhoto=null; $('#photo-preview').src=''; $('#photo-preview').hidden=true;
}
function closeCamera(force=false) {
 if(uploading) return;
 if(pendingPhoto && !force && !confirm('Esta foto ainda não foi salva. Descartar e fechar?')) return;
 stopCamera();discardPhoto();$('#camera-dialog').close();
}
function cameraError(e) {
 const messages={NotAllowedError:'Permita o acesso à câmera nas configurações do navegador.',NotFoundError:'Nenhuma câmera encontrada. Você pode selecionar o pedido pela lista.',NotReadableError:'A câmera está em uso por outro aplicativo. Feche-o e tente novamente.'};
 $('#camera-message').textContent=(messages[e.name] || e.message || 'Não foi possível abrir a câmera.')+(cameraMode==='photo'?' Sem câmera? Clique em "Usar foto de exemplo".':'');
}
async function openCamera(mode,kind='shipment') {
 if(!isSecureContext || !navigator.mediaDevices?.getUserMedia) {toast('A câmera precisa de HTTPS e de um navegador compatível.',true);return;}
 if(mode==='photo' && !state.order) return;
 stopCamera();discardPhoto();cameraMode=mode;scanHandled=false;
 const version=cameraVersion;
 const o=state.order;
 $('#camera-title').textContent=mode==='scan'?'Escanear pedido':'Fotografar '+(kind==='return'?'devolução':'envio');
 $('#camera-eyebrow').textContent=mode==='scan'?'LOCALIZE PELA ETIQUETA':'PEDIDO #'+o.order_sn+' · '+o.units+(o.units===1?' UNIDADE':' UNIDADES');
 $('#camera-help').textContent=mode==='scan'?'Aponte para o QR code ou código de barras da etiqueta.':'Mostre todos os produtos e a etiqueta legível na mesma foto.';
 $('#camera-message').textContent='Abrindo câmera…';$('#scan-frame').hidden=mode!=='scan';$('#camera-video').hidden=false;
 $('#camera-actions').innerHTML=mode==='scan'?'<button class="button close-camera">Digitar ou selecionar pedido</button>':'<button class="button primary" data-action="shutter" data-kind="'+kind+'" disabled>● Tirar foto</button><button class="button" data-action="sample-photo" data-kind="'+kind+'">Usar foto de exemplo</button>';
 if(!$('#camera-dialog').open) $('#camera-dialog').showModal();
 try {
   if(mode==='scan') {
     if(!window.ZXingBrowser) throw new Error('Leitor de códigos indisponível. Selecione o pedido pela lista.');
     const reader=new ZXingBrowser.BrowserMultiFormatReader();
     const controls=await reader.decodeFromConstraints({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}}},$('#camera-video'),(result,error,controls)=>{
       if(result && !scanHandled && version===cameraVersion) {
         scanHandled=true;controls.stop();resolveScan(result.getText()).catch(e=>toast(e.message,true));
       }
     });
     if(version!==cameraVersion) {controls.stop();return;}
     scanControls=controls;
     $('#camera-message').textContent='Mantenha a etiqueta bem iluminada e dentro da área indicada.';
   } else {
     const media=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1440}}});
     if(version!==cameraVersion) {media.getTracks().forEach(t=>t.stop());return;}
     stream=media;const v=$('#camera-video');v.srcObject=media;await v.play();
     if(version!==cameraVersion)return;
     $('#camera-actions button').disabled=false;
     $('#camera-message').textContent=(o.units===1?'Confira se a unidade está visível.':'Confira se todas as '+o.units+' unidades estão visíveis.');
   }
 } catch(e) {if(version===cameraVersion)cameraError(e);}
}
function normalizeCode(raw) {
 const text=raw.trim();
 try {
   const u=new URL(text);
   // Read known identifiers only. Never navigate to a scanned URL.
   for(const key of ['order_sn','tracking_number','package_number','tracking_no']) {
     const value=u.searchParams.get(key);if(value)return value.trim().toUpperCase();
   }
 } catch {}
 return text.toUpperCase();
}
async function resolveScan(raw) {
 const code=normalizeCode(raw);
 closeCamera(true);
 state.query=code;state.exact=true;state.page=1;
 const result=await api('orders',undefined,{q:code,exact:'1',filter:'all'});
 if(result.total===1) {
   location.hash='order/'+result.rows[0].id;await render();toast('Etiqueta localizada. Confira os produtos.');
 } else {
   location.hash='orders';await render();
   if(!result.total)toast('Etiqueta fora da demonstração. Use BRDEMO1234 ou BRDEMO5678, disponíveis nas etiquetas de teste.',true);
 }
}
async function takePhoto(kind) {
 const video=$('#camera-video');
 if(!video.videoWidth || !video.videoHeight) {toast('Aguarde a câmera ficar pronta.',true);return;}
 const canvas=document.createElement('canvas');
 const scale=Math.min(1,2400/Math.max(video.videoWidth,video.videoHeight));
 canvas.width=Math.round(video.videoWidth*scale);canvas.height=Math.round(video.videoHeight*scale);
 canvas.getContext('2d').drawImage(video,0,0,canvas.width,canvas.height);
 const version=cameraVersion;
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.9));
 if(version!==cameraVersion)return;
 if(!blob)throw new Error('Não foi possível capturar. Tente novamente.');
 pendingPhoto={blob,id:crypto.randomUUID().replaceAll('-',''),orderId:state.order.id,fingerprint:state.order.fingerprint,kind,owner:state.user.id};
 photoUrl=URL.createObjectURL(blob);$('#photo-preview').src=photoUrl;$('#photo-preview').hidden=false;$('#camera-video').hidden=true;
 stopCamera();
 $('#camera-message').textContent='Os produtos e a etiqueta estão nítidos? Adicione a foto temporária à demonstração.';
 $('#camera-actions').innerHTML='<button class="button" data-action="retake">Tirar de novo</button><button class="button primary" data-action="upload">Usar foto de teste →</button>';
}
async function samplePhoto(kind) {
 if(!state.order || uploading) return;
 stopCamera();discardPhoto();cameraMode='photo';scanHandled=false;
 // No celular o visor da janela é em pé (3:4); no computador é deitado (4:3). O desenho acompanha.
 const version=cameraVersion,o=state.order,retrato=matchMedia('(max-width:760px)').matches,W=retrato?900:1200,H=retrato?1200:900;
 const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;
 const c=canvas.getContext('2d');
 const topo=retrato?132:118,lw=retrato?660:540,lh=220,lx=(W-lw)/2,ly=H-60-lh;
 c.fillStyle='#cdb892';c.fillRect(0,0,W,H);
 c.fillStyle='#bfa97f';for(let y=topo+32;y<H;y+=96)c.fillRect(0,y,W,3);
 const n=Math.max(1,Math.min(6,Number(o.units)||1)),porLinha=retrato?3:6,linhas=Math.ceil(n/porLinha);
 const bw=retrato?200:150,bh=retrato?320:270,gap=32,k=bw/150,y0=topo+(ly-topo-(linhas*bh+(linhas-1)*gap))/2;
 c.textAlign='center';
 for(let i=0;i<n;i++) {
   const linha=Math.floor(i/porLinha),naLinha=Math.min(porLinha,n-linha*porLinha);
   const x=(W-(naLinha*bw+(naLinha-1)*gap))/2+(i%porLinha)*(bw+gap),y=y0+linha*(bh+gap);
   c.fillStyle='rgba(60,40,10,.25)';c.fillRect(x+12,y+12,bw,bh);
   c.fillStyle='#f7f8f3';c.fillRect(x,y,bw,bh);
   c.fillStyle='#164c3d';c.fillRect(x,y,bw,bh*.215);
   c.fillStyle='#213b34';c.font='600 '+Math.round(21*k)+'px sans-serif';c.fillText('Produto',x+bw/2,y+bh*.445);c.fillText('de exemplo',x+bw/2,y+bh*.445+28*k);
   c.font='700 '+Math.round(44*k)+'px sans-serif';c.fillText(String(i+1),x+bw/2,y+bh*.835);
 }
 c.fillStyle='rgba(60,40,10,.25)';c.fillRect(lx+12,ly+12,lw,lh);
 c.fillStyle='#fffef8';c.fillRect(lx,ly,lw,lh);
 c.fillStyle='#213b34';c.font='700 22px sans-serif';c.textAlign='left';c.fillText('ETIQUETA DE EXEMPLO',lx+26,ly+42);
 const code=String(o.tracking || o.order_sn);let bx=lx+26;
 for(let i=0;i<code.length*3 && bx<lx+lw-40;i++) {const v=(code.charCodeAt(i%code.length)*(i+3))%7;const w=2+v%4;if(i%2===0)c.fillRect(bx,ly+60,w,92);bx+=w+2;}
 c.font='600 26px monospace';c.fillText(code,lx+26,ly+192);
 c.fillStyle='#123e36';c.fillRect(0,0,W,topo);
 c.fillStyle='#fff';c.font='700 44px sans-serif';c.fillText('FOTO DE EXEMPLO · '+(kind==='return'?'DEVOLUÇÃO':'ENVIO'),40,retrato?66:62,W-80);
 c.fillStyle='#d8efbc';c.font=(retrato?32:24)+'px sans-serif';c.fillText('Desenho feito pelo navegador. Não é uma foto real.',40,retrato?110:100,W-80);
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.9));
 if(version!==cameraVersion)return;
 if(!blob)throw new Error('Não foi possível gerar a foto de exemplo. Tente novamente.');
 pendingPhoto={blob,id:crypto.randomUUID().replaceAll('-',''),orderId:o.id,fingerprint:o.fingerprint,kind,owner:state.user.id};
 photoUrl=URL.createObjectURL(blob);$('#photo-preview').src=photoUrl;$('#photo-preview').hidden=false;$('#camera-video').hidden=true;$('#scan-frame').hidden=true;
 $('#camera-title').textContent='Fotografar '+(kind==='return'?'devolução':'envio');
 $('#camera-eyebrow').textContent='PEDIDO #'+o.order_sn+' · '+o.units+(o.units===1?' UNIDADE':' UNIDADES');
 $('#camera-help').textContent='Sem câmera: esta imagem de exemplo faz o papel da foto.';
 $('#camera-message').textContent='Confira a imagem e adicione a foto temporária à demonstração.';
 $('#camera-actions').innerHTML='<button class="button" data-action="retake">Tentar com a câmera</button><button class="button primary" data-action="upload">Usar esta foto →</button>';
 if(!$('#camera-dialog').open) $('#camera-dialog').showModal();
}
async function uploadPhoto() {
 if(!pendingPhoto || uploading)return;
 if(!state.user) {await showLogin();return;}
 if(pendingPhoto.owner!==state.user.id)throw new Error('Entre com a mesma conta que tirou esta foto.');
 uploading=true;document.querySelectorAll('#camera-actions button').forEach(b=>b.disabled=true);
 $('#camera-message').textContent='Adicionando à demonstração…';
 const f=new FormData();
 f.append('photo',pendingPhoto.blob,'captura.jpg');f.append('photo_id',pendingPhoto.id);f.append('order_id',pendingPhoto.orderId);f.append('kind',pendingPhoto.kind);f.append('fingerprint',pendingPhoto.fingerprint);
 try {
   await api('photo',f);uploading=false;discardPhoto();closeCamera(true);
   toast('Foto de teste adicionada. Você pode concluir a conferência; recarregar apaga tudo.');await render();
 } catch(e) {
   $('#camera-message').textContent=e.message+' A foto continua nesta página; tente salvar novamente.';
   toast(e.message,true);
 } finally {uploading=false;document.querySelectorAll('#camera-actions button').forEach(b=>b.disabled=false);}
}
async function logout() {
 if(!confirm('Reiniciar os pedidos de exemplo e apagar as fotos temporárias desta aba?')) return;
 location.hash='home';
 location.reload();
}
document.addEventListener('click',async e=>{
 const el=e.target.closest('button,[data-action]');if(!el || el.disabled)return;
 try {
   if(el.classList.contains('close-camera')) {const scanning=cameraMode==='scan';closeCamera();if(scanning)location.hash='orders';return;}
   if(el.dataset.filter) {state.filter=el.dataset.filter;state.query='';state.exact=false;state.page=1;await render();return;}
   if(el.dataset.page) {state.page=Number(el.dataset.page);await render();return;}
   switch(el.dataset.action) {
     case 'scan':await openCamera('scan');break;
     case 'capture':await openCamera('photo',el.dataset.kind);break;
     case 'shutter':await takePhoto(el.dataset.kind);break;
     case 'retake': {const kind=pendingPhoto?.kind || 'shipment';await openCamera('photo',kind);break;}
     case 'upload':await uploadPhoto();break;
     case 'sample-photo':await samplePhoto(el.dataset.kind || 'shipment');break;
     case 'demo-search':state.query=el.dataset.q;state.exact=false;state.page=1;if(location.hash!=='#orders')history.pushState(null,'','#orders');await render();$('#main').focus({preventScroll:true});$('#main').scrollIntoView();break;
     case 'confirm':
       el.disabled=true;await api('confirm',{id:state.order.id,fingerprint:state.order.fingerprint});toast('Conferência concluída com foto.');await render();break;
     case 'clear-search':state.query='';state.exact=false;state.page=1;await render();break;
     case 'reload':await render();break;
     case 'logout':await logout();break;
   }
 } catch(err) {toast(err.message,true);el.disabled=false;}
});
document.addEventListener('submit',async e=>{
 const form=e.target;e.preventDefault();const button=form.querySelector('button[type="submit"]');if(button)button.disabled=true;
 const values=Object.fromEntries(new FormData(form));
 try {
   if(form.id==='login-form') {
     $('#login-error').textContent='';const s=await api('login',values);state.user=s.user;state.csrf=s.csrf;profile();$('#login-dialog').close();form.reset();await render();
   } else if(form.id==='search-form') {
     state.query=values.query.trim();state.exact=false;state.page=1;await render();
   } else if(form.id==='return-create') {
     await api('return_create',{order_id:state.order.id,reason:values.reason});toast('Devolução registrada.');await render();
   } else if(form.dataset.return) {
     await api('return_update',{id:form.dataset.return,...values});toast('Devolução atualizada.');await render();
   }
 } catch(err) {if(form.id==='login-form')$('#login-error').textContent=err.message;else toast(err.message,true);}
 finally {if(button)button.disabled=false;}
});
$('#logout').addEventListener('click',()=>logout().catch(e=>toast(e.message,true)));
$('#camera-dialog').addEventListener('cancel',e=>{e.preventDefault();closeCamera();});
$('#login-dialog').addEventListener('cancel',e=>e.preventDefault());
window.addEventListener('beforeunload',e=>{if(pendingPhoto || uploading){e.preventDefault();e.returnValue='';}});
window.addEventListener('pagehide',stopCamera);
document.addEventListener('visibilitychange',()=>{
 if(document.hidden && (stream || scanControls)) {stopCamera();$('#camera-message').textContent='Câmera pausada. Feche e abra novamente para continuar.';}
});
window.addEventListener('hashchange',()=>{if(!pendingPhoto)closeCamera(true);render();});
function connection() {$('#connection').textContent=navigator.onLine?'● Online':'● Sem conexão';$('#connection').classList.toggle('offline',!navigator.onLine);}
window.addEventListener('online',connection);window.addEventListener('offline',connection);
$('#today').textContent=new Intl.DateTimeFormat('pt-BR',{day:'numeric',month:'long',timeZone:'America/Sao_Paulo'}).format(new Date());
(async()=>{
 connection();
 try {const s=await api('session');state.csrf=s.csrf;state.user=s.user;if(s.demo){$('#today').textContent='Demonstração · dados fictícios';document.body.classList.add('demo');}if(s.local_testing){$('#today').textContent='Local · pedidos reais';document.body.classList.add('demo');}if(state.user){profile();await render();}else await showLogin();}
 catch(e){$('#main').innerHTML='<div class="panel empty"><h2>Vamos preparar sua operação</h2><p>'+esc(e.message)+'</p><p>Consulte o guia de instalação incluído no projeto.</p></div>';}
})();
