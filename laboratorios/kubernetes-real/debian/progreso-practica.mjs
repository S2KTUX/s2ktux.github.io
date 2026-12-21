import {mountLabMilestones} from '../../lab-milestones.mjs?v=20261217-registro';

const status=document.getElementById('cluster-status');
const view=mountLabMilestones(document.getElementById('nodes'),{source:'Kubernetes'});
status.hidden=true;
status.setAttribute('aria-live','off');

let interval,active=false,ended=false,failed=false,lastMessage,previousErrors=0,seenStages=0;
function stop(){
 clearInterval(interval);
 interval=undefined;
}
function update(){
 const message=status.textContent.trim();
 if(ended){
  if(message&&!message.startsWith('Laboratorio listo desde su base limpia'))view.label(message);
  return;
 }
 if((!active||failed)&&message.startsWith('Recuperando cka-cp1')&&message!==lastMessage){
  active=true;
  failed=false;
  previousErrors=globalThis.kubeDebianClusterErrors?.length||0;
  seenStages=globalThis.kubeDebianClusterStages?.length||0;
  view.begin('Preparando el clúster…');
  interval=setInterval(update,350);
 }
 if(!active||failed)return;
 const download=/^(Descargando (?:la )?base.*?)\s*(\d+)\s*%$/.exec(message);
 if(message!==lastMessage){
  lastMessage=message;
  if(!download)view.detail(message);
 }
 const stages=globalThis.kubeDebianClusterStages||[];
 while(seenStages<stages.length){
  const stage=stages[seenStages++];
  view.detail(`${stage.label} · ${stage.ok?'confirmado':'falló'} · ${stage.seconds.toFixed(1)} s`,stage.node);
 }
 if((globalThis.kubeDebianClusterErrors?.length||0)>previousErrors||/^La entrada rápida no ha superado/.test(message)){
  failed=true;
  view.fail('El arranque se ha detenido. Tus guardados se conservan.');
  stop();
  return;
 }
 const nodes=[...(globalThis.kubeDebianClusterNodes?.values()||[])];
 const consolesOpen=nodes.length>0&&nodes.every(({window})=>window.kubeDebianSnapshot?.terminalOpened&&window.kubeDebianSnapshot.idle);
 if(globalThis.kubeDebianClusterRecovered&&nodes.length&&nodes.every(({window})=>window.kubeDebianSnapshot?.terminalOpened)&&!globalThis.kubeDebianClusterReady){
  view.fail('Sesión recuperada. No se pudo confirmar la API. Puedes consultar el clúster en las terminales con kubectl get nodes.');
  ended=true;
  stop();
  return;
 }
 const manual=globalThis.kubeDebianClusterProfile?.scenarioId==='montaje-cluster';
 if(consolesOpen&&(globalThis.kubeDebianClusterReady||manual)){
  view.ready(message.startsWith('Sesión recuperada con nodos no disponibles')?message:'Laboratorio disponible.');
  ended=true;
  stop();
  return;
 }
 if(download)view.transfer(Number(download[2]),100,download[1]);
 else if(message.startsWith('Verificando'))view.reach(1,message);
 else if(/^cka-[\w-]+\s*·/.test(message)){
  if(/systemd es PID 1|containerd responde/.test(message)||nodes.some(({window})=>window.kubeDebianReady))view.reach(2,message);
  else view.label(message);
 }else if(/^(Esperar|Comprobar|Consultar).*?(API|nodos|clúster)/.test(message)){
  if(globalThis.kubeDebianClusterReady)view.reach(3,'Comprobando las terminales del clúster');
  else view.label(message);
 }else view.label(message);
}

new MutationObserver(update).observe(status,{childList:true,subtree:true,characterData:true});
addEventListener('pagehide',stop);
addEventListener('pageshow',event=>{if(event.persisted&&active&&!ended&&!failed){interval=setInterval(update,350);update();}});
update();
