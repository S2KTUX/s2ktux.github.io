import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {EJERCICIOS_ADMINISTRACION} from '../laboratorios/kubernetes-real/debian/ejercicios-administracion.mjs';
import {claseDisponible,nivelDisponible} from '../laboratorios/kubernetes-real/debian/disponibilidad-curso.mjs';
const fixture=readFileSync(new URL('../fixtures/kubernetes-static-nativo.sh',import.meta.url),'utf8').replaceAll('\r\n','\n');
assert.deepEqual(EJERCICIOS_ADMINISTRACION.map(t=>t.id),['c24-a','c24-b']);
assert.equal(claseDisponible(24),true);
assert.equal(nivelDisponible('avanzado'),true,'Entrega avanzada con aceptación nativa');
const q=s=>"'"+s.replaceAll("'","'\\''")+"'";
for(const task of EJERCICIOS_ADMINISTRACION){
 assert.equal(task.classNumber,24);assert.match(task.check,/test -f \/etc\/kubernetes\/manifests\/curso-static-/);
 assert.match(task.check,/kubernetes.io\/config.mirror/);assert.match(task.check,/argjson definition/);
 assert.match(task.check,/spec.nodeName=="cka-cp1"/);assert.match(task.check,/\.status.phase=="Running"/);
 assert.ok(fixture.includes(task.check));assert.ok(fixture.includes(task.solution));
 assert.doesNotMatch(task.solutionDisplay,/printf|runuser|kubectl apply/);
 assert.doesNotMatch(task.cleanup,/kube-apiserver|etcd.yaml|kube-scheduler|kube-controller-manager/);
 const wrapped="/bin/sh -c "+q('printf "\\n__KUBE_CHECK_000000000000000000000000_0_START\\n"; if /bin/sh -c '+q('set -eu; '+task.check)+'; then rc=0; else rc=$?; fi; printf "\\n__KUBE_CHECK_000000000000000000000000_0=%s\\n" "$rc"');
 assert.ok(wrapped.length<3000,task.id+' excede la consola');
}
const bash=process.platform==='win32'?'C:/Program Files/Git/bin/bash.exe':'bash';
const variant=EJERCICIOS_ADMINISTRACION[0].equivalent;
assert.match(variant,/--for=jsonpath='\{\.metadata\.labels\.practica\}'=estatica/);
assert.ok(variant.indexOf("--for=jsonpath='{.metadata.labels.practica}'=estatica")<variant.lastIndexOf('--for=condition=Ready'),'Esperar el mirror nuevo antes de aceptar su Ready');
const variantSyntax=spawnSync(bash,['--noprofile','--norc','-n'],{input:variant,encoding:'utf8'});assert.equal(variantSyntax.status,0,variantSyntax.stderr);
const syntax=spawnSync(bash,['--noprofile','--norc','-n'],{input:fixture,encoding:'utf8'});
assert.equal(syntax.status,0,syntax.stderr);
// Ejecuta la misma espera que se copia del panel. Solo se sustituyen el reloj y kubectl.
const repair=EJERCICIOS_ADMINISTRACION[1];
assert.ok(repair.check.includes('.spec.containers[0].command!=["sh","-c","exit 1"]'));
assert.ok(repair.check.includes('.metadata.deletionTimestamp==null'));
assert.ok(!repair.check.includes('"sleep"'),'Aceptar cualquier reparación válida');
const block=repair.solutionDisplay.slice(repair.solutionDisplay.indexOf("timeout -k 3s 180s sh <<'MIRROR'"));
assert.ok(repair.solution.endsWith(block));
assert.match(block,/^timeout -k 3s 180s sh <<'MIRROR'/);
assert.match(repair.check,/--slurpfile before/);
assert.match(repair.check,/\.metadata\.uid!=\$now\.metadata\.uid/);
assert.ok(repair.check.includes('.metadata.annotations["kubernetes.io/config.mirror"]==$now.metadata.annotations["kubernetes.io/config.mirror"]'));
assert.match(block,/get pod "\$pod" -o json > \/root\/p24b-antes\.json[\s\S]+delete pod/);
assert.match(fixture,/ERROR_ACEPTO_MISMO_UID/);
const body=block.split('\n').slice(1,-1).join('\n').replaceAll('/root/p24b-antes.json','/dev/null');
for(const [name,first,states,rc] of [
 ['sin reparar','a||False',[],124],
 ['averiado con Ready','a||True|sh',[],124],
 ['cambio durante espera','a||True|sh',['b||True'],0],
 ['ausente','',[],124],
 ['sigue el anterior','a||True',['a||True'],124],
 ['sin reposición','a||True',['a|borrando|True',''],124],
 ['nuevo sin Ready','a||True',['b||False'],124],
 ['nuevo en retirada','a||True',['b|borrando|True'],124],
 ['recreado','a||True',['a||True','a|borrando|True','','b||False','b||True'],0]
]){
 const mock=`step=-1
pre=0
jq(){ return 0; }
kubectl(){
 case "$3" in
  get) case "$step" in
   -1) if test "$pre" = 1; then echo 'c||True|sleep'; else echo ${q(first.includes('|sh')?first:first+'|sleep')}; fi ;;
   ${states.map((value,i)=>i+') echo '+q(value+'|sleep')+' ;;').join('\n   ')}
   *) exit 99 ;;
  esac ;;
  delete) test "$step" = -1 && test "$5" = curso-static-b-cka-cp1 || exit 98
   echo DELETE
   step=0 ;;
  *) exit 97 ;;
 esac
}
sleep(){ if test "$step" = -1; then test ${q(name)} = 'cambio durante espera' && test "$pre" = 0 || exit 124; pre=1; return 0; fi; step=$((step+1)); test "$step" -lt ${states.length} || exit 124; }
`;
 const r=spawnSync(bash,['--noprofile','--norc','-s'],{input:mock+body+'\n',encoding:'utf8',timeout:5000});
 assert.equal(r.status,rc,name+' '+r.stderr);
 assert.equal(r.stdout.includes('DELETE'),states.length>0,name);
 assert.equal(r.stdout.includes('Nuevo mirror Pod listo: b'),rc===0,name);
}
console.log('Static Pods: sintaxis y nueve secuencias de recreación con respuestas controladas.');
