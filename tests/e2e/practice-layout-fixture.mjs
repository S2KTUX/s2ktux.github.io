// Las pruebas del catálogo montan los controles reales sin arrancar una VM.
// La puerta de arranque se comprueba por separado en lab-startup.spec.mjs.
export function exposePracticeLayout(page){
 return page.addInitScript(()=>{
  document.addEventListener('DOMContentLoaded',()=>{
   const style=document.createElement('style');
   style.textContent='html:not(.exam-embed) #exercise-panel[hidden],#docker-practices[hidden],#exercises[hidden]{display:block!important}';
   document.head.append(style);
  },{once:true});
 });
}
