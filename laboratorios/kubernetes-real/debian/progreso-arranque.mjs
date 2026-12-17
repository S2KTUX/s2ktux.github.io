import {mountLabMilestones} from '../../lab-milestones.mjs?v=20261217-registro';

const status=document.getElementById('cluster-status');
const nodes=document.getElementById('nodes');
const error=document.getElementById('exam-error');
const english=new URLSearchParams(location.search).get('lang')==='en';
const say=(es,en)=>english?en:es;
const view=mountLabMilestones(nodes,{english,source:'CKA'});
status.hidden=true;
status.setAttribute('aria-live','off');

const retry=document.createElement('button');
retry.type='button';
retry.hidden=true;
retry.textContent=say('Volver a intentar','Retry');
retry.onclick=()=>location.reload();
view.panel.append(retry);

let interval,started=false,ready=false,failed=false,seenStages=0;
function stop(){clearInterval(interval);interval=undefined;}
function update(){
 const text=status.textContent.trim();
 if(!started&&/^(Recuperando tu intento|Restoring your attempt|Abriendo el simulacro|Opening the mock exam)/.test(text)){
  started=true;
  view.begin(text);
  interval=setInterval(update,400);
 }
 if(!started||failed)return;
 if(ready){view.label(text);return;}
 const stages=globalThis.kubeDebianClusterStages||[];
 while(seenStages<stages.length){
  const stage=stages[seenStages++];
  view.detail(`${stage.label} · ${stage.ok?say('confirmado','confirmed'):say('falló','failed')} · ${stage.seconds.toFixed(1)} s`,stage.node);
 }
 if(error.textContent.trim()||globalThis.kubeDebianClusterErrors?.length||/^La entrada rápida no ha superado/.test(text)){
  view.detail(error.textContent||text);
  view.fail(say('El arranque se ha detenido. Tus guardados se conservan.','Startup stopped. Your saved sessions are kept.'));
  failed=true;retry.hidden=false;stop();return;
 }
 const machines=[...(globalThis.kubeDebianClusterNodes?.values()||[])];
 const opened=machines.length===2&&machines.every(({window})=>window.kubeDebianSnapshot?.terminalOpened&&window.kubeDebianSnapshot.idle);
 if(globalThis.ckaExam?.attempt&&globalThis.kubeDebianClusterReady&&opened&&!nodes.inert){
  ready=true;
  view.ready(document.getElementById('save-exam').disabled?say('Terminales disponibles. Guardando el intento inicial…','Terminals available. Saving the initial attempt…'):say('Simulacro disponible.','Mock exam ready.'));
  stop();return;
 }
 const transfer=/^Descargando (?:la |el )?(?:base|examen).*?(\d+)\s*%$/.exec(text);
 if(transfer)view.transfer(Number(transfer[1]),100,say('Descargando los archivos del examen…','Downloading the exam files…'));
 else if(/^Verificando/.test(text))view.reach(1,text);
 else if(machines.length===2&&machines.every(({window})=>window.kubeDebianReady))view.reach(globalThis.kubeDebianClusterReady?3:2,text);
 else view.label(text);
}
document.addEventListener('cka-startup-activity',event=>view.detail(event.detail.text,event.detail.node));
const observer=new MutationObserver(update);
for(const node of [status,error])observer.observe(node,{childList:true,subtree:true,characterData:true});
addEventListener('pagehide',stop);
addEventListener('pageshow',event=>{if(event.persisted&&started&&!ready&&!failed)interval=setInterval(update,400);});
update();
