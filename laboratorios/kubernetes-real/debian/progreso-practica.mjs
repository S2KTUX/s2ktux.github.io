import {mountLabMilestones} from '../../lab-milestones.mjs';

const status=document.getElementById('cluster-status');
const view=mountLabMilestones(document.getElementById('nodes'));
status.hidden=true;
status.setAttribute('aria-live','off');

let interval,active=false,ended=false,failed=false,lastMessage,previousErrors=0;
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
  view.begin('Preparando el clúster…');
  interval=setInterval(update,350);
 }
 if(!active||failed)return;
 if(message!==lastMessage){lastMessage=message;view.detail(message);}
 if((globalThis.kubeDebianClusterErrors?.length||0)>previousErrors||/^La entrada rápida no ha superado/.test(message)){
  failed=true;
  view.fail('El arranque se ha detenido. Tus guardados se conservan.');
  stop();
  return;
 }
 const nodes=[...(globalThis.kubeDebianClusterNodes?.values()||[])];
 const consolesOpen=nodes.length>0&&nodes.every(({window})=>window.kubeDebianSnapshot?.terminalOpened&&window.kubeDebianSnapshot.idle);
 const manual=globalThis.kubeDebianClusterProfile?.scenarioId==='montaje-cluster';
 if(consolesOpen&&(globalThis.kubeDebianClusterReady||manual)){
  view.ready('Laboratorio disponible.');
  ended=true;
  stop();
  return;
 }
 const download=/^Descargando (?:la )?base.*?(\d+)\s*%$/.exec(message);
 if(download)view.transfer(Number(download[1]),100,'Descargando los archivos del laboratorio');
 else if(message.startsWith('Verificando'))view.reach(1,'Verificando los archivos del laboratorio');
 else if(/^cka-[\w-]+\s*·/.test(message)){
  const label='Arrancando '+message.split('·')[0].trim();
  if(/systemd es PID 1|containerd responde/.test(message))view.reach(2,label);
  else view.label(label);
 }else if(/^(Esperar|Comprobar|Consultar).*?(API|nodos|clúster)/.test(message)){
  if(globalThis.kubeDebianClusterReady)view.reach(3,'Comprobando las terminales del clúster');
  else view.label('Comprobando la disponibilidad del clúster');
 }
}

new MutationObserver(update).observe(status,{childList:true,subtree:true,characterData:true});
addEventListener('pagehide',stop);
addEventListener('pageshow',event=>{if(event.persisted&&active&&!ended&&!failed){interval=setInterval(update,350);update();}});
update();
