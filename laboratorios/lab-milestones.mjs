// El porcentaje representa hitos cumplidos, no una estimación del tiempo.
const stages=4;
const logLimit=80;
const time=new Intl.DateTimeFormat(undefined,{hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});

export function mountLabMilestones(terminal,{status,english=false,source='S2KTUX',description=english?'Startup progress':'Progreso del arranque'}={}){
 const say=(es,en)=>english?en:es;
 const panel=document.createElement('section');
 panel.className='lab-milestones';
 panel.dataset.state='idle';
 terminal.closest('.lab-page')?.classList.add('lab-terminal-first');
 const line=document.createElement('div');
 line.className='lab-milestones-line';
 const phase=status||document.createElement('p');
 phase.setAttribute('role','status');
 if(!phase.textContent.trim())phase.textContent=say('Listo para iniciar.','Ready to start.');
 const percentage=document.createElement('span');
 percentage.setAttribute('aria-hidden','true');
 const meter=document.createElement('progress');
 meter.max=100;
 meter.setAttribute('aria-label',description);
 const details=document.createElement('details');
 const summary=document.createElement('summary');
 summary.textContent=say('Detalles','Details');
 const body=document.createElement('div');
 body.className='lab-milestones-details';
 const waiting=document.createElement('p');
 waiting.className='lab-milestones-waiting';
 const log=document.createElement('ol');
 log.className='lab-milestones-log';
 log.tabIndex=0;
 log.setAttribute('aria-label',say('Registro de arranque','Startup log'));
 body.append(waiting,log);
 details.append(summary,body);
 line.append(phase,percentage);
 panel.append(line,meter,details);
 terminal.before(panel);

 const records=[];
 let value=0,from,lastText,completed=0,phaseStarted,renderFrame,timer;
 function renderWait(){
  waiting.hidden=panel.dataset.state!=='loading';
  if(waiting.hidden)return;
  const now=performance.now(),elapsed=Math.floor((now-from)/1000),duration=Math.floor((now-phaseStarted)/1000);
  const quiet=Math.floor((Date.now()-(records.at(-1)?.at??Date.now()))/1000);
  waiting.textContent=elapsed+say(' s en total · ',' s total · ')+duration+say(' s en esta fase.',' s in this phase.')+
   (quiet>=5?say(' Sin nuevos registros en ',' No new output for ')+quiet+' s.':'');
 }
 function renderLog(){
  renderFrame=undefined;
  if(!details.open)return;
  const atEnd=log.scrollTop+log.clientHeight>=log.scrollHeight-4;
  const rows=document.createDocumentFragment();
  for(const entry of records){
   const row=document.createElement('li'),stamp=document.createElement('time');
   stamp.dateTime=new Date(entry.at).toISOString();
   stamp.textContent=time.format(entry.at)+(entry.elapsed===null?'':' +'+entry.elapsed+' s');
   const origin=document.createElement('strong'),message=document.createElement('span');
   origin.textContent=entry.source;message.textContent=entry.text;
   row.append(stamp,origin,message);rows.append(row);
  }
  log.replaceChildren(rows);
  if(atEnd)log.scrollTop=log.scrollHeight;
 }
 function flushDetails(){
  if(details.open&&renderFrame===undefined)renderFrame=requestAnimationFrame(renderLog);
 }
 details.addEventListener('toggle',()=>{
  clearInterval(timer);
  if(details.open){renderWait();flushDetails();if(panel.dataset.state==='loading')timer=setInterval(renderWait,1000);}
 });
 details.addEventListener('keydown',event=>{
  if(event.key==='Escape'){details.open=false;summary.focus();}
 });
 function show(next){
  value=Math.max(value,next);
  const text=value+' %';
  if(percentage.textContent!==text)percentage.textContent=text;
  if(!meter.hasAttribute('value')||meter.value!==value)meter.value=value;
 }
 function add(text,origin=source){
  if(typeof text!=='string')return;
  text=text.replace(/[\u0000-\u001f\u007f]+/g,' ').replace(/\s+\d+\s*%$/, '').trim().slice(0,320);
  if(!text||text===records.at(-1)?.text&&origin===records.at(-1)?.source)return;
  records.push({text,source:origin,at:Date.now(),elapsed:from===undefined?null:Math.floor((performance.now()-from)/1000)});
  if(records.length>logLimit)records.shift();
  flushDetails();
 }
 function label(text){
  if(text!==undefined&&text!==phase.textContent)phase.textContent=text;
  const current=phase.textContent.trim();
  if(!current||current===lastText)return;
  lastText=current;phaseStarted=performance.now();
  if(panel.dataset.state!=='idle')add(current);
  if(details.open)renderWait();
 }

 new MutationObserver(()=>label()).observe(phase,{childList:true,subtree:true,characterData:true});
 addEventListener('pagehide',()=>clearInterval(timer));
 addEventListener('pageshow',event=>{if(event.persisted&&details.open&&panel.dataset.state==='loading')timer=setInterval(renderWait,1000);});
 label();show(0);renderWait();
 return {
  panel,
  begin(text,{keepDetails=false}={}){
   completed=0;value=0;lastText=undefined;from=performance.now();
   if(!keepDetails)records.length=0;
   phaseStarted=from;panel.dataset.state='loading';
   clearInterval(timer);if(details.open)timer=setInterval(renderWait,1000);
   flushDetails();show(0);label(text);renderWait();
  },
  transfer(received,total,text){
   if(panel.dataset.state!=='loading')return;
   if(completed===0&&Number.isFinite(received)&&Number.isFinite(total)&&total>0&&received>=0)
    show(Math.floor(100/stages*Math.min(1,received/total)));
   label(text);
  },
  reach(step,text){
   if(panel.dataset.state!=='loading')return;
   if(Number.isInteger(step)&&step>=0&&step<stages){
    completed=Math.max(completed,step);
    show(Math.floor(100*completed/stages));
   }
   label(text);
  },
  ready(text){
   panel.dataset.state='ready';
   clearInterval(timer);renderWait();show(100);label(text);
  },
  fail(text){
   panel.dataset.state='failed';
   clearInterval(timer);renderWait();label(text);
  },
  label,
  detail:add,
 };
}
