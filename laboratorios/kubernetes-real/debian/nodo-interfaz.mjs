import {watchLabStartup,showLabIdentity,writeLabWelcome} from '../../lab-startup.mjs?v=20261215';
import {installGuide} from '../../lab-command-welcome.mjs?v=20261223-k8s';

const clustered=new URLSearchParams(location.search).get('cluster')==='1';
const exam=window.frameElement?.ownerDocument.documentElement.dataset.ckaExam==='true';
const english=exam&&window.frameElement.ownerDocument.documentElement.lang==='en';
if(!clustered){
 watchLabStartup(document.querySelector('#status'));
 showLabIdentity(document.querySelector('h1'),'Entorno real');
}
let available=false;
export async function instalarGuiaNodo(){
 if(exam)return;
 const worker=!!new URLSearchParams(location.search).get('worker');
 const result=await globalThis.kubeDebianRun('Preparar la guía de práctica',installGuide('kubernetes',{worker}),30000);
 available=result.ok;
}
export function bienvenidaNodo(terminal,prompt){
 const text=exam?(english?'Real environment · Keep the task open while you work.':'Entorno real · Consulta la tarea mientras trabajas.'):
  ['Entorno real · Clúster Kubernetes en Debian',
   available?'Practica en este nodo. Escribe bienvenida para ver ejemplos.':'Guía no disponible en esta consola.'].join('\r\n');
 writeLabWelcome(terminal,text,prompt);
}
