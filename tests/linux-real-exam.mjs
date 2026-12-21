import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {examQuestions,scoreQuestion,EXAM_TOTAL,EXAM_PASS,EXAM_SECONDS} from '../laboratorios/linux-real/v86-exam-data.mjs';
import {examSetupCommand} from '../laboratorios/linux-real/v86-exam-setup.mjs';
import {buildProbe,parseProbe} from '../laboratorios/linux-real/v86-exercises.mjs';
import {createExamBootDetector,createExamConsole} from '../laboratorios/linux-real/v86-exam-console.mjs';
import {examContainerfile,examDnsPython,examGatewayScript,examNode2Information} from '../laboratorios/linux-real/v86-exam-fixtures.mjs';
assert.equal(examQuestions.length,22);
assert.equal(new Set(examQuestions.map(q=>q.id)).size,22);
assert.equal(examQuestions.reduce((n,q)=>n+q.points,0),EXAM_TOTAL);
assert.equal(EXAM_TOTAL,300);assert.equal(EXAM_PASS,210);assert.equal(EXAM_SECONDS,10800);
const sessionControls=name=>readFileSync(new URL('../laboratorios/linux-real/'+name,import.meta.url),'utf8').match(/<div class="controls lab-machine-actions">[^\n]+\n<p id="session-status"[^\n]+/)?.[0];
assert.ok(sessionControls('index.html'));
assert.equal(sessionControls('index.html'),sessionControls('v86-test.html'));
const task=number=>examQuestions.find(q=>q.number===number);
// Ejecutar el script de la pregunta 10 sin consultar servicios del equipo.
// Tras la primera espera, la fuente aparece en estado ?. Sigue siendo válida.
const sourceCheck=task(10).checks[2];
assert.equal(sourceCheck[2],65);
assert.match(sourceCheck[1],/^timeout 60 /);
for(const [state,unit,configured,proc,listed,expected] of [
 ['inactive','disabled',1,1,0,1],
 ['inactive','disabled',1,1,1,0],
 ['active','enabled',0,0,0,0],
 ['activating','enabled',1,1,0,0],
 ['inactive','disabled',0,1,0,0],
 ['inactive','disabled',1,0,0,0],
 ['inactive','disabled',1,2,0,0],
 ['inactive','enabled',1,1,0,0],
]){
 const script=`
 timeout(){ (eval "$4"); }
 sleep(){ waited=1; }
 chronyc(){ if [ "${listed}" = 1 ] || [ "$waited" = 1 ]; then echo '^? 10.42.0.11 0'; else echo '^* 10.42.0.110 0'; fi; }
 systemctl(){ if [ "$4" = ActiveState ]; then echo ${state}; else echo ${unit}; fi; }
 pgrep(){ return ${proc}; }
 grep(){ if [ "$1" = -Eiq ]; then return ${configured}; fi; command grep "$@"; }
 ${sourceCheck[1]}`;
 const result=spawnSync('bash',['-c',script],{encoding:'utf8',timeout:3000});
 assert.equal(result.status,expected,JSON.stringify({state,unit,configured,proc,listed,error:result.stderr}));
}

assert.match(task(1).goal,/puerta de enlace 10\.42\.0\.11/);
assert.doesNotMatch(task(1).goal,/MAC/);
assert.match(task(3).goal,/puerto 82/);
assert.match(task(4).goal,/sysadmin.*harry.*natasha.*sara/);
assert.doesNotMatch(task(5).goal,/umask/);
assert.match(task(6).goal,/EX200 testing/);
assert.match(task(7).goal,/lectura y escritura/);
assert.match(task(8).goal,/\/root\/backup\.tar\.bz2/);
assert.match(task(12).goal,/líneas.*seismic/);
assert.doesNotMatch(task(14).goal,/instala|actualiza/);
assert.match(task(15).goal,/Wgroup.*8 MiB.*WCR.*50 extents/);
assert.doesNotMatch(task(15).goal+task(16).goal,/partición [23]|769|1535|2047/,'No imponer números ni sectores no indicados');
assert.match(task(17).checks[0][1],/dumpe2fs/,'Comprobar el ext4, no solo el dispositivo');
assert.match(task(19).checks[0][1],/runuser -l hermes/);
assert.match(task(20).goal,/http:\/\/10\.42\.0\.11:8080\/Containerfile/);
assert.match(task(21).goal,/mycontainer.*\/opt\/file.*\/opt\/incoming.*\/opt\/process.*\/opt\/output/);
assert.doesNotMatch(task(21).checks[2][1],/container-mycontainer\.service/,'Aceptar nombres distintos de unidad');
assert.match(task(21).checks[1][1],/podman exec/,'Comprobar escritura dentro del contenedor');
assert.match(task(4).checks[3][1],/sudo -k -n.*passwd --help/,'No confundir sudo -l con ejecución sin contraseña');
assert.match(examContainerfile,/FROM localhost\/curso-busybox:1/);
assert.match(examDnsPython,/SOCK_DGRAM/);assert.match(examDnsPython,/tcp_loop/);
assert.match(examGatewayScript,/net\.ipv4\.ip_forward=1/);
assert.match(examNode2Information,/hermes.*2 GiB.*seedvg\/reducible/);
assert.match(examSetupCommand('a'.repeat(32),'2'),/NetworkNamespacePath=\/run\/netns\/exam-servicios/);
assert.match(examSetupCommand('a'.repeat(32),'2'),/loginctl disable-linger hermes/,'No resolver la persistencia antes del alumno');
assert.match(examSetupCommand('a'.repeat(32),'1'),/web-files\.sha256/);
for(const q of examQuestions){
  assert.ok(q.goal&&q.solution&&q.observations.length&&q.checks.length);
  assert.doesNotMatch(q.solution,/pulsa Comprobar ejercicio/,'El examen no tiene comprobación por ejercicio durante el intento');
  assert.ok([1,2].includes(q.node));assert.equal(q.checkUser,undefined);
  const outcomes=ok=>({results:q.checks.map(([label])=>({label,ok})),observations:[]});
  assert.equal(scoreQuestion(q,outcomes(true)).points,q.points);
  assert.equal(scoreQuestion(q,outcomes(false)).points,0);
  const partial=outcomes(false);partial.results[0].ok=true;
  assert.ok(scoreQuestion(q,partial).points>0);
  assert.throws(()=>scoreQuestion(q,{results:[]}));
}
const lv=examQuestions.find(q=>q.number===15),reduce=examQuestions.find(q=>q.number===17);
assert.match(examQuestions.find(q=>q.number===9).checks[0][1],/if x\.strip\(\) and not/,'Las líneas vacías de las tareas de red no deben invalidar la copia de hosts');
assert.doesNotMatch(lv.solution,/mklabel/);assert.match(lv.solution,/exam_disk/);assert.match(lv.solution,/2147483648/);
assert.match(lv.solution,/lsblk -dno PKNAME/,'La identificación debe consultar solo la partición PV, no sus LV hijos');
assert.doesNotMatch(reduce.solution,/mkfs|lvcreate/);assert.match(reduce.solution,/seedvg/);
for(const number of [20,21]){
  const podmanQuestion=examQuestions.find(q=>q.number===number);
  for(const check of podmanQuestion.checks.filter(c=>c[1].includes('runuser -u hermes'))){
    assert.match(check[1],/cd \/home\/hermes &&/,'Podman rootless no debe heredar el directorio /root del corrector');
  }
}
assert.throws(()=>examSetupCommand('bad; rm', '1'));
assert.throws(()=>examSetupCommand('a'.repeat(32), '3'));
assert.doesNotMatch(examSetupCommand('a'.repeat(32),'1'),/mklabel|pvcreate/);
assert.match(examSetupCommand('a'.repeat(32),'2'),/nfs-server|seedvg/);
for(const node of ['1','2']){
  const setup=examSetupCommand('a'.repeat(32),node);
  assert.match(setup,new RegExp('hostnamectl set-hostname nodo'+node+'\\n'));
  assert.match(setup,/restorecon \/etc\/hostname \/etc\/hosts/);
  assert.doesNotMatch(setup,/pendiente1|hostnamectl set-hostname nodo1\.lab\.local/,'La preparación no resuelve el cambio de nombre del ejercicio');
}
assert.match(examQuestions[0].goal,/hostname a serverA\.example\.com/);
assert.match(examQuestions[0].checks[3][1],/hostname.* = servera\.example\.com/,'Corregir el nombre final, no el nombre inicial');
const nonce='a'.repeat(24),q=examQuestions[0];
const output=q.checks.map((c,i)=>`__LAB_${nonce}_${i}=0\n`).join('')+`__LAB_${nonce}_OBS0=${Buffer.from('estado real á').toString('base64')}\n__LAB_${nonce}_END=0\n`;
assert.equal(parseProbe(q,nonce,output).observations[0].text,'estado real á');
assert.match(buildProbe(q,nonce),/base64 -w0/);
assert.throws(()=>parseProbe(q,nonce,output.replace(`__LAB_${nonce}_0=0`,`__LAB_${nonce}_0=124`)));
assert.throws(()=>parseProbe(q,nonce,output.replace(/__LAB_[a-f0-9]{24}_OBS0=[^\n]+\n/,'')));
const guest=readFileSync(new URL('../laboratorios/linux-real/v86-test.mjs',import.meta.url),'utf8');
assert.match(guest,/v86-exam-setup\.mjs\?v=20261221-servicios/,'Renovar la caché de la preparación de examen');
assert.match(guest,/v86-guest-console\.mjs\?v=20261215-guia/,'La consola debe cargar la revisión con la guía de Linux');
assert.match(guest,/examMode\?undefined:nodeName==='2'\?'s2ktux-lab-2':'s2ktux-lab'/,'No renombrar las máquinas del examen');
assert.match(guest,/examConsole\.run\(exercise\)/,'El corrector no utiliza la consola del alumno');
assert.match(guest,/await examConsole\.reconnect\(\)/,'Reconectar la consola independiente después de un reinicio');
const examConsole=readFileSync(new URL('../laboratorios/linux-real/v86-exam-console.mjs',import.meta.url),'utf8');
assert.match(examConsole,/KillSignal=SIGHUP/,'Bash interactivo debe detenerse sin esperar a SIGTERM');
assert.match(examConsole,/TimeoutStopSec=3/);
let boots=0;const detectBoot=createExamBootDetector(()=>boots++);
for(const text of ['salida GNU ','GR','UB',' más texto',' continúa'])detectBoot(text);
assert.equal(boots,1,'Detectar GRUB aunque el motor divida las palabras entre bloques');
for(const text of ['\nreboot: Rest','arting sys','tem','\nLinux'])detectBoot(text);
assert.equal(boots,2,'No repetir un marcador viejo ni perder el reinicio del kernel');
const listeners=new Map();class UART{constructor(cpu,port){assert.equal(port,0x2f8);}}
const fakeVm={v86:{cpu:{devices:{uart0:new UART(null,0x2f8)}}},emulator_bus:{},add_listener:(name,cb)=>listeners.set(name,cb),bus:{send:(name,byte)=>{assert.equal(name,'serial1-input');if(byte===10)for(const c of '\r\nV86TEST# ')listeners.get('serial1-output-byte')(c.charCodeAt(0));}}};
const consoleApi=createExamConsole(fakeVm);
for(const c of 'V86TEST# V86TEST# ')listeners.get('serial1-output-byte')(c.charCodeAt(0));
assert.equal(consoleApi.ready(),false,'Dos prompts concatenados de arranques distintos no son una línea vacía');
assert.equal(await consoleApi.reconnect(),true,'La reconexión solo envía una línea vacía a COM2, nunca al editor del alumno');
consoleApi.invalidate();assert.equal(consoleApi.ready(),false);
for(const q of examQuestions)assert.doesNotMatch(q.goal+' '+q.note,/rd\.break|init=|pulsa Comprobar|con lsblk|espera al menos/i,'Sin pistas del procedimiento durante el examen');
assert.doesNotMatch(examQuestions[0].checks[1][1],/con show examen/,'El nombre del perfil no es una condición oculta');
const recovery=examQuestions.find(q=>q.number==='root');
assert.equal(scoreQuestion(recovery,{results:recovery.checks.map(([label],i)=>({label,ok:i!==0}))}).points,0,'No regalar puntos por la preparación de la recuperación');
for(const number of [3,17]){
 const question=task(number);
 assert.equal(scoreQuestion(question,{results:question.checks.map(([label],i)=>({label,ok:i!==0}))}).points,0,'No regalar puntos por SELinux activo o por el LV sin reducir que ya viene montado');
}
assert.match(guest,/examMode\?':exam:'\+examAttempt/);
assert.match(guest,/await new LinuxExamSessions\(\)\.machine\(examAttempt,examResume,nodeName\)/);
assert.match(guest,/else if\(!examMode\)\{\s*const original=await sessions\.get\(sessionKey\)/);
assert.match(guest,/initialRecoveryRestart&&\/reboot:/);
assert.match(guest,/examMode\?600000:undefined/,'La preparación completa de la segunda máquina puede superar cinco minutos');
assert.match(guest,/consolePreparationFailed\|\|!emulator/,'No reintentar silenciosamente una preparación fallida');
assert.match(guest,/catch\(error\)\{consolePreparationFailed=true/);
assert.match(readFileSync(new URL('../laboratorios/linux-real/v86-exam.mjs',import.meta.url),'utf8'),/no pudo prepararse[\s\S]*?900000/,'La página debe esperar la preparación y el reinicio inicial');
assert.match(guest,/queueMicrotask\(\(\)=>restartMachine\(emulator,\[disk,practice\]\)/,'Drenar los discos tras el apagado limpio de la preparación');
console.log('✓ Examen Linux: dos nodos, 22 tareas, 300 puntos, parcial, observaciones reales y límites explícitos.');
