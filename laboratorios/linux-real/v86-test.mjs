import {Terminal} from './vendor/xterm.mjs';
import {ChunkDisk} from './v86-disk.mjs';
import {LocalSessions,hashBytes} from './v86-sessions.mjs?v=20261114';
import {LinuxExamSessions,packExamMachine} from './v86-exam-sessions.mjs?v=20261130';
import {mountExercisePanel} from './v86-exercise-panel.mjs?v=20261210-intentada';
import {createCheckRunner,atShellPrompt,cleanSerial} from './v86-check-runner.mjs?v=20261204-diagnostico';
import {examSetupCommand} from './v86-exam-setup.mjs?v=20261221-servicios';
import {examQuestions} from './v86-exam-data.mjs?v=20261221-chrony';
import {createEthernetInternet} from './v86-ethernet-internet.mjs?v=20261020-aprendizaje';
import {restartMachine} from './v86-restart.mjs?v=20261020-aprendizaje';
import {attachTerminalClipboard} from './v86-clipboard.mjs?v=20261020-aprendizaje';
import {consoleSetupCommand,practiceAccountsCommand,practiceWelcomeCommand} from './v86-guest-console.mjs?v=20261215-guia';
import {createSerialOutput,appendTranscript} from './v86-serial.mjs';
import {createExamConsole,examConsoleSetupCommand,createExamBootDetector} from './v86-exam-console.mjs?v=20261203';
import {mountLabNotices} from '../lab-notices.mjs';
import {createGuestBootLog} from './v86-boot-log.mjs';
import {verifiedDownload} from '../verified-download.mjs';
import {payloadBase,retryAsset} from './v86-assets.mjs';
import {showLabIdentity,showLabWelcome,writeLabWelcome} from '../lab-startup.mjs?v=20261215';
import {mountLabMilestones} from '../lab-milestones.mjs?v=20261217-registro';
import {guardLabLeave} from '../lab-leave.mjs';
import {realLinuxWelcome} from '../linux-welcome.mjs';
// La consola serie de Linux arranca con 80 columnas. Usar su mismo ancho
// evita que Readline redibuje encima de la línea al continuar un comando.
const terminal=new Terminal({cols:80,rows:28,scrollback:5000,fontSize:15,fontFamily:'"Share Tech Mono", monospace',theme:{background:'#161009',foreground:'#e9ddc7',cursor:'#e0a458',selectionBackground:'#6b543f'}});
terminal.open(document.querySelector('#terminal'));
const status=document.querySelector('#status');globalThis.vmTranscript='';globalThis.vmTerminal=terminal;
if(!new URL(location.href).searchParams.has('embed'))mountLabNotices(document.querySelector('main'));
let emulator,identity,busy=false,savedRecord,activeSave,resetting=false,inputPending=false,serialOutput,displayTranscript='';
window.addEventListener('pagehide',()=>globalThis.labInternet?.destroy());
const sessions=new LocalSessions();
const params=new URL(location.href).searchParams;
const examAttempt=params.get('exam');
const examMode=/^[a-f0-9]{32}$/.test(examAttempt||'')&&params.get('embed')==='exam'&&parent!==window;
const examRoom=/^[a-f0-9]{32}$/.test(params.get('room')||'')?params.get('room'):examAttempt;
const examResume=examMode&&params.get('resume');
const consoleBox=document.querySelector('#terminal');
const bootDetails=document.querySelector('#boot-details');
const startup=examMode?null:mountLabMilestones(consoleBox.closest('.console'),{status,source:'Linux'});
function reportBoot(text,source){
 if(examMode)parent.postMessage({kind:'s2ktux-exam-startup-log',attempt:examAttempt,text,source},location.origin);
 else startup.detail(text,source);
}
const leave=examMode?null:guardLabLeave();
let originalBootText='',bootLogFrame,bootLine='';
function renderOriginalBootLog(){
 if(!bootDetails.open||bootLogFrame!==undefined)return;
 bootLogFrame=requestAnimationFrame(()=>{bootLogFrame=undefined;bootDetails.querySelector('pre').textContent=originalBootText;});
}
bootDetails.addEventListener('toggle',renderOriginalBootLog);
function showStartupLog(text,recorded=false){
 const clean=cleanSerial(text);
 if(!examMode){
  bootDetails.hidden=false;
  originalBootText=appendTranscript(originalBootText,clean,100000);
  renderOriginalBootLog();
 }
 const lines=(recorded?clean:bootLine+clean).split('\n');
 if(!recorded)bootLine=lines.pop().slice(-320);
 for(const line of lines){
  const value=line.trim();
  // En arranque se leen mensajes del kernel y estados de servicios. El texto
  // de teclas, prompts y comandos internos queda fuera del registro común.
  if(!/^(?:\[\s*\d+(?:\.\d+)?\]|\[\s*(?:OK|FAILED)\s*\]|\S+\.service\s+loaded\s+active\s+running\b)/.test(value))continue;
  const service=/\.service\s+loaded|^\[\s*(OK|FAILED)/.test(value);
  reportBoot(value.slice(0,250),service?'systemd':recorded?'Kernel · archivo':'Kernel');
 }
}
let welcomed=false;
function welcome(prompt){
 if(welcomed)return false;
 welcomed=true;
 const text=examMode?'Entorno real · Lee la pregunta de esta máquina.':
  recoveryScenario?'Entorno real · Recupera root desde GRUB siguiendo el curso.':realLinuxWelcome.join('\r\n');
 if(prompt)writeLabWelcome(terminal,text,prompt);
 else showLabWelcome(consoleBox,text);
 return Boolean(prompt);
}
if(examMode){
 const report=()=>parent.postMessage({kind:'s2ktux-exam-startup',attempt:examAttempt,text:status.textContent},location.origin);
 new MutationObserver(report).observe(status,{childList:true,subtree:true,characterData:true});
}else{
 showLabIdentity(document.querySelector('h1'),'Entorno real');
 consoleBox.closest('.console').after(document.querySelector('#session-status'));
 bootDetails.after(document.querySelector('#exercise-panel'));
}
let examPrepared=false,examReadySent=false,examLocked=false,examConsole,examBootDetector,examFreeze;
function notifyExamReady(){
 if(examMode&&!examReadySent){welcome();examReadySent=true;parent.postMessage({kind:'s2ktux-exam-ready',attempt:examAttempt},location.origin);}
}
let initialRecoveryRestart=false;
const recoveryScenario=params.get('scenario')==='recovery';
let recoveryBootPending=recoveryScenario;
let consolePrepared=false,consolePreparing=false,consolePreparationFailed=false;
let guestBootLog,examStartupStep; let qaBaked=false;
let internetUnavailable=false;
const readyMessage=()=>'Laboratorio disponible.'+(internetUnavailable?' Internet no está disponible. Puedes seguir usando Linux.':'');
const defaultFinal=!['boot','disk','estado','motor','extras'].some(name=>params.has(name));
const bootGrub=defaultFinal||params.get('boot')==='grub';
const requestedDisk=params.get('disk')||(defaultFinal?'final':null);
const diskProfile=requestedDisk==='final'?'grub-rhcsa-final':requestedDisk==='rhcsa'?'grub-rhcsa':requestedDisk==='curso'?'grub-curso':requestedDisk==='ampliado'?'grub-ampliado':requestedDisk==='completo'?'grub-completo':'grub';
const stateName=params.get('estado')||(defaultFinal?'grub-rhcsa-final':bootGrub?'frio':'persistente');
const motorName=new URL(location.href).searchParams.get('motor')==='original'?'original':['grub-ampliado','grub-curso','grub-rhcsa','grub-rhcsa-final'].includes(diskProfile)?'rhcsa':'reinicio';
const extras=new URL(location.href).searchParams.get('extras')==='yes';
const nodeName=new URL(location.href).searchParams.get('node')==='2'?'2':'1';
const supportsExercises=['grub-curso','grub-rhcsa','grub-rhcsa-final'].includes(diskProfile);
const exerciseRunner=createCheckRunner(text=>sendSerialText(text),()=>!!emulator&&!busy&&!inputPending&&atShellPrompt(globalThis.vmTranscript),examMode?600000:undefined);
const exercisePanel=mountExercisePanel(document.querySelector('#exercise-panel'),async exercise=>{
    if(busy||inputPending||!atShellPrompt(globalThis.vmTranscript))throw Error('Vuelve al prompt de Linux y deja la línea vacía antes de comprobar. No se interrumpen comandos ni editores.');
  const promise=exerciseRunner.run(exercise);
  busy=true;document.querySelector('#save').disabled=true;updateExerciseAvailability();
  try{return await promise;}
  finally{busy=false;document.querySelector('#save').disabled=!emulator;updateExerciseAvailability();}
});
function updateExerciseAvailability(){
 document.querySelector('#exercise-panel').hidden=!supportsExercises||!consolePrepared||recoveryBootPending;
 const ready=!!emulator&&!busy&&!resetting&&!recoveryBootPending&&!examLocked;
 const reason=!emulator?'Inicia el laboratorio para comprobar.':!ready?'Espera a que Linux termine la operación.':'Vuelve al prompt de Linux y deja la línea vacía para comprobar.';
 exercisePanel.setEnabled(supportsExercises&&ready&&!inputPending&&atShellPrompt(globalThis.vmTranscript),reason);
 document.querySelector('#reboot').disabled=!ready;document.querySelector('#save').disabled=!ready;
}
const sessionKey='v86:'+stateName+':'+motorName+(bootGrub?':grub':'')+(diskProfile!=='grub'?':'+requestedDisk:'')+(extras?':extras':'')+(nodeName==='2'?':node2':'')+(recoveryScenario?':recovery':'')+(examMode?':exam:'+examAttempt:'');
const sessionStatus=document.querySelector('#session-status');
let previousSessionSha=null;
const otherNode=new URL(location.href);otherNode.searchParams.set('node',nodeName==='1'?'2':'1');
if(defaultFinal){otherNode.searchParams.set('boot','grub');otherNode.searchParams.set('disk','final');otherNode.searchParams.set('estado','grub-rhcsa-final');}
document.querySelector('#other-node').href=otherNode.href;
document.querySelector('#node-name').textContent='Máquina '+nodeName;
if(recoveryScenario){
 document.querySelector('h1').textContent='Recuperación de root';
 document.querySelector('#recovery-note').hidden=false;
 document.querySelector('#recovery-link').hidden=true;
 document.querySelector('#network-note').hidden=true;
}
const encoder=new TextEncoder();
function sendSerialText(text){const bytes=encoder.encode(text);for(let offset=0;offset<bytes.length;offset+=16384)emulator.serial0_send(String.fromCharCode(...bytes.subarray(offset,offset+16384)));}
terminal.onData(text=>{if(examLocked||busy||resetting||recoveryBootPending||!emulator)return;if(examMode)parent.postMessage({kind:'s2ktux-exam-activity',attempt:examAttempt},location.origin);else if(!/^\x1b\[\d+;\d+R$/.test(text))leave.changed();inputPending=true;updateExerciseAvailability();sendSerialText(text);});
attachTerminalClipboard(terminal,document.querySelector('#terminal'),{
 canPaste:()=>!examLocked&&!!emulator&&!busy&&!resetting&&!recoveryBootPending,
 notify:text=>{document.querySelector('#clipboard-status').textContent=text;}
});
async function prepareConsole(){
 if(consolePrepared||consolePreparing||consolePreparationFailed||!emulator||busy||inputPending||!atShellPrompt(globalThis.vmTranscript))return;
 // Una sesión guardada en vi, passwd o login no se interrumpe. Esperar a root.
 const rootShell=/(?:^|\n)(?:V86TEST# |\[root@[^\n]+\]# )$/.test(cleanSerial(globalThis.vmTranscript.slice(-1500)));
 consolePreparing=true;
 status.textContent=recoveryScenario?'Preparando Linux para recuperar root desde GRUB…':examMode?'Configurando la consola y los servicios del examen…':'Preparando el prompt de Linux…';
 const password=Array.from(crypto.getRandomValues(new Uint8Array(24)),b=>b.toString(16).padStart(2,'0')).join('');
 try{
   const initialClock=!savedRecord?Math.floor(Date.now()/1000):undefined;
   let examSetup='';
   if(examMode&&rootShell){
    const marker='__S2KTUX_EXAM_BOOT_'+crypto.randomUUID().replaceAll('-','')+'_';
    const labels=['Aplicando la configuración de los servicios del examen…','Conectando el canal de comprobación…','Configurando el tamaño de terminal y confirmando el prompt…'];
    let tail='';
    examStartupStep=text=>{
     const lines=(tail+cleanSerial(text)).split('\n');tail=lines.pop().slice(-320);
     for(const line of lines){
      const step=line.startsWith(marker)?/^([0-2])$/.exec(line.slice(marker.length)):null;
      if(step)status.textContent=labels[Number(step[1])];
     }
    };
    const stage=index=>`printf '\\n${marker}${index}\\n' && `;
    const services=qaBaked&&nodeName==='2'?'cat /proc/sys/kernel/random/boot_id > /var/lib/s2ktux-exam/initial-boot-id && touch /var/lib/s2ktux-exam-'+examAttempt:examSetupCommand(examAttempt,nodeName);
    examSetup=stage(0)+services+' && '+stage(1)+examConsoleSetupCommand()+' && '+stage(2);
   }
   const setup=rootShell?(examMode?examSetup:!recoveryScenario?practiceAccountsCommand()+' && ':'')+consoleSetupCommand(recoveryScenario,password,initialClock,!savedRecord&&!examMode,examMode?undefined:nodeName==='2'?'s2ktux-lab-2':'s2ktux-lab'):"stty -F /dev/tty cols 80 rows 28 && export PS1='[\\u@\\h \\W]\\$ '";
   let command=qaBaked&&rootShell&&!savedRecord&&!examMode&&!recoveryScenario?'stty -F /dev/tty cols 80 rows 28 && date -u -s @'+initialClock:setup;
   if(!examMode&&!recoveryScenario)command+=' && '+practiceWelcomeCommand(rootShell);
   if(rootShell&&!savedRecord&&!recoveryScenario){
     const nonce=Array.from(crypto.getRandomValues(new Uint8Array(12)),b=>b.toString(16).padStart(2,'0')).join('');
     let journal=false,services=false;
     guestBootLog=createGuestBootLog(nonce,text=>{
      if(!journal){
       journal=true;
       reportBoot('Últimos mensajes del arranque anterior. Las horas indican cuándo se leyeron.','journalctl');
      }
      if(!services&&/\.service\s+loaded/.test(text)){
       services=true;
       reportBoot('Servicios en ejecución al consultar la máquina.','systemctl');
      }
      showStartupLog(text,true);
     });
     command+=' && '+guestBootLog.command;
   }
   const promise=exerciseRunner.run({checks:[]},command);
   busy=true;document.querySelector('#save').disabled=true;updateExerciseAvailability();
   const result=await promise;
   if(examMode)await examConsole.wait();
   // Conservar los controles reales de Readline (incluido bracketed paste).
   // Ocultar los comandos de preparación no debe cambiar el protocolo de la TTY.
   const actualPrompt='\r\n'+result.serial.slice(result.serial.lastIndexOf('\n')+1);
   consolePrepared=true;
   if(examMode)examPrepared=true;
   if(recoveryScenario&&result.output.includes('\nRECOVERY_REBOOT_REQUIRED\n')){
     terminal.write((actualPrompt.match(/\x1b\[\?2004[hl]/g)||[]).join(''));
     document.documentElement.dataset.vmState='running';
     status.textContent='Reiniciando para recuperar root desde GRUB…';
     initialRecoveryRestart=true;
     sendSerialText('reboot\n');
   }else{
     recoveryBootPending=false;
     if(!welcomed){terminal.write('\r\n');welcome(actualPrompt.slice(2));}
     else terminal.write(actualPrompt);
     displayTranscript=appendTranscript(displayTranscript,actualPrompt,100000);
     document.documentElement.dataset.vmState='shell';status.textContent=readyMessage();
     notifyExamReady();
   }
 }catch(error){consolePreparationFailed=true;if(!bootDetails.hidden)bootDetails.open=true;status.textContent=error.message;startup?.fail();document.documentElement.dataset.vmState='failed';if(examMode)parent.postMessage({kind:'s2ktux-exam-failed',attempt:examAttempt,error:error.message},location.origin);}
 finally{
  examStartupStep=undefined;consolePreparing=false;busy=false;document.querySelector('#save').disabled=!emulator;updateExerciseAvailability();
  if(document.documentElement.dataset.vmState==='shell')startup?.ready();
 }
}
document.querySelector('#reset').onclick=async()=>{
  if(!confirm('¿Resetear esta máquina? Se borrará su sesión guardada y volverán a cero el sistema y el disco de prácticas. La otra máquina no cambia.'))return;
  resetting=true;busy=true;activeSave?.abort();
  updateExerciseAvailability();
  try{await sessions.delete(sessionKey);leave?.saved();location.reload();}
  catch(error){resetting=false;busy=false;await emulator?.run();document.querySelector('#save').disabled=false;updateExerciseAvailability();sessionStatus.textContent='No se pudo borrar el guardado: '+error.message;}
};
document.querySelector('#reboot').onclick=async()=>{
 if(examLocked||!emulator||busy||resetting)return;
 if(!confirm('¿Reiniciar la máquina para entrar en GRUB? Es un reinicio forzado, como pulsar el botón de reinicio de un ordenador. No borra los discos, pero puede perder escrituras pendientes. Si tienes una shell abierta, es preferible usar reboot.'))return;
 document.documentElement.dataset.vmState='running';inputPending=true;busy=true;updateExerciseAvailability();
 status.textContent='Reiniciando Linux… El arranque y el reetiquetado pueden tardar 5–10 minutos, o más según tu equipo.';
 document.querySelector('#result').hidden=true;
 try{await restartMachine(emulator,[vmDisk,vmPracticeDisk]);terminal.focus();}
 catch(error){document.documentElement.dataset.vmState='failed';status.textContent='No se pudo reiniciar: '+error.message;document.querySelector('#result').textContent=status.textContent;document.querySelector('#result').hidden=false;}
 finally{busy=false;updateExerciseAvailability();}
};
globalThis.vmSaveSession=async()=>{
  if(examMode)throw Error('El modo examen no tiene guardado de sesión. La práctica libre no se modifica.');
  if(!emulator||busy||recoveryBootPending||!identity)throw Error('La máquina aún no está disponible para guardar.');
  busy=true;document.querySelector('#save').disabled=true;
  updateExerciseAvailability();
  const saveController=new AbortController();activeSave=saveController;
  sessionStatus.textContent='Guardando la máquina completa. No cierres esta pestaña…';
  try{
    await emulator.stop();serialOutput?.flush();await Promise.all([vmDisk.settle(),vmPracticeDisk.settle()]);
    const state=await emulator.save_state();
    savedRecord=await sessions.save(sessionKey,identity,state,displayTranscript,previousSessionSha,saveController.signal);
    previousSessionSha=savedRecord.sha256;
    leave?.saved();
    sessionStatus.textContent='Sesión guardada: '+new Date(savedRecord.savedAt).toLocaleString()+' · '+(savedRecord.packedBytes/1048576).toFixed(1)+' MiB.';
    setTimeout(()=>{void navigator.storage?.persist?.().catch(()=>false);},0);
    return {savedAt:savedRecord.savedAt,bytes:savedRecord.bytes,packedBytes:savedRecord.packedBytes};
  }catch(error){if(!resetting)sessionStatus.textContent='No se pudo guardar; se conserva el guardado anterior: '+error.message;throw error;}
  finally{if(activeSave===saveController)activeSave=null;if(!resetting){await emulator.run();busy=false;document.querySelector('#save').disabled=false;document.querySelector('#reset').disabled=false;updateExerciseAvailability();terminal.focus();}}
};
document.querySelector('#save').onclick=()=>globalThis.vmSaveSession().catch(console.error);
document.querySelector('#start').onclick=async()=>{
  document.querySelector('#start').disabled=true;status.textContent='Cargando Linux real…';
  startup?.begin();
  const internetEnabled=!examMode;
  const base=new URL('./assets/v86-test/',import.meta.url);
    const qaVariant=examMode&&nodeName==='2'?1:!examMode&&!recoveryScenario&&nodeName==='1'?0:null;
  const fail=error=>{document.documentElement.dataset.vmState='failed';status.textContent='Laboratorio detenido: '+error.message;startup?.fail();document.querySelector('#result').hidden=false;document.querySelector('#result').textContent=error.recoverableDownload?'Vuelve a cargar esta página. Tu guardado se conserva.':'Puedes usar Reset para empezar con la base limpia; perderás el guardado de esta máquina.';console.error(error);emulator?.stop();if(examMode)parent.postMessage({kind:'s2ktux-exam-failed',attempt:examAttempt,error:error.message},location.origin);};
  try{
    const assets=payloadBase(document.querySelector('meta[name="linux-assets-base"]')?.content,base);
    const external=assets.href!==base.href;
    if(diskProfile!=='grub'&&!bootGrub)throw Error('La nueva imagen requiere arranque BIOS/GRUB.');
    const diskBase=bootGrub?new URL(diskProfile+'/',base):base;
    const response=await fetch(new URL('disco-fragmentado.json',diskBase));if(!response.ok)throw Error('La imagen de prueba aún no está preparada');
    const manifest=await response.json();
      // Ensayo acotado de caché: no altera la fábrica ni omite los hashes.
      const requestedCache=new URL(location.href).searchParams.get('cache');
      const cacheMiB=requestedCache===null?192:Number(requestedCache);
      if(![192,384,512].includes(cacheMiB))throw Error('Caché de ensayo inválida');
    const disk=new ChunkDisk(manifest,bootGrub?new URL(diskProfile+'/',assets):assets,fail,cacheMiB);
    const practiceMiB=['grub-ampliado','grub-curso','grub-rhcsa','grub-rhcsa-final'].includes(diskProfile)?2048:1024;
    const empty={format:'s2ktux-blocks-v1',chunkSize:1048576,bytes:practiceMiB*1048576,parts:Array.from({length:practiceMiB},(_,index)=>({index,bytes:1048576,zero:true}))};
    let practiceManifest=empty,practiceBase=base;
    if(extras){
      practiceBase=new URL('extras/',base);const response=await fetch(new URL('disco-fragmentado.json',practiceBase));
      if(!response.ok)throw Error('Disco privado de herramientas no disponible');practiceManifest=await response.json();
    }
    const practice=new ChunkDisk(practiceManifest,extras?new URL('extras/',assets):practiceBase,fail);
    globalThis.vmDisk=disk;globalThis.vmPracticeDisk=practice;
    const prepared=['preparado','administracion','etiquetado','dominios','selinux','persistente','grub','grub-final','grub-reinicio','grub-ampliado','grub-curso','grub-rhcsa','grub-rhcsa-final'].includes(stateName);
    if(stateName.startsWith('grub')&&!bootGrub)throw Error('El estado GRUB requiere el disco y arranque GRUB.');
    if(prepared&&diskProfile!==(['grub-ampliado','grub-curso','grub-rhcsa','grub-rhcsa-final'].includes(stateName)?stateName:'grub'))throw Error('El estado preparado no corresponde a este disco. Usa la entrada de su propia versión.');
    let metadata;
    if(prepared){
      const metadataResponse=await fetch(new URL(qaVariant!==null&&stateName==='grub-rhcsa-final'?'release-state-'+qaVariant+'.json':'estado-'+stateName+'.json',base));
      if(!metadataResponse.ok)throw Error('No hay un estado preparado verificado');
      metadata=await metadataResponse.json(); qaBaked=qaVariant!==null&&metadata.sha256===["64ca29e80bbb1b85113c5c68b656ee30207e87e878a2e86e2dcc4f66bbd17417","af40760968a09bbec0ffb1533945642b5f5d63f678108f0d1eeb9ce52902704a"][qaVariant];
      if(metadata.diskProfile&&metadata.diskProfile!==diskProfile)throw Error('Identidad de disco y estado diferentes.');
      if(diskProfile==='grub-rhcsa-final'&&metadata.imageSha256!==manifest.sha256)throw Error('El estado preparado pertenece a otra versión de la fábrica.');
    }
    identity=await hashBytes(encoder.encode(JSON.stringify({format:1,node:nodeName,manifest,practice:practiceManifest,motor:motorName,
      motorBuild:qaBaked?["1a6bcdafe262829a64732364a1ca30e75b73c9dc2bad240be0d9eb3f31aaffa0","1a6bcdafe262829a64732364a1ca30e75b73c9dc2bad240be0d9eb3f31aaffa0"][qaVariant]:motorName==='rhcsa'?'c064c94714c4b8eeace32782a4013b6132a2331ba5c008abfd67274cc2d29caf':motorName==='reinicio'?'7d13ee9c2494306a6b786a5266d5f875c7fba9178ca00361f5e7c1a12d70c10c':'upstream-1e4f43c95',
      stateName,...(recoveryScenario?{scenario:'recovery-v1'}:{}),factory:metadata?.sha256||null,boot:bootGrub?'bios-grub-v1':'direct-kernel-v2-selinux-config'})));
    savedRecord=null;
    if(examResume){
      savedRecord=await new LinuxExamSessions().machine(examAttempt,examResume,nodeName);
      examLocked=params.get('sealed')==='1';
    }else if(!examMode){
      const original=await sessions.get(sessionKey);
      previousSessionSha=original?.sha256||null;
      if(original?.identity===identity)savedRecord=original;
      else if(original)sessionStatus.textContent='La sesión anterior ya no se puede abrir con esta versión. Al guardar se sustituirá por la nueva.';
    }
    let initialState;
    if(savedRecord){
      status.textContent='Recuperando tu sesión guardada…';
      initialState={buffer:await sessions.unpack(savedRecord,identity)};
      if(examResume){examPrepared=true;consolePrepared=true;}
      globalThis.vmLoadedLocalSession=true;
      recoveryBootPending=false;
      if(typeof savedRecord.terminalText==='string'){
       terminal.write(savedRecord.terminalText);globalThis.vmTranscript=savedRecord.terminalText;displayTranscript=savedRecord.terminalText;
       if(examResume&&atShellPrompt(displayTranscript))welcome(displayTranscript.trimEnd().split('\n').at(-1)+' ');
      }
      sessionStatus.textContent='Recuperado el guardado del '+new Date(savedRecord.savedAt).toLocaleString()+'.';
    }else if(prepared){
      status.textContent='Recuperando una máquina Linux ya arrancada…';
      const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
      const parts=metadata.parts||[{file:metadata.file,bytes:metadata.packedBytes,sha256:metadata.sha256}];
      if(!parts.length||parts.reduce((n,p)=>n+p.bytes,0)!==metadata.packedBytes)throw Error('Lista de estado incompleta');
      const blocks=new Array(parts.length),receivedParts=parts.map(()=>0);let next=0,downloaded=0,verified=0;
      const loading=()=>document.documentElement.dataset.vmState!=='failed';
      const progress=received=>{if(loading()){
        status.textContent=received>=metadata.packedBytes?'Verificando la memoria guardada de Linux…':'Descargando el estado de Linux…';
        startup?.transfer(received,metadata.packedBytes);
        if(examMode&&received<metadata.packedBytes)status.textContent='Recuperando Linux: '+Math.floor(received/metadata.packedBytes*100)+' %';
      }};
      await Promise.all(Array.from({length:Math.min(4,parts.length)},async()=>{
        while(next<parts.length&&loading()){const index=next++,part=parts[index];
          const location=new URL(external?'estados/'+part.sha256+'.gz':part.file,assets);
          const data=await retryAsset(attempt=>{
           if(attempt)reportBoot('Reintentando el fragmento '+(index+1)+' de '+parts.length+'.','Descarga');
           return verifiedDownload(location,{hash:part.sha256,bytes:part.bytes,timeoutMs:30000,notify:received=>{receivedParts[index]=received;progress(receivedParts.reduce((a,b)=>a+b,0));}}).catch(error=>{if(error.message==='No se pudo descargar el recurso de arranque')error.retryable=true;throw error;});
          },'un fragmento del estado de Linux');
          blocks[index]=data;downloaded+=data.byteLength;verified++;
          if(verified===1||verified===parts.length||verified%8===0)reportBoot(verified+' de '+parts.length+' fragmentos verificados · '+(downloaded/1048576).toFixed(1)+' MiB.','SHA-256');
        }
      }));
      const packedBlob=new Blob(blocks);
      if(await digest(await packedBlob.arrayBuffer())!==metadata.sha256)throw Error('Estado preparado alterado');
      status.textContent='Descomprimiendo la memoria guardada de Linux…';
      const buffer=await new Response(packedBlob.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
      if(buffer.byteLength!==metadata.bytes)throw Error('Estado preparado incompleto');
      reportBoot('Memoria descomprimida · '+(buffer.byteLength/1048576).toFixed(1)+' MiB.','gzip');
      initialState={buffer};
    }
    startup?.reach(2);
    const Motor=motorName==='original'?globalThis.V86:(await import('./assets/v86-test/libv86-'+(qaBaked?'release-'+qaVariant:motorName)+'.mjs')).V86;
    const machineOptions={wasm_path:new URL('v86.wasm',base).href,memory_size:768*1048576,
      bios:{url:new URL('seabios.bin',base).href},vga_bios:{url:new URL('vgabios.bin',base).href},
      ...(bootGrub?{}:{bzimage:{url:new URL('vmlinuz',base).href},initrd:{url:new URL('initrd.img',base).href},
        cmdline:'console=ttyS0,115200 root=/dev/sda rw net.ifnames=0 biosdevname=0 tsc=reliable nowatchdog security=selinux selinux=1'+(['selinux','persistente'].includes(stateName)?'':' enforcing=0')}),
      hda:disk,hdb:practice,uart1:!!examResume,
      initial_state:initialState,preserve_mac_from_state_image:true,autostart:!internetEnabled,disable_keyboard:true,disable_mouse:true,disable_speaker:true};
    emulator=globalThis.vm=new Motor(machineOptions);
    globalThis.labWire=new BroadcastChannel(examMode?'s2ktux-v86-exam-network:'+examRoom:'s2ktux-v86-private-network-v1:'+diskProfile+':'+stateName+(recoveryScenario?':recovery':''));
    globalThis.labFrames={sent:0,received:0};
    labWire.onmessage=event=>{if(event.data instanceof Uint8Array){labFrames.received++;emulator.bus.send('net0-receive',event.data);}};
    emulator.add_listener('net0-send',frame=>{labFrames.sent++;labWire.postMessage(frame);});
    serialOutput=createSerialOutput(text=>{
      guestBootLog?.receive(text);
      examStartupStep?.(text);
      examBootDetector?.(text);
      const previousTail=globalThis.vmTranscript.slice(-45);
      const restart=/reboot:\s*Restarting system/.exec(previousTail+text);
      globalThis.vmTranscript=appendTranscript(globalThis.vmTranscript,text);
      if(restart&&restart.index+restart[0].length>previousTail.length){
        document.documentElement.dataset.vmState='running';
        status.textContent='Reiniciando Linux. Puede tardar varios minutos.';
      }
      // Solo el reinicio inicial preparado: Linux ya desmontó y sincronizó
      // sus discos. Drenar el motor evita callbacks viejos tras el reset.
      if(initialRecoveryRestart&&/reboot:\s*Restarting system/.test(globalThis.vmTranscript.slice(-200))){
        initialRecoveryRestart=false;
        queueMicrotask(()=>restartMachine(emulator,[disk,practice]).catch(fail));
      }
      const visible=[];
      // Mantener la detección de los límites de cada comprobación, incluso
      // cuando un bloque contiene su prompt y después mensajes del kernel.
      for(const character of text)if(!exerciseRunner.receive(character))visible.push(character);
      if(visible.length){
        const output=visible.join('');
        if(prepared&&!savedRecord&&!recoveryScenario&&!consolePrepared&&!consolePreparationFailed){
          showStartupLog(output);
        }else{
          if(!savedRecord&&!consolePreparationFailed&&(examMode&&!examReadySent||!consolePrepared))showStartupLog(output);
          terminal.write(output);
          displayTranscript=appendTranscript(displayTranscript,output,100000);
        }
      }
      if(recoveryBootPending&&/GNU GRUB|login:\s*$/.test(cleanSerial(globalThis.vmTranscript.slice(-3000))))recoveryBootPending=false;
      if(atShellPrompt(globalThis.vmTranscript))inputPending=false;
      if(atShellPrompt(globalThis.vmTranscript)&&consolePrepared&&!consolePreparing){document.documentElement.dataset.vmState='shell';status.textContent=readyMessage();}
      if(!consolePrepared&&!consolePreparing)queueMicrotask(prepareConsole);
      if(recoveryScenario&&/login:\s*$/.test(cleanSerial(globalThis.vmTranscript.slice(-300))))status.textContent='Recupera root desde GRUB: la contraseña inicial no se proporciona.';
      updateExerciseAvailability();
      if(examPrepared&&!recoveryBootPending)notifyExamReady();
    });
    emulator.add_listener('serial0-output-byte',byte=>serialOutput.push(byte));
    emulator.add_listener('emulator-ready',()=>{status.textContent=prepared?'Reanudando Linux…':'Arrancando el kernel y systemd…';});
    // Arrancar después de restaurar RAM/UART, no durante emulator-ready.
    emulator.add_listener('emulator-loaded',()=>{
      // Ya está restaurado: las opciones del motor no deben retener otra copia
      // de toda la RAM, especialmente al abrir las dos máquinas del examen.
      delete machineOptions.initial_state;initialState=undefined;
      startup?.reach(3);
      if(examMode){
        try{examConsole=createExamConsole(emulator,{restored:!!examResume});examBootDetector=createExamBootDetector(()=>examConsole.invalidate());}
        catch(error){fail(error);return;}
      }
      if(internetEnabled){
        const internetStatus=state=>{
          if(state==='connecting')return;
          internetUnavailable=state==='unavailable';
          if(document.documentElement.dataset.vmState==='shell'&&!busy)status.textContent=readyMessage();
        };
        try{globalThis.labInternet=createEthernetInternet(emulator.bus,{onStatus:internetStatus});}catch{internetStatus('unavailable');}
        emulator.run();
      }
    });
    let started=false;
    emulator.add_listener('emulator-started',()=>{
      document.querySelector('#save').disabled=recoveryBootPending;
      if(!started){
        started=true;
        if(savedRecord){document.documentElement.dataset.vmState='running';status.textContent=examResume?'Tu máquina Linux ha sido recuperada.':'Preparando la consola de Linux…';updateExerciseAvailability();if(examResume)notifyExamReady();else queueMicrotask(prepareConsole);}
        else if(prepared)emulator.serial0_send('\n');
      }
    });
    setInterval(()=>{document.querySelector('#downloads').textContent='Disco descargado: '+(disk.stats.downloadedBytes/1048576).toFixed(1)+' MiB · '+disk.stats.requests+' fragmentos';},1000);
    terminal.focus();
  }catch(error){fail(error);}
};
// No aceptar el primer clic antes de cargar los módulos y conectar el botón.
document.querySelector('#start').disabled=false;
status.textContent='Listo para iniciar.';
if(examMode){
 window.addEventListener('message',async event=>{
   const data=event.data;
   if(event.origin!==location.origin||event.source!==parent||data?.kind!=='s2ktux-exam-request'||data.attempt!==examAttempt||typeof data.requestId!=='string')return;
   let result,error;
   try{
     if(data.action==='lock'){examLocked=true;document.querySelector('#reboot').disabled=true;result={locked:true,available:examConsole?await examConsole.reconnect():false};}
     else if(data.action==='freeze'){
       if(!examPrepared||busy||examFreeze)throw Error('La máquina todavía no se puede guardar.');
       busy=true;updateExerciseAvailability();
       examFreeze=(async()=>{
         await emulator.stop();serialOutput?.flush();
         await Promise.all([vmDisk.settle(),vmPracticeDisk.settle()]);
       })();
       await examFreeze;result={frozen:true};
     }
     else if(data.action==='snapshot'){
       if(!examFreeze)throw Error('La captura de la máquina no se ha preparado.');
       await examFreeze;
       result=await packExamMachine(identity,await emulator.save_state(),displayTranscript);
     }
     else if(data.action==='thaw'){
       if(examFreeze){
         await examFreeze.catch(()=>{});
         if(data.sealed)examLocked=true;
         try{await emulator.run();}finally{examFreeze=null;busy=false;updateExerciseAvailability();}
       }
       result={running:true};
     }
     else if(data.action==='reboot'&&examLocked){
       if(!examPrepared||busy)throw Error('La máquina no está disponible para reiniciar.');
       busy=true;try{await examConsole.restart();result={rebooted:true};}finally{busy=false;updateExerciseAvailability();}
     }
     else if(data.action==='stop'&&examLocked){await emulator.stop();globalThis.labWire.close();result={stopped:true};}
     else if(data.action==='check'&&examLocked){
       const exercise=examQuestions.find(q=>q.id===data.id&&String(q.node)===nodeName);
       if(!exercise)throw Error('Pregunta no autorizada en esta máquina.');
       if(!examPrepared)throw Error('La máquina no terminó su preparación.');
       await examConsole.wait();
       const task=examConsole.run(exercise);busy=true;
       try{result=await task;}finally{busy=false;}
     }else throw Error('Acción de examen no autorizada.');
   }catch(caught){error=caught.message;}
   parent.postMessage({kind:'s2ktux-exam-result',attempt:examAttempt,requestId:data.requestId,result,error},location.origin);
 });
 document.querySelector('#start').click();
}
if(examMode){
  // Evitar una segunda barra de desplazamiento dentro de la terminal.
  const resize=()=>parent.postMessage({kind:'s2ktux-exam-size',attempt:examAttempt,height:Math.ceil(document.querySelector('#main').scrollHeight)+24},location.origin);
  new ResizeObserver(resize).observe(document.querySelector('#main'));resize();
}
