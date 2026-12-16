const clean=text=>text.replace(/\r/g,'').replace(/\x1b\[[0-?]*[ -/]*[@-~]/g,'');
export function promptReal(transcript){return /(?:^|\n)(\[[^\n@\]]+@[^\n\]]+ [^\n\]]*\][#$] )$/.exec(clean(transcript))?.[1]||null;}
// Inicio bienvenida de consola
const escape=value=>value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const firefoxTransport='case "${GODEBUG-}" in http2client=0|*,http2client=0) ;; *) export GODEBUG="${GODEBUG:+$GODEBUG,}http2client=0";; esac; ';
const legacyShortcuts="alias k=kubectl; export do='--dry-run=client -o yaml'; printf '\\n";
const startupEcho=new RegExp('(^|\\n)(?:\\x1b\\[\\?2004h)?\\[root@cka-cp1 [^\\]\\r\\n]+\\]# '+
 '(?:'+escape(firefoxTransport)+')?'+escape(legacyShortcuts)+'(__CKA_SHORTCUTS_[a-f0-9]{32}__)'+escape("\\n'")+
 '\\r?\\n(?:\\x1b\\[\\?2004l)?\\r*\\n\\2\\r?\\n','g');
export function limpiarAtajosGuardados(text){return text.replace(startupEcho,'$1');}
// Fin bienvenida de consola
// Solo presentación. No ejecuta órdenes, no fabrica un prompt ni cambia Linux.
export class PresentacionConsola{
 opened=false;text='';restored=false;lastPrompt=null;
 constructor(terminal){this.terminal=terminal;}
 restore(text){if(this.opened)throw Error('La consola ya está abierta');this.text=String(text||'').slice(-300000);this.restored=true;}
 write(text){if(!this.opened)return;this.text=(this.text+text).slice(-300000);this.terminal.write(text);}
 finish(text){
  const actual=promptReal(text),previous=promptReal(this.text);
  if(actual)this.lastPrompt=actual;
  if(!this.opened)return;
  if(actual&&actual===previous&&clean(text).trim()===actual.trim())return;
  this.write(text);
 }
 open(transcript,{diagnostic=false}={}){
  if(this.opened)return;
  const prompt=promptReal(transcript)||this.lastPrompt;
  if(!prompt&&!diagnostic)throw Error('El shell todavía no ha devuelto su prompt');
  this.opened=true;this.terminal.reset();
  // Inicio bienvenida de consola
  if(this.restored&&this.welcome?.ocultarAtajosGuardados)this.text=limpiarAtajosGuardados(this.text);
  // Fin bienvenida de consola
  if(this.restored){const saved=this.text;this.text='';this.write(saved);if(diagnostic)this.write('\r\n'+transcript.slice(-12000));else if(prompt&&promptReal(saved)!==prompt)this.write('\r\n'+prompt);}
  else{this.text='';this.write(diagnostic?transcript.slice(-12000):prompt);}
  // Inicio bienvenida de consola
  if(prompt&&!diagnostic)this.welcome?.(this.terminal,prompt);
  // Fin bienvenida de consola
 }
}
