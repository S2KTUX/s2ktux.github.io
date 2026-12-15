// El porcentaje representa hitos cumplidos, no una estimación del tiempo.
const stages=4;
const time=new Intl.DateTimeFormat(undefined,{hour:'2-digit',minute:'2-digit',second:'2-digit'});

export function mountLabMilestones(terminal,{status,description='Progreso del arranque'}={}){
 const panel=document.createElement('section');
 panel.className='lab-milestones';
 panel.dataset.state='idle';
 terminal.closest('.lab-page')?.classList.add('lab-terminal-first');
 const line=document.createElement('div');
 line.className='lab-milestones-line';
 const phase=status||document.createElement('p');
 phase.setAttribute('role','status');
 if(!phase.textContent.trim())phase.textContent='Listo para iniciar.';
 const percentage=document.createElement('span');
 percentage.setAttribute('aria-hidden','true');
 const meter=document.createElement('progress');
 meter.max=100;
 meter.setAttribute('aria-label',description);
 const details=document.createElement('details');
 const summary=document.createElement('summary');
 summary.textContent='Detalles';
 const log=document.createElement('ol');
 log.className='lab-milestones-log';
 details.append(summary,log);
 line.append(phase,percentage);
 panel.append(line,meter,details);
 terminal.before(panel);

 let value=0,from,lastText,completed=0;
 function show(next){
  value=Math.max(value,next);
  percentage.textContent=value+' %';
  meter.value=value;
 }
 function add(text){
  text=text.trim();
  if(!text||text===lastText)return;
  lastText=text;
  const row=document.createElement('li');
  row.textContent=time.format(new Date())+(from===undefined?'':' · '+Math.floor((performance.now()-from)/1000)+' s')+' · '+text;
  if(log.childElementCount===24)log.firstElementChild.remove();
  log.append(row);
 }
 function label(text){
  if(text!==undefined){
   if(text===phase.textContent)return;
   phase.textContent=text;
  }
  add(phase.textContent);
 }
 new MutationObserver(()=>add(phase.textContent)).observe(phase,{childList:true,subtree:true,characterData:true});
 label();
 show(0);
 return {
  panel,
  begin(text){
   completed=0;value=0;lastText=undefined;from=performance.now();
   log.replaceChildren();panel.dataset.state='loading';
   show(0);label(text);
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
   show(100);label(text);
  },
  fail(text){
   panel.dataset.state='failed';
   label(text);
  },
  label,
  detail:add,
 };
}
