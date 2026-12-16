import {watchLabStartup,showLabIdentity,writeLabWelcome} from '../../lab-startup.mjs?v=20261215';
import {kubernetesCommands} from '../../lab-command-welcome.mjs';

const clustered=new URLSearchParams(location.search).get('cluster')==='1';
const exam=window.frameElement?.ownerDocument.documentElement.dataset.ckaExam==='true';
const english=exam&&window.frameElement.ownerDocument.documentElement.lang==='en';
if(!clustered){
 watchLabStartup(document.querySelector('#status'));
 showLabIdentity(document.querySelector('h1'),'Entorno real');
}
export function bienvenidaNodo(terminal,prompt){
 const text=exam?(english?'Real environment · Keep the task open while you work.':'Entorno real · Consulta la tarea mientras trabajas.'):
  ['Entorno real · Clúster Kubernetes en Debian',
   'Practica con la API real. Trabaja libremente o haz uno de los ejercicios.',
   ...kubernetesCommands].join('\r\n');
 writeLabWelcome(terminal,text,prompt);
}
bienvenidaNodo.ocultarAtajosGuardados=exam;
