import {examQuestions,EXAM_SECONDS,EXAM_TOTAL,EXAM_PASS,scoreQuestion} from './v86-exam-data.mjs?v=20261114';
import {examNode2Information} from './v86-exam-fixtures.mjs?v=20261010-exam';
import {renderSolutions} from '../lab-solutions.mjs?v=20261114';
import {solutionsFor} from '../solution-options.mjs?v=20261020-aprendizaje';
import {domainResults,renderDomains,rhcsaDomain} from '../exam-report.mjs';
import {LinuxExamSessions} from './v86-exam-sessions.mjs?v=20261130';
import {showLabIdentity} from '../lab-startup.mjs?v=20261214';
import {mountLabMilestones} from '../lab-milestones.mjs?v=20261217-registro';
const $=s=>document.querySelector(s),make=(tag,text)=>{const e=document.createElement(tag);e.textContent=text;return e;};
const examStatus=$('#exam-status');
const startup=mountLabMilestones($('#exam-machines'),{source:'Examen Linux'});
$('#exam-machines').after($('#exam-question-workspace'));
new MutationObserver(()=>{
 const text=examStatus.textContent.trim();
 if(!text)return;
 if(!$('#exam-workspace').hidden){
  examStatus.hidden=true;
  const transfer=/^Recuperando Linux:\s*(\d+)\s*%/.exec(text);
  if(transfer){startup.transfer(Number(transfer[1]),100,'Descargando la máquina Linux…');return;}
  if(/^Verificando|^Descomprimiendo/.test(text))startup.reach(1,text);
  else if(/^Arrancando|^Reanudando/.test(text))startup.reach(2,text);
  else if(/^Configurando la consola/.test(text))startup.reach(3,text);
  else startup.label(text);
 }else examStatus.hidden=false;
}).observe(examStatus,{childList:true,subtree:true,characterData:true});
showLabIdentity($('h1'),'Entorno real');
const randomId=()=>crypto.randomUUID().replaceAll('-','');
const room=randomId(),sessions=new LinuxExamSessions(),rebooted=new Set();
let attempt=randomId(),saved=null;
const machines=new Map(),pending=new Map(),indices=new Map([['1',0],['2',0]]);
let phase='intro',selected='1',startedAt,deadline,clock,remainingMs=EXAM_SECONDS*1000,unsaved=false;
const label=q=>q.number==='root'?'Recuperar root':`Pregunta ${q.number}`;
const questions=()=>examQuestions.filter(q=>String(q.node)===selected);
const timeText=s=>[Math.floor(s/3600),Math.floor(s%3600/60),s%60].map(v=>String(v).padStart(2,'0')).join(':');
function renderQuestions(){
 const list=questions(),i=indices.get(selected),q=list[i],root=$('#exam-questions');
 root.replaceChildren();const item=make('article','');item.className='exam-question';
 if(selected==='2'){const info=make('p',examNode2Information);info.className='exam-machine-info';root.append(info);}
 item.append(make('h2',q.title));for(const paragraph of q.goal.split('\n\n'))item.append(make('p',paragraph));if(q.note)item.append(make('p',q.note));root.append(item);
 const select=$('#question-select');select.replaceChildren();
 list.forEach((q,i)=>{const o=make('option',`${label(q)} · ${q.title}`);o.value=i;select.append(o);});
 select.value=i;$('#question-prev').disabled=i===0;$('#question-next').disabled=i===list.length-1;
}
function selectQuestion(i){unsaved||=indices.get(selected)!==i;indices.set(selected,i);renderQuestions();}
$('#question-select').onchange=e=>selectQuestion(Number(e.target.value));
$('#question-prev').onclick=()=>selectQuestion(Math.max(0,indices.get(selected)-1));
$('#question-next').onclick=()=>selectQuestion(Math.min(questions().length-1,indices.get(selected)+1));
function selectNode(node){
 selected=node;for(const [name,m] of machines)m.frame.hidden=name!==node;
 for(const b of document.querySelectorAll('[data-exam-node]'))b.setAttribute('aria-pressed',String(b.dataset.examNode===node));
 $('#exam-machine-placeholder').hidden=machines.has(node);
 $('#exam-machine-start').textContent=phase==='preparing'?'Espera a la máquina 1…':'Iniciar máquina 2';
 updateControls();
 $('#exam-machine-description').textContent='La máquina 2 está apagada. Iníciala para trabajar en ella. Tras su arranque normal estarán disponibles los servicios de la red del examen. El cronómetro se pausa solo durante su preparación inicial.';
 renderQuestions();
}
for(const b of document.querySelectorAll('[data-exam-node]'))b.onclick=()=>selectNode(b.dataset.examNode);
function updateControls(){
 $('#exam-question-workspace').hidden=!startedAt||phase==='restoring';
 $('#exam-save').disabled=phase!=='running';
 $('#exam-finish').disabled=!['preparing','running','failed','blocked'].includes(phase);
 $('#exam-machine-start').disabled=!['running','failed'].includes(phase);
 $('#exam-machines').inert=['saving','closing','restoring','grading','blocked'].includes(phase);
}
const requestTimeout={freeze:60000,snapshot:1200000,thaw:120000,reboot:1250000,check:330000};
function request(node,action,id,sealed=false){
 const m=machines.get(String(node)),requestId=crypto.randomUUID();if(!m)return Promise.reject(Error('Máquina no iniciada.'));
 return new Promise((resolve,reject)=>{
  const timeout=setTimeout(()=>{pending.delete(requestId);reject(Error('La máquina no respondió a tiempo.'));},requestTimeout[action]||10000);
  pending.set(requestId,{node:String(node),resolve,reject,timeout});
  m.frame.contentWindow.postMessage({kind:'s2ktux-exam-request',attempt,requestId,action,id,sealed},location.origin);
 });
}
window.addEventListener('message',event=>{
 if(event.origin!==location.origin||event.data?.attempt!==attempt)return;
 const entry=[...machines].find(([,m])=>m.frame.contentWindow===event.source);if(!entry)return;
 const [node,m]=entry,data=event.data;
 if(data.kind==='s2ktux-exam-ready'){m.ready=true;startup.detail(`Máquina ${node} · La terminal responde.`);m.resolve();}
 else if(data.kind==='s2ktux-exam-startup-log'&&!m.ready&&['preparing','restoring'].includes(phase)&&typeof data.text==='string'){
  const source=typeof data.source==='string'?data.source.slice(0,30):'Linux';
  startup.detail(data.text.slice(0,300),`M${node} · ${source}`);
 }
 else if(data.kind==='s2ktux-exam-startup'&&!m.ready&&['preparing','restoring'].includes(phase)&&typeof data.text==='string'){
  $('#exam-status').textContent=data.text.trim()+' · Máquina '+node;
 }
 else if(data.kind==='s2ktux-exam-activity'){m.touched=true;unsaved=true;}
 else if(data.kind==='s2ktux-exam-size'&&Number.isFinite(data.height))m.frame.style.height=Math.min(1800,Math.max(450,data.height))+'px';
 else if(data.kind==='s2ktux-exam-failed'){m.error=data.error;m.reject(Error(`Máquina ${node}: ${data.error}`));}
 else if(data.kind==='s2ktux-exam-result'){
  const job=pending.get(data.requestId);if(!job||job.node!==node)return;
  pending.delete(data.requestId);clearTimeout(job.timeout);if(data.error)job.reject(Error(data.error));else job.resolve(data.result);
 }
});
async function createMachine(node,restored,sealed=false){
 const frame=document.createElement('iframe');frame.title=`Terminal de la máquina ${node}`;frame.allow='clipboard-read; clipboard-write';frame.hidden=node!==selected;
 const ready=new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error(`La máquina ${node} no pudo prepararse.`)),900000);
  machines.set(node,{frame,ready:false,touched:restored?.touched||false,timer,resolve:()=>{clearTimeout(timer);resolve();},reject:e=>{clearTimeout(timer);reject(e);}});
 });
 const url=new URL('v86-test.html',location.href);url.searchParams.set('exam',attempt);url.searchParams.set('room',room);url.searchParams.set('node',node);url.searchParams.set('embed','exam');
 if(restored){url.searchParams.set('resume',saved.revision);if(sealed)url.searchParams.set('sealed','1');}
 if(node==='2')url.searchParams.set('scenario','recovery');frame.src=url.href;$('#exam-machines').append(frame);selectNode(selected);await ready;
}
function showTime(ms){$('#exam-time').textContent=timeText(Math.ceil(ms/1000));}
function tick(){const ms=Math.max(0,deadline-Date.now());showTime(ms);if(!ms&&phase==='running')void finish(true);}
function startClock(){deadline=Date.now()+remainingMs;clock=setInterval(tick,1000);tick();}
function pauseClock(){
 if(clock!==undefined){remainingMs=Math.max(0,deadline-Date.now());clearInterval(clock);clock=undefined;}
 showTime(remainingMs);
}
async function startMachine(node){
 if(machines.has(node)||!['intro','running','failed'].includes(phase))return;
 pauseClock();
 phase='preparing';updateControls();startup.begin(`Preparando máquina ${node}…`,{keepDetails:node==='2'});$('#exam-status').textContent=`Preparando máquina ${node}… Cronómetro pausado durante la preparación.`;
 try{
  await createMachine(node);if(phase!=='preparing')return;startedAt??=Date.now();
  phase='running';unsaved=true;selectNode(selected);startClock();
  $('#exam-status').textContent=`Máquina ${node} disponible.`;
  startup.ready();
 }catch(error){
  if(phase!=='preparing')return;
  phase=machines.get('1')?.ready?'running':'failed';selectNode(selected);
  $('#exam-status').textContent=error.message+(phase==='running'?' Puedes continuar en la máquina 1.':' Puedes finalizar este intento o empezar uno nuevo.');
  startup.fail();
  if(phase==='running')startClock();
 }
}
$('#exam-machine-start').onclick=()=>startMachine('2');
function showWorkspace(){
 $('#exam-start').disabled=true;$('#exam-resume').disabled=true;$('#exam-intro').hidden=true;$('#exam-workspace').hidden=false;
 document.documentElement.classList.add('exam-running');selectNode(selected);
}
$('#exam-start').onclick=()=>{
 if(phase!=='intro'||saved&&!confirm('¿Iniciar otro examen? El primer guardado sustituirá al intento anterior.'))return;
 showWorkspace();void startMachine('1');
};
function updateLanding(){
 $('#exam-resume').hidden=!saved;$('#exam-resume').disabled=false;
 $('#exam-resume').textContent=saved?.mode==='grading'?'Reanudar corrección':'Reanudar intento';
 $('#exam-return').hidden=saved?.mode!=='grading'||!saved.remainingMs;
 $('#exam-start').disabled=false;
}
async function restoreAttempt({review=false}={}){
 if(phase!=='intro'||!saved)return;
 const grading=saved.mode==='grading'&&!review;
 phase='restoring';attempt=saved.attempt;selected=saved.selected;startedAt=saved.startedAt;remainingMs=saved.remainingMs;
 for(const [id,index] of Object.entries(saved.indices))indices.set(id,Math.min(index,examQuestions.filter(q=>String(q.node)===id).length-1));
 showTime(remainingMs);showWorkspace();startup.begin('Recuperando el intento guardado…');$('#exam-status').textContent='Recuperando el intento guardado…';
 try{
  for(const node of saved.nodes)await createMachine(node.id,node,grading);
  if(grading){expiredAttempt=!remainingMs;await grade(examQuestions);return;}
  phase='running';updateControls();$('#exam-status').textContent='Intento recuperado del último guardado.';startup.ready();startClock();
  unsaved=false;
 }catch(error){
  for(const machine of machines.values())clearTimeout(machine.timer);
  $('#exam-machines').replaceChildren();machines.clear();phase='intro';
  attempt=randomId();selected='1';startedAt=undefined;remainingMs=EXAM_SECONDS*1000;for(const id of indices.keys())indices.set(id,0);
  $('#exam-intro').hidden=false;$('#exam-workspace').hidden=true;document.documentElement.classList.remove('exam-running');
  $('#exam-status').textContent='No se pudo recuperar el intento. Se conserva el guardado. '+error.message;updateLanding();
 }
}
$('#exam-resume').onclick=()=>restoreAttempt();
$('#exam-return').onclick=()=>{
 if(saved?.mode==='grading'&&saved.remainingMs&&confirm('¿Volver al momento anterior al reinicio? Recuperarás el tiempo restante. Para obtener una nota tendrás que finalizar de nuevo.'))return restoreAttempt({review:true});
};
async function capture(mode){
 const live=[...machines].filter(([,machine])=>machine.ready);
 if(!live.length)throw Error('No hay máquinas listas para guardar.');
 if(mode==='attempt'&&live.length!==machines.size)throw Error('Todavía no se pueden guardar todas las máquinas iniciadas.');
 let sealed=false;
 try{
  const frozen=await Promise.allSettled(live.map(([id])=>request(id,'freeze')));
  const failed=frozen.find(item=>item.status==='rejected');
  if(failed)throw failed.reason;
  const nodes=[];
  for(const [id,machine] of live){
   $('#exam-status').textContent=`Guardando máquina ${id}… No cierres esta pestaña.`;
   nodes.push({id,touched:machine.touched,state:await request(id,'snapshot')});
  }
  saved=await sessions.write({attempt,startedAt,remainingMs,selected,indices:Object.fromEntries(indices),mode,nodes},saved?.revision??null);
  sealed=mode==='grading';
 }finally{
  const resumed=await Promise.allSettled(live.map(([id])=>request(id,'thaw',undefined,sealed)));
  for(const [i,result] of resumed.entries())if(result.status==='rejected')live[i][1].error='La máquina no pudo reanudarse tras guardar.';
 }
 setTimeout(()=>{void navigator.storage?.persist?.().catch(()=>false);},0);
}
$('#exam-save').onclick=async()=>{
 if(phase!=='running')return;
 pauseClock();phase='saving';updateControls();
 try{
  await capture('attempt');
  unsaved=false;
  $('#exam-status').textContent='Intento guardado en este navegador. Puedes reanudarlo desde el tiempo que se muestra.';
 }catch(error){$('#exam-status').textContent='No se pudo guardar. Se conserva el guardado anterior. '+error.message;}
 finally{phase='running';updateControls();startClock();}
};
const unanswered=q=>({id:q.id,points:0,max:q.points,unanswered:true,criteria:q.checks.map(([label])=>({label,ok:false})),observations:[]});
let finalReports=[];
let expiredAttempt=false;
async function finish(expired=false){
 if(!['preparing','running','failed','blocked'].includes(phase))return;
 if(!expired&&!confirm('¿Finalizar el examen y ver los resultados? Este intento quedará cerrado.'))return;
 pauseClock();expiredAttempt=expired||!remainingMs;
 const previousPhase=phase;phase='closing';updateControls();
 if([...machines.values()].some(machine=>machine.ready&&machine.touched)){
  try{await capture('grading');}
  catch(error){
   phase=expiredAttempt?'blocked':previousPhase==='preparing'?'failed':previousPhase;
   updateControls();
   if(expiredAttempt)await Promise.allSettled([...machines].filter(([,m])=>m.ready).map(([id])=>request(id,'lock')));
   $('#exam-status').textContent='No se pudo guardar el respaldo para reiniciar. Vuelve a intentar finalizar. '+error.message;
   if(phase==='running')startClock();
   return;
  }
 }
 await grade(examQuestions);
}
async function grade(questions){
 phase='grading';
 updateControls();
 $('#exam-recheck').disabled=true;
 const unavailable=new Map();
 const nodes=new Set(questions.map(q=>String(q.node)));
 const active=[...machines].filter(([node,m])=>nodes.has(node)&&m.ready&&m.touched);
 if(active.some(([node])=>!rebooted.has(node))){
  $('#exam-status').textContent='Reiniciando las máquinas para comprobar qué se conserva. Puede tardar varios minutos…';
  $('#exam-recheck-status').textContent=$('#exam-status').textContent;
 }
 await Promise.all(active.map(async([node,m])=>{
  try{
   if(m.error)throw Error(m.error);
   const r=await request(node,'lock');
   if(!r.available)throw Error('Linux no está disponible para reiniciar o consultar su estado.');
   if(!rebooted.has(node)){await request(node,'reboot');rebooted.add(node);}
  }catch(error){unavailable.set(node,error.message);}
 }));
 const reports=new Map(finalReports.map(r=>[r.id,r]));
 for(const q of questions){
  const m=machines.get(String(q.node));if(!m?.touched){reports.set(q.id,unanswered(q));continue;}
  $('#exam-status').textContent=`Comprobando máquina ${q.node}: ${q.title}…`;
  $('#exam-recheck-status').textContent=`Comprobando ${q.title}…`;
  try{
   if(!m.ready)throw Error('La máquina no llegó a estar disponible.');
   if(unavailable.has(String(q.node)))throw Error(unavailable.get(String(q.node)));
   if([7,10].includes(q.number)&&unavailable.has('2'))throw Error('No se pudo consultar el servicio de red de la máquina 2 tras el reinicio.');
   reports.set(q.id,scoreQuestion(q,await request(q.node,'check',q.id)));
  }catch(e){reports.set(q.id,{id:q.id,error:e.message,max:q.points});}
 }
 finalReports=examQuestions.map(q=>reports.get(q.id));
 let retentionError;
 if(!finalReports.some(report=>report.error)&&saved?.attempt===attempt){
  try{await sessions.clear(saved.revision);saved=null;}
  catch(error){retentionError=error.message;}
 }
 renderResults(finalReports);
 if(retentionError)$('#exam-recheck-status').textContent='La corrección terminó. No se pudo retirar el respaldo local. '+retentionError;
}
function renderResults(reports){
 phase='finished';$('#exam-workspace').hidden=true;$('#exam-results').hidden=false;document.documentElement.classList.remove('exam-running');
 const incomplete=reports.some(r=>r.error),score=reports.reduce((n,r)=>n+(r.points||0),0);
 $('#exam-score').textContent=`${score}/${EXAM_TOTAL} puntos`;
 const points=$('#exam-score').textContent;$('#exam-score').textContent=Math.round(score/EXAM_TOTAL*100)+' % global';
 const detail=make('small',points);detail.className='exam-score-detail';$('#exam-score').append(detail);
 const summary=document.createElement('section');summary.id='exam-domain-summary';summary.setAttribute('aria-label','Resultados por apartado');
 const previous=$('#exam-domain-summary');if(previous)previous.remove();$('#exam-report').parentElement.before(summary);
 renderDomains(summary,domainResults(examQuestions.map(q=>{const report=reports.find(r=>r.id===q.id);return{domain:rhcsaDomain(q),earned:report.points||0,total:q.points,unverified:!!report.error};})));
 $('#exam-verdict').textContent=incomplete
  ?'Corrección incompleta. Hay tareas sin verificar.'+(saved?.attempt===attempt&&saved.mode==='grading'?' Recarga para repetir la corrección desde el respaldo'+(saved.remainingMs?' o volver al intento con el tiempo que quedaba.':'.'):'')
  :score>=EXAM_PASS?'Aprobado.':'No aprobado. Necesitas 210 puntos.';
 $('#exam-verdict').dataset.result=incomplete?'unverified':score>=EXAM_PASS?'passed':'failed';
 $('#exam-status').textContent=expiredAttempt?'Tiempo agotado. Intento finalizado.':'Intento finalizado.';
 $('#exam-recheck').hidden=!incomplete;
 $('#exam-recheck').disabled=false;
 $('#exam-recheck-status').textContent='';
 const root=$('#exam-report');root.replaceChildren();
 for(const q of examQuestions){
  const r=reports.find(r=>r.id===q.id),item=make('details','');
  const state=r.error?'No se pudo comprobar':r.unanswered?'Sin responder':r.points===q.points?'Correcta':r.points>0?'Parcialmente correcta':'No correcta';
  item.append(make('summary',`Máquina ${q.node} · ${label(q)} · ${q.title} — ${state}`),make('p',q.goal));
  item.dataset.result=r.error?'error':r.unanswered?'unanswered':r.points===q.points?'correct':r.points>0?'partial':'incorrect';
  item.append(make('h3','Tu resultado'));
  if(r.error)item.append(make('p',r.error));else if(r.unanswered)item.append(make('p','No has trabajado en esta máquina.'));
  else{
   for(const c of r.criteria)item.append(make('p',`${c.ok?'Cumplido':'No cumplido'} · ${c.label}`));
   for(const o of r.observations)item.append(make('h4',o.label),make('pre',o.text||'(sin salida)'));
  }
  const solution=document.createElement('div');solution.className='lab-solutions';renderSolutions(solution,solutionsFor('linux',q),{copy:true});
  item.append(make('h3','Una solución válida'),solution);root.append(item);
 }
 globalThis.examReport={startedAt,finishedAt:Date.now(),score,total:EXAM_TOTAL,incomplete,reports};
 for(const m of machines.values())clearTimeout(m.timer);
 for(const job of pending.values()){clearTimeout(job.timeout);job.reject(Error('Intento finalizado.'));}pending.clear();
 if(!incomplete){$('#exam-machines').replaceChildren();machines.clear();}
 $('#exam-results').scrollIntoView({behavior:'smooth',block:'start'});
}
$('#exam-finish').onclick=()=>finish();$('#exam-retry').onclick=()=>location.reload();
$('#exam-recheck').onclick=()=>{if(phase==='finished')return grade(examQuestions.filter(q=>finalReports.some(r=>r.id===q.id&&r.error)));};
window.addEventListener('beforeunload',e=>{
 if(['preparing','saving','closing','restoring','grading','blocked'].includes(phase)||phase==='running'&&unsaved){e.preventDefault();e.returnValue='';}
});
try{saved=await sessions.read();}
catch(error){$('#exam-status').textContent='No se pudo leer el guardado. '+error.message;}
updateLanding();
