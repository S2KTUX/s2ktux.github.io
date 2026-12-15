import {watchLabStartup,showLabIdentity,writeLabWelcome} from '../../lab-startup.mjs?v=20261215';

const clustered=new URLSearchParams(location.search).get('cluster')==='1';
const exam=window.frameElement?.ownerDocument.documentElement.dataset.ckaExam==='true';
const english=exam&&window.frameElement.ownerDocument.documentElement.lang==='en';
if(!clustered){
 watchLabStartup(document.querySelector('#status'));
 showLabIdentity(document.querySelector('h1'),'Entorno real');
}
export function bienvenidaNodo(terminal,prompt){
 const text=exam?(english?'Real environment · Keep the task open while you work.':'Entorno real · Consulta la tarea mientras trabajas.'):
  'Entorno real · Escribe kubectl get nodes para ver los nodos del clúster.';
 writeLabWelcome(terminal,text,prompt);
}
