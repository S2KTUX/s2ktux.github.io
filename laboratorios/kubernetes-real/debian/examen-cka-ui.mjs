import {renderSolutions} from '../../lab-solutions.mjs';
import {TAREAS_CKA} from './examen-cka-banco.mjs?v=146843198f26771b';
import {nuevoIntento,informeCKA,prepararExamenCKA,prepararCredencialExamen,corregirExamenCKA,CKA_CREDENTIAL_DIR} from './examen-cka-motor.mjs?v=0d7210b1b33860e4';
import {SesionesExamen} from './sesiones-examen.mjs?v=0fb81b015ee71b34';
import {showLabIdentity} from '../../lab-startup.mjs?v=20261214';
const $=id=>document.getElementById(id),english=new URL(location.href).searchParams.get('lang')==='en',lang=english?'en':'es';
const say=(es,en)=>english?en:es;
document.title=say('Simulacro CKA','CKA mock exam')+' · S2KTUX';document.querySelector('h1').textContent=say('Simulacro CKA','CKA mock exam');
showLabIdentity(document.querySelector('h1'),say('Entorno real','Real environment'));
document.querySelector('label[for="exam-question"]').textContent=say('Pregunta','Task');
const url=new URL(location.href);for(const [key,value]of Object.entries({mode:'course',level:'avanzado',factory:'v15',tls:'classical','persistent-network':'1','use-scheduling-api':'1',escenario:'cka-exam',clase:'24'}))url.searchParams.set(key,value);
const startFromMenu=url.searchParams.get('start')==='1';
url.searchParams.delete('start');
history.replaceState(history.state,'',url.href);document.documentElement.lang=lang;
let attempt=null,finishing=false,interval=null,autosave=null,saving=null,results=null,lastSavedState=null;
const captureView=()=>JSON.stringify([$('exam-question').value,attempt?.marked,
 ...[...(globalThis.kubeDebianClusterNodes?.values()||[])].map(node=>node.window.kubeDebianVisibleTerminal?.()||'')]);
async function run(node,label,command,timeout){
 const began=performance.now();
 let result;
 try{
  result=await globalThis.kubeDebianClusterCheck(node,label,'export S2KTUX_CKA_CERT='+CKA_CREDENTIAL_DIR+'/tls.crt S2KTUX_CKA_KEY='+CKA_CREDENTIAL_DIR+'/tls.key; '+command,timeout);
  return result;
 }finally{
  if(!attempt)document.dispatchEvent(new CustomEvent('cka-startup-activity',{detail:`${label} · ${result?.ok?say('confirmado','confirmed'):say('falló','failed')} · ${((performance.now()-began)/1000).toFixed(1)} s`}));
 }
}
globalThis.kubeDebianExamRun=run;
$('exam-intro-text').textContent=say('Dos horas, 100 puntos y aprobado desde 66. La preparación de las máquinas queda fuera del tiempo. Podrás finalizar cuando quieras.','Two hours, 100 points, passing score 66. Machine preparation is not timed. You can finish at any time.');
$('exam-session-note').textContent=say('El intento se guarda cada cinco minutos si las terminales están libres. El tiempo sigue corriendo al cerrar.','The attempt is saved every five minutes when the terminals are idle. Time keeps running while the page is closed.');
$('exam-machine-title').textContent=say('Información de las máquinas','Machine information');
$('exam-attempt').querySelector('.lab-practice-label').textContent=say('Actividad del examen','Exam task');
const equipment=document.createElement('p');equipment.className='lab-footnote';equipment.textContent=say('Las dos máquinas se ejecutan en tu navegador. La primera apertura descarga la base del examen.','Both virtual machines run in your browser. The first visit downloads the exam base.');$('exam-machine-info').append(equipment);
$('simulated-exam-link').textContent=say('Usar el CKA simulado','Open the simulated CKA');
$('save-exam').textContent=say('Guardar intento','Save attempt');
$('resume-exam').textContent=say('Reanudar intento','Resume attempt');
$('begin-exam').textContent=say('Iniciar examen','Start exam');$('finish-exam').textContent=say('Finalizar examen','Finish exam');$('exam-mark-label').textContent=say('Marcar para revisar','Flag for review');
function renderQuestion(){
 const index=Number($('exam-question').value),task=TAREAS_CKA[index];
 $('exam-task-title').textContent=say('Pregunta ','Task ')+(index+1);$('exam-task-prompt').textContent=task.prompt[lang];$('exam-mark').checked=attempt?.marked.includes(task.id)||false;
}
function renderIndex(){
 const previous=$('exam-question').value;
 $('exam-question').replaceChildren(...TAREAS_CKA.map((task,i)=>{const option=document.createElement('option');option.value=String(i);option.textContent=say('Pregunta ','Task ')+(i+1)+(attempt?.marked.includes(task.id)?' · ★':'');return option;}));
 if(previous)$('exam-question').value=previous;renderQuestion();
}
$('exam-question').onchange=renderQuestion;
$('exam-mark').onchange=()=>{if(!attempt||finishing)return;const id=TAREAS_CKA[Number($('exam-question').value)].id;attempt.marked=attempt.marked.filter(value=>value!==id);if($('exam-mark').checked)attempt.marked.push(id);renderIndex();};
function clock(){
 const left=Math.max(0,attempt.endsAt-Date.now()),seconds=Math.ceil(left/1000);
 $('exam-clock').textContent=[Math.floor(seconds/3600),Math.floor(seconds%3600/60),seconds%60].map(n=>String(n).padStart(2,'0')).join(':');
 if(!left&&!finishing)finish();
}
function el(tag,text){const item=document.createElement(tag);if(text!==undefined)item.textContent=text;return item;}
function showResults(report){
 $('exam-controls').hidden=true;
 const section=$('exam-results');section.replaceChildren();
 section.append(el('h2',report.unverified?say('Evaluación incompleta','Incomplete assessment'):report.passed?say('Aprobado','Passed'):say('No aprobado','Not passed')));
 section.append(el('p',`${report.score}/100 · ${Math.round(report.elapsedMs/60000)} min`));
 if(report.unverified)section.append(el('p',say('Algunas comprobaciones no han podido ejecutarse. No se presenta un aprobado ni un suspenso definitivo.','Some checks could not run. No final pass or fail is reported.')));
 const names={architecture:say('Arquitectura y configuración','Architecture and configuration'),workloads:say('Workloads y scheduling','Workloads and scheduling'),networking:say('Servicios y redes','Services and networking'),storage:say('Almacenamiento','Storage'),troubleshooting:say('Resolución de problemas','Troubleshooting')};
 const table=el('table'),body=el('tbody');for(const [id,domain]of Object.entries(report.domains)){const row=el('tr');row.append(el('th',names[id]),el('td',domain.percent+' %'));body.append(row);}table.append(body);section.append(table);
 const details=el('details');details.append(el('summary',say('Revisar las preguntas y sus soluciones','Review tasks and solutions')));
 for(const [i,result]of report.tasks.entries()){
  const task=TAREAS_CKA[i],item=el('details'),summary=el('summary',say('Pregunta ','Task ')+(i+1)+` · ${result.earned}/${result.max}`);summary.dataset.result=result.conditions.includes(null)?'unverified':result.earned===result.max?'correct':result.earned>0?'incomplete':'incorrect';item.append(summary);item.append(el('p',task.prompt[lang]));
  const list=el('ul');for(const [n,value]of result.conditions.entries()){const condition=el('li',(value===true?'✓ ':value===false?'✗ ':'? ')+task.conditions[n].label[lang]);condition.dataset.result=value===true?'correct':value===false?'incorrect':'unverified';list.append(condition);}item.append(list);
  const solution=el('div');solution.className='lab-solutions';renderSolutions(solution,[{code:task.solution}],{copy:true});item.append(el('h3',say('Solución de referencia','Reference solution')),solution);details.append(item);
 }
 section.append(details);section.hidden=false;
 const next=el('a',say('Nuevo intento','New attempt'));
 next.href='./examen.html?lang='+lang;
 section.append(next);
}
async function finish(){
 if(!attempt||finishing)return;finishing=true;clearInterval(interval);clearInterval(autosave);attempt.finishedAt=Date.now();$('finish-exam').disabled=true;
 if(saving)await saving;
 $('exam-attempt').hidden=true;$('cluster-status').textContent=say('Evaluando el resultado de las tareas…','Evaluating task results…');
 // La evaluación consulta el estado real; no compara el historial de comandos.
 results=await corregirExamenCKA(run);showResults(informeCKA(results,attempt));
 await saveAttempt();
 $('cluster-status').textContent=say('Evaluación finalizada.','Assessment complete.');
}
$('finish-exam').onclick=()=>finish();
async function saveAttempt(){
 if(!attempt||saving)return saving;
 const metadata={attempt:structuredClone(attempt),question:Number($('exam-question').value),results:results?structuredClone(results):null};
 const viewBeforeSave=captureView();
 $('save-exam').disabled=true;$('exam-save-status').textContent=say('Guardando intento…','Saving attempt…');
 saving=(async()=>{try{
  const record=await globalThis.kubeDebianClusterSave(metadata);
  lastSavedState=viewBeforeSave;
  $('exam-save-status').textContent=say('Guardado a las ','Saved at ')+new Date(record.savedAt).toLocaleTimeString(lang,{hour:'2-digit',minute:'2-digit'});
  globalThis.kubeDebianExamLastSaved=record.savedAt;
 }catch(error){$('exam-save-status').textContent=say('No se ha guardado: ','Not saved: ')+String(error.message||error);}finally{saving=null;$('save-exam').disabled=false;}})();
 return saving;
}
$('save-exam').onclick=()=>saveAttempt();
async function begin(resume){
 $('begin-exam').disabled=$('resume-exam').disabled=true;$('exam-error').textContent='';
 $('exam-intro').hidden=true;
 $('cluster-status').textContent=resume?say('Recuperando tu intento…','Restoring your attempt…'):say('Abriendo el simulacro…','Opening the mock exam…');
 try{
  globalThis.kubeDebianExamResumeRequested=resume;
  await import('./multinodo.mjs?v=bfe1045d6c04ca48');
  document.querySelector('h1').textContent=say('Simulacro CKA','CKA mock exam');
  await $('start-cluster').onclick();
  if(!globalThis.kubeDebianClusterReady||globalThis.kubeDebianClusterErrors?.length)throw Error(say('El clúster no está disponible. No ha comenzado el tiempo.','The cluster is not ready. The timer has not started.'));
  if(resume){
   if(globalThis.kubeDebianClusterRecovered!==true||!globalThis.kubeDebianExamSavedMetadata)throw Error(say('No se ha recuperado el intento.','The attempt was not restored.'));
   await prepararCredencialExamen(run);
   const metadata=globalThis.kubeDebianExamSavedMetadata;attempt=metadata.attempt;results=metadata.results;
   $('exam-question').value=String(metadata.question);
  }else{
   await prepararExamenCKA(run,{fresh:globalThis.kubeDebianClusterRecovered!==true,prepared:globalThis.kubeDebianExamBaseUsed===true,capture:globalThis.kubeDebianExamCacheSave});
  }
  $('nodes').classList.add('cka-console-setup');
  try{
   $('cluster-status').textContent=say('Configurando los atajos en Bash…','Configuring Bash shortcuts…');
   await globalThis.kubeDebianClusterNodes.get('controlplane').window.kubeDebianExamShortcuts();
   globalThis.kubeDebianExamOpenTerminals();
  }finally{$('nodes').classList.remove('cka-console-setup');}
  if(!resume)attempt=nuevoIntento();
  $('exam-attempt').hidden=false;$('exam-controls').hidden=false;renderIndex();
  globalThis.ckaExam={get attempt(){return attempt;},finish,save:saveAttempt,get tasks(){return TAREAS_CKA;}};
  if(attempt.finishedAt&&results){finishing=true;$('exam-attempt').hidden=true;showResults(informeCKA(results,attempt));$('cluster-status').textContent=say('Evaluación finalizada.','Assessment complete.');return;}
  clock();if(!finishing){interval=setInterval(clock,1000);autosave=setInterval(()=>{if(!finishing&&[...globalThis.kubeDebianClusterNodes.values()].every(node=>node.window.kubeDebianSnapshot.idle))saveAttempt();},300000);if(!resume)await saveAttempt();else{lastSavedState=captureView();$('exam-save-status').textContent=say('Intento recuperado del último guardado.','Attempt restored from the last save.');}}
 }catch(error){$('exam-error').textContent=say('No se pudo preparar el CKA real. Puedes usar el CKA simulado. ','Could not prepare the real CKA lab. You can use the simulated CKA. ')+String(error.message||error);}
}
$('begin-exam').onclick=()=>{if(!$('resume-exam').hidden&&!confirm(say('¿Empezar otro examen? Su primer guardado sustituirá el intento anterior.','Start another exam? Its first save will replace the previous attempt.')))return;return begin(false);};
$('resume-exam').onclick=()=>begin(true);
window.addEventListener('beforeunload',event=>{if(saving||attempt&&!attempt.finishedAt&&lastSavedState!==captureView()){event.preventDefault();event.returnValue='';}});
// El acceso se habilita en la portada después de la aceptación nativa.
document.querySelector('#save-cluster').style.display='none';document.querySelector('#reset-cluster').style.display='none';
renderIndex();
$('cluster-status').textContent=say('Listo para preparar.','Ready to prepare.');
let automatic=false;
try{
 const record=await new SesionesExamen().getRawCluster();
 const hasAttempt=Boolean(record?.metadata?.attempt);
 if(startFromMenu){
  automatic=true;
  $('begin-exam').hidden=true;
  void begin(hasAttempt);
 }else if(hasAttempt){
  $('resume-exam').hidden=false;
  $('begin-exam').textContent=say('Empezar otro','Start another');
 }
}catch(error){$('exam-error').textContent=say('No se pudo leer el guardado: ','Could not read the saved attempt: ')+error.message;}
if(!automatic)$('begin-exam').disabled=$('resume-exam').disabled=false;
