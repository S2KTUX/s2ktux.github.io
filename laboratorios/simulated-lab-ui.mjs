import {showLabExitNotice,showLabIdentity} from './lab-startup.mjs?v=20261215';
import {simulatedLinuxWelcome} from './linux-welcome.mjs';
import {mountLabMilestones} from './lab-milestones.mjs';
import {dockerCommands,kubernetesCommands} from './lab-command-welcome.mjs';

export function mountSimulatedLayout(mode,{light=false}={}){
 const main=document.querySelector('#main-content');if(!main||main.dataset.labLayout)return;
 main.dataset.labLayout='shared';main.classList.add('lab-page','simulated-lab-page');
 const name={linux:'Linux',docker:'Docker',kubernetes:'Kubernetes'}[mode];
 const stage=main.querySelector('.terminal-stage'),practice=main.querySelector('.terminal-practice-section');
 const isExam=new URLSearchParams(location.search).get('exam')==='1';
 main.querySelector('#term-heading').textContent='Laboratorio '+name;
 showLabIdentity(main.querySelector('#term-heading'),'Simulador');
 main.querySelector('#term-eyebrow').hidden=main.querySelector('#term-description').hidden=true;
 const nav=document.createElement('nav');nav.className='lab-modes';nav.setAttribute('aria-label','Modo del laboratorio');
 const a=document.createElement('a');a.href='/terminal.html?mode='+encodeURIComponent(mode)+'&enter=1';a.textContent='Modo práctica';a.setAttribute('aria-current','page');nav.append(a);
 if(mode!=='docker'){const exam=document.createElement('a');exam.textContent='Modo examen';exam.href=mode==='linux'?'/laboratorios/linux-real/examen.html':'/terminal.html?mode=kubernetes&exam=1&enter=1';nav.append(exam);}
 main.querySelector('.terminal-hero').after(nav);stage.after(practice);
 const previous=document.querySelector('#practice-panel'),panel=document.createElement('section');panel.id='practice-panel';panel.className='lab-practices';
 const practiceLabel=document.createElement('span');practiceLabel.id='practice-title';practiceLabel.className='lab-practice-label';practiceLabel.textContent='Prácticas:';
 const select=document.querySelector('#chal-select'),body=document.querySelector('#chal-body'),check=document.querySelector('#chal-check'),help=document.querySelector('#chal-solution'),solutions=document.querySelector('#chal-solution-body'),result=document.querySelector('#chal-result'),exam=document.querySelector('#exam-panel');
 panel.append(practiceLabel,select,body,check,help,solutions,result);if(exam){exam.hidden=!isExam;panel.prepend(exam);}previous.replaceWith(panel);
 const actionRow=document.createElement('div');actionRow.className='lab-practice-actions';
 document.querySelector('#chal-body').after(actionRow);actionRow.append(document.querySelector('#chal-check'),document.querySelector('#chal-solution'));
 document.querySelector('#chal-solution-body').className='lab-solutions';
 document.querySelector('#chal-check').textContent='Comprobar ejercicio';
 const toolbar=main.querySelector('.terminal-stage-toolbar');toolbar.hidden=true;
 const actions=document.querySelector('#term-actions');actions.className='lab-machine-actions';
 stage.before(actions);document.querySelector('#term-reset').textContent='Reset';
 const startup=mountLabMilestones(stage);
 startup.begin('Abriendo el simulador…');
 const terminalReady=new MutationObserver(()=>{
  if(document.documentElement.dataset.terminalReady!=='true')return;
  startup.ready('Simulador disponible.');
  terminalReady.disconnect();
 });
 terminalReady.observe(document.documentElement,{attributes:true,attributeFilter:['data-terminal-ready']});
 if(isExam&&exam)actions.after(exam);
 showLabExitNotice(stage,isExam?'El intento se guarda en este navegador. El reloj sigue corriendo al salir.':
  light?'Los cambios se quedan en este navegador.':'Al salir se reinicia la máquina simulada de práctica.');
 document.querySelector('#term-reboot').textContent='Reiniciar máquina (GRUB)';document.querySelector('#term-rebootm').textContent='Reiniciar máquina';
 const machineExtras=document.createElement('div');machineExtras.className='lab-machine-actions';stage.after(machineExtras);machineExtras.append(document.querySelector('#term-reboot'),document.querySelector('#term-rebootm'));
 const chrome=document.querySelector('.terminal-chrome');chrome.classList.add('console-bar');
 const label=document.createElement('span');label.textContent='Terminal';chrome.prepend(label);
 const footer=document.querySelector('.site-footer');footer.innerHTML='<div class="site-footer-inner"><a class="site-footer-brand" href="/">S2KTUX</a><p>Aprender practicando</p></div>';
 const note=document.createElement('p');note.className='lab-information';
 const small=document.createElement('small');small.dataset.simulatedScope='';small.textContent='* Versión simulada antigua: no ejecuta programas reales ni reproduce todas sus opciones, tiempos o acceso a Internet. '+(mode==='linux'?'Todas las prácticas se hacen en una misma máquina simulada. Empieza recuperando el acceso a root desde GRUB. ':'');const real=document.createElement('a');real.textContent='Usar el laboratorio real';real.href='/laboratorios/'+mode+'-real/';small.append(real);note.append(small);main.append(note);
 const course=document.createElement('p');course.className='lab-information';const courseSmall=document.createElement('small');courseSmall.append('* Tienes el ');const courseLink=document.createElement('a');courseLink.href='/cursos/'+({linux:'rhcsa-9',kubernetes:'kubernetes-cka'}[mode]||mode)+'/';courseLink.textContent='curso de '+name;courseSmall.append(courseLink,' disponible para seguir las prácticas.');course.append(courseSmall);main.append(course);
 if(mode==='linux'){
  const reference=document.createElement('details');reference.className='lab-reference';const summary=document.createElement('summary');summary.textContent='Referencia breve de comandos';reference.append(summary);main.insertBefore(reference,course);
  reference.addEventListener('toggle',async()=>{if(!reference.open||reference.dataset.loaded)return;reference.dataset.loaded='loading';try{const {mountCommandReference}=await import('./command-reference.mjs');const holder=document.createElement('div');mountCommandReference(holder);reference.append(...[...holder.firstElementChild.children].slice(1));reference.dataset.loaded='true';}catch{delete reference.dataset.loaded;const error=document.createElement('p');error.textContent='No se pudo cargar la referencia. Ciérrala y vuelve a abrirla.';reference.append(error);}});
 }
 if(isExam){main.classList.add('simulated-exam');nav.querySelector('[aria-current]').removeAttribute('aria-current');nav.lastElementChild.setAttribute('aria-current','page');}
 else import('./practice-progress.mjs?v=20261210-intentada').then(({practiceProgress})=>practiceProgress({mode:light?'kubernetes-ligero':mode+'-simulado',select,feedback:result}));
 return isExam?'Simulador · Lee la tarea antes de usar la terminal.':{
  linux:simulatedLinuxWelcome,
  docker:['Simulador · Escribe docker images para ver las imágenes del modelo.',
   'Practica imágenes, contenedores y Compose. Los contenedores se simulan.',
   ...dockerCommands],
  kubernetes:['Simulador · Escribe kubectl get nodes para ver los nodos simulados.',
   'Practica con objetos Kubernetes. No hay un clúster real ni red entre nodos.',
   ...kubernetesCommands],
 }[mode];
}
