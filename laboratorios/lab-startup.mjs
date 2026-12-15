export function createLabStartup(anchor,{message}={}){
 const panel=document.createElement('section');
 panel.className='lab-startup-progress';
 panel.hidden=!message;
 const phase=message||document.createElement('p');
 phase.id ||= 'startup-progress-phase';
 phase.setAttribute('role','status');
 const meter=document.createElement('progress');
 meter.max=100;
 meter.hidden=true;
 meter.setAttribute('aria-labelledby',phase.id);
 const actions=document.createElement('div');
 actions.className='startup-progress-actions';
 anchor.after(panel);
 panel.append(phase,meter,actions);

 return {
  panel,phase,actions,
  show(label,percent){
   if(label!==undefined&&phase.textContent!==label)phase.textContent=label;
   panel.hidden=false;
   panel.dataset.state='loading';
   if(Number.isFinite(percent)&&percent>=0&&percent<100)meter.value=percent;
   else meter.removeAttribute('value');
   meter.hidden=false;
  },
  stop({keep=Boolean(message),failed=false}={}){
   panel.hidden=!keep;
   panel.dataset.state=failed?'failed':'idle';
   meter.hidden=true;
   meter.removeAttribute('value');
  },
 };
}

// Los porcentajes de transferencia se escriben solo tras recibir los bytes.
export function watchLabStartup(status){
 const view=createLabStartup(status,{message:status});
 const update=()=>{
  const text=status.textContent.trim();
  if(/^(?:Cargando|Descargando|Descomprimiendo|Arrancando|Preparando|Recuperando|Reanudando|Reiniciando|Verificando|Registros reales)/i.test(text)){
   const percent=Number(/^(?:Descargando|Recuperando Linux).*?(\d+)\s*%/i.exec(text)?.[1]);
   view.show(undefined,percent);
  }else view.stop({keep:Boolean(text)});
 };
 new MutationObserver(update).observe(status,{childList:true,subtree:true,characterData:true});
 update();
 return view;
}

export function showLabIdentity(heading,text){
 const label=document.createElement('p');
 label.className='lab-environment';
 label.textContent=text;
 heading.before(label);
}

export function showLabWelcome(terminal,text){
 if(terminal.previousElementSibling?.classList.contains('lab-welcome'))return;
 const welcome=document.createElement('p');
 welcome.className='lab-welcome';
 welcome.textContent=text;
 terminal.before(welcome);
}

export function writeLabWelcome(terminal,text,prompt){
 terminal.write('\r\x1b[2K'+text+'\r\n'+prompt);
}

export function showLabExitNotice(anchor,text){
 const note=document.createElement('p');
 note.className='lab-exit-notice';
 note.textContent=text;
 anchor.after(note);
 return note;
}
