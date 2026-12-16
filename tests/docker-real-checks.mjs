import assert from 'node:assert/strict';
import {createDockerChecks} from '../laboratorios/docker-real/docker-checks.mjs';

for(const code of [0,1,125]){
 let command,finished=0;
 const checker=createDockerChecks(text=>command=text,()=>true,()=>finished++);
 const promise=checker.run({checks:[['Resultado','true']]});
 const prefix=command.match(/__DOCKER_CHECK_[a-f0-9]{24}_/)[0];
 // La consola serie envuelve el comando escrito: no es el resultado real.
 checker.receive(`${prefix}0=%s\\n' \"$rc\"\r\n[root@docker-lab ~]# `);
 assert.equal(finished,0,'El eco de una línea larga no debe resolver la consulta');
 checker.receive(`\r\n${prefix}0=`);
 assert.equal(finished,0);
 checker.receive(`${code}\r\n[root@docker-lab ~]# `);
 const result=await promise;
 assert.equal(finished,1);assert.equal(result.ok,code===0);
 assert.deepEqual(result.results,[{label:'Resultado',ok:code===0,found:true}]);
 assert.equal(checker.receive('Salida normal'),false);
}

let sent=0;
const notReady=createDockerChecks(()=>sent++,()=>false,()=>{});
await assert.rejects(notReady.run({checks:[['Resultado','true']]}),/prompt vacío/);
const noChecks=createDockerChecks(()=>sent++,()=>true,()=>{});
await assert.rejects(noChecks.run({checks:[]}),/directamente en la terminal/);
assert.equal(sent,0);
const attempts=[];
let progressCommand;
const progressChecker=createDockerChecks(text=>progressCommand=text,()=>true,()=>{});
const marker='__S2KTUX_DOCKER_START_a_';
const progress=progressChecker.run({checks:[['El daemon responde','true']]},{progress:{prefix:marker,onAttempt:n=>attempts.push(n)}});
progressChecker.receive(`echo ${marker}1\r\n`);
progressChecker.receive(`\r\n${marker}10\r\n`);
const endPrefix=progressCommand.match(/__DOCKER_CHECK_[a-f0-9]{24}_/)[0];
progressChecker.receive(`\r\n${endPrefix}0=0\r\n[root@docker-lab ~]# `);
assert.equal((await progress).ok,true);
assert.deepEqual(attempts,[10],'Solo mostrar una comprobación emitida por el invitado');
console.log('✓ Comprobador Docker: ignora el eco envuelto, espera un código real y conserva los fallos.');
