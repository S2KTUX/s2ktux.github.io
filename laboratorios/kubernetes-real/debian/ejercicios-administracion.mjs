import {IMAGEN,yaml,obtener,listo,API} from './herramientas-practicas.mjs';
import {exigirJSON} from './comprobaciones-json.mjs';
// Candidatos de la clase 24. No abren el nivel avanzado: HA requiere su
// escenario independiente, y nunca se convierten los workers del alumno.
const directory='/etc/kubernetes/manifests';
const manifest=(letter,command=['sleep','3600'])=>({apiVersion:'v1',kind:'Pod',metadata:{name:'curso-static-'+letter,namespace:'p24'+letter},spec:{terminationGracePeriodSeconds:1,containers:[{name:'app',image:IMAGEN,imagePullPolicy:'Never',command}]}});
const path=letter=>directory+'/curso-static-'+letter+'.yaml';
const write=(letter,object)=>"cat > "+path(letter)+" <<'EOF'\n"+yaml(object)+'\nEOF';
const display=(letter,object)=>'vi '+path(letter)+'\n\n# Contenido del archivo:\n'+yaml(object);
const mirror=letter=>'curso-static-'+letter+'-cka-cp1';
const wait=letter=>`kubectl -n p24${letter} wait --for=create pod/${mirror(letter)} --timeout=120s\nkubectl -n p24${letter} wait --for=condition=Ready pod/${mirror(letter)} --timeout=180s`;
// El contenedor puede anunciar Ready durante un reinicio aunque la orden
// de la avería siga intacta. No exigir una orden de reparación concreta.
const failingCommand=['sh','-c','exit 1'];
const repaired=letter=>letter==='b'?' and .spec.containers[0].command!='+JSON.stringify(failingCommand):'';
const definition=letter=>`test -f ${path(letter)} && definition=$(kubectl create --dry-run=client -f ${path(letter)} -o json) && test -n "$definition" && printf '%s\\n' "$definition" | jq -e '.apiVersion=="v1" and .kind=="Pod" and .metadata.name=="curso-static-${letter}" and .metadata.namespace=="p24${letter}" and (.spec.containers|length)==1 and .spec.containers[0].image=="${IMAGEN}"${repaired(letter)}'`;
const projection='map({name,image,command:(.command//[]),args:(.args//[])})';
// La reparación ya cambia el UID del Pod averiado. Comparar dos mirrors
// sanos de la MISMA revisión, a ambos lados del borrado solicitado.
const record='/root/p24b-antes.json';
const healthyMirror=`.metadata.deletionTimestamp==null and .status.phase=="Running" and ${listo}`;
const previous=`($before|length)==1 and
 (. as $now | $before[0] |
  .kind=="Pod" and .metadata.namespace=="p24b" and .metadata.name=="${mirror('b')}" and
  .spec.nodeName=="cka-cp1" and .metadata.annotations["kubernetes.io/config.source"]=="file" and
  .metadata.annotations["kubernetes.io/config.mirror"]==$now.metadata.annotations["kubernetes.io/config.mirror"] and
  (.metadata.uid|type=="string" and length>0) and .metadata.uid!=$now.metadata.uid and
  .metadata.creationTimestamp<=$now.metadata.creationTimestamp and ${healthyMirror} and
  (.spec.containers|${projection})==($now.spec.containers|${projection}))`.replace(/\s+/g,' ');
const check=(letter,proof=letter==='b')=>{
 const current='.metadata.annotations["kubernetes.io/config.source"]=="file" and (.metadata.annotations["kubernetes.io/config.mirror"]|type=="string" and length>0) and .spec.nodeName=="cka-cp1" and '+(letter==='b'?healthyMirror:'.status.phase=="Running" and '+listo)+' and (.spec.containers|'+projection+')==($definition.spec.containers|'+projection+')';
 const options='jq --argjson definition "$definition" '+(proof?'--slurpfile before '+record+' ':'')+'-e ';
 const read=obtener('p24'+letter,'pod',mirror(letter),current+(proof?' and (.metadata.uid|type=="string" and length>0) and '+previous:''));
 return exigirJSON(definition(letter)+' && '+(proof?'test -s '+record+' && ':'')+read.replace('jq -e ',options));
};
const create=(letter,extra={})=>Object.freeze({
 id:'c24-'+letter,classNumber:24,preflight:API,validation:'external-report',...extra,
 prepare:Object.freeze([API,`grep -Eq '^staticPodPath: *${directory} *$' /var/lib/kubelet/config.yaml`,`test ! -e ${path(letter)} && test -z "$(kubectl get namespace p24${letter} --ignore-not-found -o name)"`,`kubectl create namespace p24${letter}`,...extra.prepare||[]]),
 check:check(letter),negative:'rm '+path(letter),
 cleanup:`rm -f ${path(letter)}\nkubectl -n p24${letter} wait --for=delete pod/${mirror(letter)} --timeout=120s\nkubectl delete namespace p24${letter} --wait=true --timeout=120s`,
 diagnostics:[{check:definition(letter),message:letter==='b'?'Revisa el nombre, namespace e imagen del manifiesto y corrige la orden que detiene el contenedor.':'Falta el manifiesto del Static Pod en el nodo o no tiene el nombre, namespace o imagen pedidos.'},{check:check(letter,false),message:'El mirror Pod todavía no está listo en cka-cp1 o no coincide con el manifiesto del nodo.'},...(letter==='b'?[{message:'Guarda el JSON del mirror ya reparado en /root/p24b-antes.json y borra solo ese Pod. Espera al nuevo UID con Ready en la misma revisión.'}]:[])]
});
const a=manifest('a'),b=manifest('b');
// Un nombre reutilizado no basta. Leer UID, borrado y Ready en la misma respuesta.
const recreateMirror=`# Espera hasta 180 s a que kubelet cree otro mirror Pod y esté listo.
timeout -k 3s 180s sh <<'MIRROR'
set -eu
pod=${mirror('b')}
read_mirror() {
  state=$(kubectl -n p24b get pod "$pod" --ignore-not-found -o jsonpath='{.metadata.uid}|{.metadata.deletionTimestamp}|{.status.conditions[?(@.type=="Ready")].status}|{.spec.containers[0].command[0]}')
  IFS='|' read -r uid deleting ready command <<ROW
$state
ROW
}
# El mirror anterior aún puede anunciar Ready mientras kubelet lee el cambio.
while :; do
  read_mirror
  if test -n "$uid" && test -z "$deleting" && test "$ready" = True && test "$command" = sleep; then break; fi
  sleep 2
done
old=$uid
kubectl -n p24b get pod "$pod" -o json > ${record}
jq -e --arg old "$old" '.metadata.uid==$old and .spec.containers[0].command[0]=="sleep" and ${healthyMirror}' ${record} >/dev/null
kubectl -n p24b delete pod "$pod" --wait=false
while :; do
  read_mirror
  if test -n "$uid" && test "$uid" != "$old" && test -z "$deleting" && test "$ready" = True && test "$command" = sleep; then
    echo "Nuevo mirror Pod listo: $uid"
    break
  fi
  sleep 2
done
MIRROR`;
export const EJERCICIOS_ADMINISTRACION=Object.freeze([
 create('a',{
  title:'Crear un Static Pod · I',
  prompt:`En cka-cp1 crea ${path('a')} para ejecutar el Static Pod curso-static-a, en p24a, con ${IMAGEN}. Debe permanecer en ejecución. Comprueba su mirror Pod y el contenedor con crictl. No modifiques los componentes del control plane.`,
  solution:write('a',a)+'\n'+wait('a')+'\nkubectl -n p24a get pods -o wide\ncrictl ps',
  solutionDisplay:display('a',a)+'\n\n'+wait('a')+'\nkubectl -n p24a get pods -o wide\ncrictl ps',
  // Ready puede pertenecer todavía al mirror anterior. Esperar primero a
  // que kubelet publique el manifiesto nuevo; no aceptar un estado viejo.
  equivalent:write('a',{...a,metadata:{...a.metadata,labels:{practica:'estatica'}},spec:{...a.spec,containers:[{...a.spec.containers[0],command:['sh','-c','exec sleep 3600']}]}})+`\nkubectl -n p24a wait --for=jsonpath='{.metadata.labels.practica}'=estatica pod/${mirror('a')} --timeout=180s`+'\n'+wait('a')
 }),
 create('b',{
  title:'Reparar un Static Pod · II',
  prompt:`El Static Pod curso-static-b de p24b falla al iniciar. Revisa su manifiesto ${path('b')}, los logs y el estado del kubelet. Corrige el problema para que el contenedor de ${IMAGEN} permanezca en ejecución. Cuando esté Ready, guarda el JSON de su mirror Pod en ${record}. Borra solo ese mirror Pod sin volver a editar el manifiesto y comprueba que vuelve a aparecer con otro UID y Ready. No reinicies el nodo ni cambies otros manifiestos.`,
  prepare:[write('b',manifest('b',failingCommand)),`kubectl -n p24b wait --for=create pod/${mirror('b')} --timeout=120s`,`kubectl -n p24b wait --for=jsonpath='{.status.containerStatuses[0].lastState.terminated.exitCode}'=1 pod/${mirror('b')} --timeout=180s`],
  solution:`kubectl -n p24b logs ${mirror('b')} --previous\njournalctl -u kubelet -n 20 --no-pager\n`+write('b',b)+'\n'+recreateMirror,
  solutionDisplay:`kubectl -n p24b logs ${mirror('b')} --previous\njournalctl -u kubelet -n 20 --no-pager\n`+display('b',b)+'\n\n'+recreateMirror
 })
]);
