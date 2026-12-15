export function guardLabLeave(){
 let dirty=false,dialog;
 const unloading=event=>{event.preventDefault();event.returnValue='';};
 function setDirty(value){
  if(dirty===value)return;
  dirty=value;
  if(value)addEventListener('beforeunload',unloading);
  else removeEventListener('beforeunload',unloading);
 }
 function confirmLeave(){
  if(!dialog){
   dialog=document.createElement('dialog');
   dialog.className='lab-leave-dialog';
   dialog.setAttribute('aria-labelledby','lab-leave-title');
   const title=document.createElement('h2');
   title.id='lab-leave-title';
   title.textContent='¿Salir sin guardar?';
   const description=document.createElement('p');
   description.textContent='Tu último guardado seguirá disponible.';
   const choices=document.createElement('form');
   choices.method='dialog';
   for(const [text,value] of [['Quedarme','stay'],['Salir sin guardar','leave']]){
    const button=document.createElement('button');
    button.value=value;button.textContent=text;choices.append(button);
   }
   dialog.append(title,description,choices);
   document.body.append(dialog);
  }
  dialog.returnValue='stay';
  return new Promise(resolve=>{
   dialog.addEventListener('close',()=>resolve(dialog.returnValue==='leave'),{once:true});
   dialog.showModal();
  });
 }
 document.addEventListener('click',async event=>{
  if(!dirty||event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||!(event.target instanceof Element))return;
  const link=event.target.closest('a[href]');
  if(!link||link.hasAttribute('download')||link.target&&link.target!=='_self')return;
  const destination=new URL(link.href,location.href);
  if(!['https:','http:'].includes(destination.protocol)||destination.origin===location.origin&&destination.pathname===location.pathname&&destination.search===location.search&&destination.hash)return;
  event.preventDefault();
  if(!dialog?.open&&await confirmLeave()){setDirty(false);location.assign(destination.href);}
 });
 return {changed:()=>setDirty(true),saved:()=>setDirty(false)};
}
