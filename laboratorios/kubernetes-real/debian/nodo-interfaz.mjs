import {watchLabStartup,showLabIdentity,showLabWelcome} from '../../lab-startup.mjs?v=20261214';

const terminal=document.querySelector('#terminal');
const clustered=new URLSearchParams(location.search).get('cluster')==='1';
const exam=window.frameElement?.ownerDocument.documentElement.dataset.ckaExam==='true';
const english=exam&&window.frameElement.ownerDocument.documentElement.lang==='en';
if(!clustered){
 watchLabStartup(document.querySelector('#status'));
 showLabIdentity(document.querySelector('h1'),'Entorno real');
}
const ready=()=>{
 if(!globalThis.kubeDebianSnapshot?.terminalOpened)return;
 observer.disconnect();
 showLabWelcome(terminal,exam?(english?'Real environment · Keep the task open while you work.':'Entorno real · Consulta la tarea mientras trabajas.'):
  'Entorno real · Puedes consultar los nodos y elegir una práctica cuando quieras.');
};
const observer=new MutationObserver(ready);
observer.observe(terminal,{subtree:true,childList:true,characterData:true});
ready();
