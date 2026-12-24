import {apartarManifiestosHA,restaurarManifiestosHA,arrancarAPIsHAEnOrden} from './arranque-ha-discos.mjs?v=409ac9a11399d82f';
import {SesionesDiscosHA} from './sesiones-ha-discos.mjs?v=47182e9f6caade91';
import {BasesLimpiasExamen,REVISION_EXAMEN,PREPARACIONES_EXAMEN_COMPATIBLES} from './examen-cache.mjs?v=e1566e96d8e588b7';
import {BASE_EXAMEN_PUBLICADA,cargarBaseExamen} from './examen-base-publicada.mjs?v=8fbe0a26ce7da1a4';
import {cargarBaseAvanzada} from './base-avanzada-publicada.mjs?v=005460297f77c7e3';
import {ordenRetirarWorkerExamen} from './examen-runtime.mjs?v=bf0f315f540fa13e';
import {SesionesCheckpointV15,BasesLimpiasCheckpointV15} from './sesiones-checkpoint.mjs?v=b978ec0f4145b839';
import {SesionesExamen} from './sesiones-examen.mjs?v=0fb81b015ee71b34';
import {createLocalSwitch} from '../red-local.mjs';
import {comandosArchivoSerie} from '../archivos-serie.mjs';
import {perfilWorker} from './preparar-worker.mjs';
import {SesionesClusterDebian} from './sesiones-cluster.mjs?v=11a5d7a0fcdfee23';
import {ordenarNodosDebian,comandoNatDebian} from './red-cluster.mjs';
import {prepararRedPoliticasDebian,instalarPoliticasDebian} from './politicas-cluster.mjs';
import {persistirNatDebian,persistirRutaDebian,persistirNamespacesDebian} from './red-persistente.mjs';
import {modoCurso,siguienteWorker,textoWorker,permitirAplicacionesIniciales,separarControlPlane} from './progresion-curso.mjs';
import {NIVELES,nivelDesdeURL} from './niveles.mjs';
import {montarInterfazNiveles} from './interfaz-niveles.mjs?v=9ae8340e6ad30cdf';
import {ordenSaludAPIHA,esperarAPIsHARecuperadas} from './salud-ha.mjs?v=4319be87a1d35356';
import {ordenSaludInicial} from './salud-inicial.mjs?v=dfa4b984a511ccef';
import {ordenEsperarFirmaJWS} from './esperar-firma-jws.mjs';
import {claseDisponible,nivelDisponible,limiteNodos} from './disponibilidad-curso.mjs?v=88821d6eaeb21bd5';
import {BasesLimpias,capturarCluster} from './bases-limpias.mjs?v=0b809b3940f9dc11';
import {basesPublicadas,revisionesCompatibles} from './bases-publicadas.mjs?v=0906ebae2268074f';
import {cargarBasePublicada} from './fabrica-cluster.mjs?v=c320e045489d6b44';
import {escenarioCurso} from './escenarios-curso.mjs?v=4fe1a4528b2e23b6';
import {prepararMontajeManual} from './montaje-manual-curso.mjs?v=9d4672bb487ea6e8';
import {prepararClusterHA,clienteHAQuery} from './ha-curso.mjs?v=f57c1fa861fe1343';
import {SesionesHA,BasesLimpiasHA} from './sesiones-ha.mjs?v=da53704e47cf028e';
import {perfilNodoHA,miembrosHA} from './perfil-ha.mjs?v=60a21559ace773d9';
import {BASE_HA_PUBLICADA} from './base-ha-publicada.mjs?v=d782d43e65988cee';
import {cargarBaseHA} from './fabrica-ha.mjs?v=91edc5bbcfa6fbbb';
// Inicio transporte HA
import {abrirBaseCompacta} from './fabrica-ha-compacta.mjs?v=7528cebaa2fe7746';
// Fin transporte HA
const cleanRevision='6e40f88996c112003099ff05cb101d72a940cc1bc8252fda830331082ecf315b';
const examRuntime=document.documentElement.dataset.ckaExam==='true';
const releaseAvailable=()=>{if(examRuntime)return scenario?.exam===true&&factoryVersion==='v15'&&level==='avanzado';const requestedClass=new URLSearchParams(location.search).get('clase');return globalThis.kubeDebianLearningMode==='practice'&&progressive&&nivelDisponible(level)&&(requestedClass===null||claseDisponible(Number(requestedClass)));};
const progressive=modoCurso(new URLSearchParams(location.search));
if(!progressive)document.querySelector('#lab-workspace').hidden=false;
const level=progressive?nivelDesdeURL(new URLSearchParams(location.search)):'inicial';
const experimentalFast=new URLSearchParams(location.search).get('fast')==='1';
const integratedPolicies=new URLSearchParams(location.search).get('policies')==='1';
if(progressive&&level==='inicial'&&integratedPolicies)throw Error('Las políticas se preparan en el modo intermedio, con workers.');
const persistentNetwork=new URLSearchParams(location.search).get('persistent-network')==='1';
const factoryVersion=new URLSearchParams(location.search).get('factory')||(progressive?'v6':'v1');
if(!['v1','v3','v4','v5','v6','v8','v13','v14','v15'].includes(factoryVersion))throw Error('Fábrica multinodo no admitida');
const schedulingAPI=new URLSearchParams(location.search).get('use-scheduling-api')==='1';
if(['v8','v13','v14','v15'].includes(factoryVersion)&&(!schedulingAPI||integratedPolicies||(progressive&&level!=='avanzado')))throw Error('Administración requiere Scheduler API, sin políticas integradas y nivel avanzado');
const scenario=escenarioCurso(new URLSearchParams(location.search).get('escenario'),{factoryVersion,level});
const classicalTls=new URLSearchParams(location.search).get('tls')==='classical'||factoryVersion!=='v1';
const nodeUIRevision='97b645a991d6eddd';
const workerComponents=['v8','v13','v14','v15'].includes(factoryVersion)?'v7':new URLSearchParams(location.search).get('netpol')==='metrics386'||(progressive&&level!=='inicial')?'v8':'v7';
// Recuperación desde discos HA: candidato solo local hasta validarlo.
const persistentHA=scenario?.ha&&['127.0.0.1','localhost','[::1]'].includes(location.hostname)&&new URLSearchParams(location.search).get('ha-disks')==='1';
const nodes=new Map(),networks=new Map(),status=document.querySelector('#cluster-status'),start=document.querySelector('#start-cluster'),add=document.querySelector('#add-worker');
const network=createLocalSwitch({onError:error=>fail(error)}),sessions=examRuntime?new SesionesExamen():scenario?.ha?(persistentHA?new SesionesDiscosHA():new SesionesHA()):new (factoryVersion==='v15'?SesionesCheckpointV15:SesionesClusterDebian)({workerComponents,factoryVersion,progressive,level,scenarioId:scenario?.id||'study'}),save=document.querySelector('#save-cluster'),reset=document.querySelector('#reset-cluster');let busy=false,saved,readSaved=false,initialized=false,levelUI,examPriorSha=null;
// Reanudar requiere elegirlo expresamente. Un examen nuevo nunca recupera
// respuestas anteriores y ninguno escribe en los guardados del curso.
const persistSession=true;
const haBootToken=crypto.randomUUID().replaceAll('-',''),stagedHANodes=new Set();
const nodeName=id=>scenario?.ha?perfilNodoHA(id).name:id==='controlplane'?'cka-cp1':perfilWorker(id.slice(-1)).name;
if(scenario?.ha)for(const button of document.querySelectorAll('button[data-node]'))button.textContent=nodeName(button.dataset.node);
const publishedHA=scenario?.ha&&!persistentHA?BASE_HA_PUBLICADA:null;
const cleanBases=scenario?.ha?new BasesLimpiasHA(publishedHA?.sha256||cleanRevision):new (factoryVersion==='v15'?BasesLimpiasCheckpointV15:BasesLimpias)(cleanRevision,{workerComponents,factoryVersion,progressive,level,compatibleRevisions:revisionesCompatibles[cleanRevision]||[]});
const examCleanBases=examRuntime?new BasesLimpiasExamen():null;
const failedPublishedKey='s2ktux-kubernetes-base-failed:'+level+':'+cleanRevision;
const failedExamKey='s2ktux-kubernetes-exam-base-failed:'+REVISION_EXAMEN;
function basePublicadaBloqueada(){try{return sessionStorage.getItem(failedPublishedKey)==='1';}catch{return false;}}
function updateControls(){save.hidden=!persistSession;save.disabled=!persistSession||busy||!initialized;reset.disabled=busy||!readSaved;add.disabled=true;add.hidden=true;start.disabled=busy||nodes.size>0||!releaseAvailable();levelUI?.update();}
if(progressive){document.querySelector('h1').textContent='Laboratorio Kubernetes';start.textContent='Iniciar laboratorio';add.textContent='Añadir primer worker';}
globalThis.kubeDebianClusterNodes=nodes;globalThis.kubeDebianClusterErrors=[];globalThis.kubeDebianClusterReady=false;globalThis.kubeDebianClusterStages=[];
globalThis.kubeDebianClusterProfile={level,factoryVersion,workerComponents,progressive,...(scenario?{scenarioId:scenario.id}:{})};
function fail(error){kubeDebianClusterReady=false;kubeDebianClusterErrors.push(String(error.message||error));status.textContent='No se pudo completar la operación: '+(error.message||error)+'. Puedes usar Reset o cambiar de modo; tus guardados no se borran automáticamente.';}
async function phase(id,label,command,timeout=180000){
 status.textContent=label+'…';if(!initialized)nodes.get(id).window.kubeDebianBootNotice?.(label+'…');const began=performance.now(),result=await nodes.get(id).window.kubeDebianRun(label,command,timeout);
 kubeDebianClusterStages.push({node:id,label,seconds:(performance.now()-began)/1000,ok:result.ok});
 if(!result.ok)throw Error(label+' no ha pasado');return result;
}
async function upload(id,path,text){for(const command of comandosArchivoSerie(path,text))await phase(id,'Preparar configuración de red',command);}
async function value(id,command){
 const key='__DEBIAN_CLUSTER_'+Array.from(crypto.getRandomValues(new Uint8Array(8)),n=>n.toString(16).padStart(2,'0')).join('')+'__';
 await phase(id,'Leer configuración nativa',`value=$(${command}) && printf '${key}%s\\n' "$value"`);
 const line=nodes.get(id).window.kubeDebianTranscript.replace(/\r/g,'').replace(/\x1b\[[0-?]*[ -/]*[@-~]/g,'').split('\n').findLast(line=>line.startsWith(key));
 if(!line)throw Error('No se recibió el valor nativo');return line.slice(key.length);
}
async function createNode(id,query,restore){
 const frame=document.createElement('iframe');frame.className='node-frame';frame.title='Terminal '+id;frame.hidden=id!=='controlplane';frame.src='index.html?base='+(['v13','v14','v15'].includes(factoryVersion)?'admin-v3':factoryVersion==='v8'?'admin-v2':['v5','v6'].includes(factoryVersion)?'v6':factoryVersion==='v4'?'v5':'v4')+'&ui='+nodeUIRevision+'&kube=1&components='+(id==='controlplane'?'v7':workerComponents)+'&cluster=1&factory='+factoryVersion+'&'+query+(classicalTls?'&tls=classical':'')+(schedulingAPI?'&use-scheduling-api=1':'')+(['v13','v14','v15'].includes(factoryVersion)?'&engine='+(factoryVersion==='v15'?'jit8192-pic-v1':'jit8192-pic-only-v1')+'&kernel='+(id==='controlplane'?'highmem-v1':'v1'):'');
 if(scenario?.ha){frame.src='index.html?'+clienteHAQuery(miembrosHA.indexOf(id)+1)+'&ui='+nodeUIRevision;frame.title='Terminal '+nodeName(id);}
 const loaded=new Promise((resolve,reject)=>{frame.onload=resolve;frame.onerror=()=>reject(Error('No se cargó '+id));});document.querySelector('#nodes').append(frame);levelUI?.update();await loaded;
 const child=frame.contentWindow;nodes.set(id,{id,frame,window:child});document.querySelector(`button[data-node="${id}"]`).hidden=false;levelUI?.update();
 const childStatus=child.document.querySelector('#status');
 const mirrorStatus=()=>{if(busy&&!initialized&&childStatus?.textContent.trim())status.textContent=nodeName(id)+' · '+childStatus.textContent.trim();};
 const statusObserver=new child.MutationObserver(mirrorStatus);if(childStatus)statusObserver.observe(childStatus,{childList:true,subtree:true,characterData:true});
 let began;
 try{
 const moduleDeadline=Date.now()+30000;while(!child.kubeDebianProfile){if(Date.now()>moduleDeadline)throw Error('No se inicializó '+id);await new Promise(r=>setTimeout(r,100));}
 const css=child.document.createElement('style');css.textContent='.site-header,.site-footer,main>h1,main>p,main>.controls{display:none}html,body,.site-app-shell{min-height:0;height:auto}.docker-page{margin:0;padding:0;flex:none}.console{margin:0}';child.document.head.append(css);
 const resize=()=>{const console=child.document.querySelector('.console');if(console)frame.style.height=Math.ceil(console.getBoundingClientRect().height+4)+'px';};
 frame.setAttribute('scrolling','no');new child.ResizeObserver(resize).observe(child.document.querySelector('.console'));resize();
 if(restore)child.kubeDebianRestoreNode={...restore,...(restore.packed?{packed:new child.Blob([restore.packed])}:{}),...(restore.externalDisks?{externalDisks:restore.externalDisks.map(d=>({...d,parts:d.parts.map(p=>({...p,packed:new child.Blob([p.packed])}))}))}:{})};
 if(persistentHA&&restore)child.kubeDebianBeforeRun=()=>{network.add(id,child.kubeDebianVM.bus,{copyFrame:bytes=>new child.Uint8Array(bytes)});child.kubeDebianLANAttached=true;};
 child.document.querySelector('#start').click();began=performance.now();
 while(!child.kubeDebianReady){if(child.kubeDebianErrors.length)throw Error(id+': '+child.kubeDebianErrors.join('; '));if(performance.now()-began>600000)throw Error('No arrancó '+id+' a tiempo');await new Promise(r=>setTimeout(r,500));}
 if(persistentHA&&restore){stagedHANodes.add(id);await apartarManifiestosHA(id,haBootToken,runForPractice);}
 }
 finally{statusObserver.disconnect();}
 kubeDebianClusterStages.push({node:id,label:'Arranque',seconds:(performance.now()-began)/1000,ok:true});
 if(!child.kubeDebianLANAttached&&(!scenario?.ha||restore))network.add(id,child.kubeDebianVM.bus,{copyFrame:bytes=>new child.Uint8Array(bytes)});document.querySelector(`button[data-node="${id}"]`).hidden=false;
}
async function remember(id,name,ip){
 await phase('controlplane','Esperar Node y CIDR de '+name,`deadline=$(($(date +%s)+180)); while test "$(date +%s)" -lt "$deadline"; do if kubectl get node ${name} --request-timeout=5s >/dev/null 2>&1; then kubectl wait --for=jsonpath='{.spec.podCIDR}' node/${name} --timeout=120s && exit 0; fi; sleep 2; done; exit 1`,240000);
 const cidr=await value('controlplane',`kubectl get node ${name} -o jsonpath='{.spec.podCIDR}'`);
 if(!/^10\.244\.\d{1,3}\.0\/24$/.test(cidr)||[...networks.values()].some(node=>node.cidr===cidr))throw Error('CIDR repetido o fuera del curso');
 networks.set(id,{cidr,ip});
 const response=await fetch('../componentes/root/10-kubernetes.conflist');if(!response.ok)throw Error('CNI no disponible');
 const cni=await response.json();cni.plugins[0].ipMasq=false;cni.plugins[0].hairpinMode=true;cni.plugins[0].ipam.ranges[0][0].subnet=cidr;
 await upload(id,'/tmp/cni-multinodo.json',JSON.stringify(cni));
 await phase(id,'Configurar CNI y NAT externo del nodo','cp /tmp/cni-multinodo.json /etc/cni/net.d/10-kubernetes.conflist && '+comandoNatDebian({preserveExisting:experimentalFast||progressive}));
 if(persistentNetwork)await persistirNatDebian(id,phase,{preserveExisting:experimentalFast||progressive});
 for(const [peer,record] of networks)for(const node of nodes.keys())if(node!==peer){await phase(node,'Encaminar Pods hacia '+peer,`ip route replace ${record.cidr} via ${record.ip}`);if(persistentNetwork)await persistirRutaDebian(node,peer,record,phase);}
}
async function addWorker(index){
 if(factoryVersion==='v15'&&index==='1')await phase('controlplane','Preparar OpenAPI real antes de incorporar workers',"set -eu; curl --fail --show-error --silent --compressed --retry 2 --retry-all-errors --retry-delay 3 --retry-max-time 180 --max-time 55 --cacert /etc/kubernetes/pki/ca.crt --cert /etc/kubernetes/pki/apiserver-kubelet-client.crt --key /etc/kubernetes/pki/apiserver-kubelet-client.key -H \"Accept: application/json\" https://127.0.0.1:6443/openapi/v2 -o /tmp/s2ktux-schema-inicio.json; jq -e ' .swagger==\"2.0\" and (.definitions[\"io.k8s.api.apps.v1.Deployment\"]!=null)' /tmp/s2ktux-schema-inicio.json; curl --fail --show-error --silent --compressed --retry 2 --retry-all-errors --retry-delay 3 --retry-max-time 180 --max-time 55 --cacert /etc/kubernetes/pki/ca.crt --cert /etc/kubernetes/pki/apiserver-kubelet-client.crt --key /etc/kubernetes/pki/apiserver-kubelet-client.key -H \"Accept: application/com.github.proto-openapi.spec.v2@v1.0+protobuf\" https://127.0.0.1:6443/openapi/v2 -o /tmp/s2ktux-schema-inicio.pb; test -s /tmp/s2ktux-schema-inicio.pb; rm /tmp/s2ktux-schema-inicio.json /tmp/s2ktux-schema-inicio.pb",300000);
 const id='worker'+index,{name,ip}=perfilWorker(index);
 if(index==='2')await phase('controlplane','Comprobar el primer worker antes de ampliar el clúster','kubectl wait --for=condition=Ready node/cka-w1 --timeout=120s',180000);
 if(nodes.has(id)){
  if(!experimentalFast||id!=='worker1'||networks.has(id))throw Error('Ese worker ya existe');
  await phase(id,'Comprobar worker preparado sin incorporar','test ! -e /etc/kubernetes/kubelet.conf && test ! -e /etc/kubernetes/admin.conf');
 }
 const join=await value('controlplane','kubeadm token create --ttl=2h --print-join-command');
 const match=/^kubeadm join 10\.77\.0\.10:6443 --token ([a-z0-9]{6}\.[a-z0-9]{16})\s+--discovery-token-ca-cert-hash sha256:([a-f0-9]{64})\s*$/.exec(join);if(!match)throw Error('Comando join fuera de este clúster');
 const [,token,hash]=match;
 await phase('controlplane','Esperar firma del token de descubrimiento',ordenEsperarFirmaJWS(token.split('.')[0],90),120000);
 if(!nodes.has(id)){status.textContent='Preparando '+name+'…';await createNode(id,'worker='+index+'&threaded=1');}
 if(integratedPolicies)await prepararRedPoliticasDebian(id,phase);
 if(persistentNetwork&&integratedPolicies)await persistirNamespacesDebian(id,phase);
 const epoch=await value('controlplane','date +%s');if(!/^[0-9]{10}$/.test(epoch))throw Error('Reloj del control plane inválido');
 await phase(id,'Sincronizar reloj y comprobar el control plane',`date -u -s @${epoch} >/dev/null && ping -c 1 -W 10 10.77.0.10`);
 await phase(id,'Incorporar '+name+' con kubeadm join',`kubeadm join 10.77.0.10:6443 --token ${token} --discovery-token-ca-cert-hash sha256:${hash} --node-name ${name} --cri-socket unix:///run/containerd/containerd.sock --ignore-preflight-errors=NumCPU,Mem --v=2`,300000);
 await remember(id,name,ip);
 await phase('controlplane','Comprobar '+name+' Ready',`kubectl wait --for=condition=Ready node/${name} --timeout=180s`,240000);
 await phase('controlplane','Comprobar proxy en todos los nodos','kubectl -n kube-system rollout status daemonset/kube-proxy --timeout=180s',240000);
}
globalThis.kubeDebianClusterRun=phase;
start.onclick=async()=>{
 if(busy||nodes.size||!releaseAvailable())return;busy=true;start.disabled=true;status.textContent='Recuperando cka-cp1…';updateControls();
 try{
  const previous=persistSession?await sessions.getRawCluster():null;
  examPriorSha=examRuntime?previous?.sha256||null:null;
  saved=examRuntime&&!globalThis.kubeDebianExamResumeRequested?null:previous;readSaved=true;
  if(examRuntime&&globalThis.kubeDebianExamResumeRequested&&!saved)throw Error('No se encuentra el intento guardado. No se ha iniciado otro examen.');
  // Un montaje manual no puede reutilizar la base de estudio ni capturarse
  // después del reset. Solo sus propios guardados, con clave independiente.
  let preparedExam=examCleanBases&&!saved?await examCleanBases.read():null;
  let examBlocked=false;try{examBlocked=sessionStorage.getItem(failedExamKey)==='1';}catch{}
  if(examRuntime&&!saved&&!preparedExam&&!examBlocked&&BASE_EXAMEN_PUBLICADA)try{
   preparedExam=await cargarBaseExamen(BASE_EXAMEN_PUBLICADA,{revision:REVISION_EXAMEN,compatibleRevisions:PREPARACIONES_EXAMEN_COMPATIBLES,sessions:examCleanBases,notify:text=>status.textContent=text});
   try{await examCleanBases.write(preparedExam.nodes);}catch(error){console.warn('No se ha guardado localmente la base del examen:',error.message);}
  }catch(error){console.warn('No se ha recuperado la base publicada del examen:',error.message);}
  globalThis.kubeDebianExamBaseUsed=!!preparedExam;
  let cleanBase=preparedExam||(scenario?.ha||(!persistSession&&!examRuntime)||saved||scenario?.manual?null:await cleanBases.read());
  if(publishedHA&&!saved){
   status.textContent='Buscando la base preparada de HA…';
   cleanBase=await cleanBases.read();
   // Inicio transporte HA
   if(!cleanBase&&publishedHA.compacta){
    try{
     const {descargarFragmentoBase}=await import('./fabrica-cluster.mjs?v=c320e045489d6b44');
     const compacta=await abrirBaseCompacta(publishedHA.compacta.url,{
      expectedHash:publishedHA.compacta.sha256,originalHash:publishedHA.sha256,download:descargarFragmentoBase,
      notify:(bytes,total)=>status.textContent='Descargando base HA preparada… '+Math.floor(bytes/total*100)+' %',
     });
     await compacta.prefetch();
     cleanBase={nodes:compacta.nodes.map(node=>({
      id:node.id,identity:node.identity,format:'qa-kubernetes-ha-compacta-v1',terminalText:'',
      load:async()=>{try{return await compacta.restore(node.id);}finally{if(node.id==='worker2')compacta.clear();}},
     }))};
    }catch(error){console.warn('No se pudo cargar la base compacta de HA:',error.message);}
   }
   // Fin transporte HA
   if(!cleanBase){
    try{cleanBase=await cargarBaseHA(publishedHA,{revision:publishedHA.revision,sessions:cleanBases,notify:text=>status.textContent=text});}
    catch(error){throw Error('No se ha podido cargar la base de HA. Puedes volver a pulsar Iniciar laboratorio',{cause:error});}
    try{await cleanBases.write(cleanBase.nodes);}
    catch(error){console.warn('La base HA no se almacenó en este navegador:',error.message);}
   }
  }
  if(!saved&&!cleanBase&&!scenario?.manual&&!scenario?.ha){
   const published=basePublicadaBloqueada()?null:basesPublicadas.find(base=>base.level===level&&base.revision===cleanRevision);
   if(published)try{
    cleanBase=await (level==='avanzado'?cargarBaseAvanzada:cargarBasePublicada)(published,{revision:cleanRevision,sessions:cleanBases,notify:text=>status.textContent=text});
    try{await cleanBases.write(cleanBase.nodes);}catch(error){console.warn('La base preparada no se ha almacenado localmente:',error.message);}
   }catch(error){console.warn('No se reutiliza la base publicada; se prepara el clúster normalmente:',error.message);cleanBase=null;}
  }
  if(saved||cleanBase){
   if(saved)saved=await sessions.validateCluster(saved);
   if(examRuntime&&saved){globalThis.kubeDebianExamSavedMetadata=structuredClone(saved.metadata);globalThis.kubeDebianExamLastSaved=saved.savedAt;}
   const restore=saved||cleanBase;
   if(restore.nodes.length>limiteNodos(level))throw Error('Este guardado corresponde a una configuración todavía no publicada. Se conserva sin modificarlo.');
   if(persistentHA){const results=await Promise.allSettled(restore.nodes.map(record=>createNode(record.id,'',record)));const failed=results.find(r=>r.status==='rejected');if(failed)throw failed.reason;await arrancarAPIsHAEnOrden(haBootToken,runForPractice);}
   else for(const record of restore.nodes.filter(record=>!examRuntime||record.id!=='worker2'))await createNode(record.id,record.id==='controlplane'?'warm=1':'worker='+record.id.slice(-1)+'&threaded=1',record);
   // Recuperar los datos y averías, sin reescribir CNI, rutas ni unidades.
   initialized=true;globalThis.kubeDebianClusterRecovered=!!saved;globalThis.kubeDebianCleanBaseUsed=!!cleanBase;status.textContent=saved?'Clúster guardado recuperado. Tus cambios se conservan.':'Base limpia recuperada. Comprobando sus nodos…';
   try{
    // Solo en la copia nueva del examen: suprimir el Node del worker que
    // no se ha arrancado. La base validada y el curso conservan los tres.
    if(examRuntime&&!saved&&nodes.size===2)await phase('controlplane','Preparar los dos nodos de la copia del examen',ordenRetirarWorkerExamen(),90000);
    if(cleanBase){
     // El primer handshake puede agotar su plazo mientras vuelve a calentarse
     // el código del API. Esperar su salud real; no reiniciar ni reparar nada.
     if(scenario?.ha){
      await phase('controlplane','Esperar los tres APIs HA recuperados',ordenSaludAPIHA(),240000);
      await phase('controlplane','Comprobar los tres nodos HA recuperados','kubectl wait --for=condition=Ready nodes --all --timeout=120s; test "$(kubectl get nodes -o name | wc -l)" = 3',180000);
     }else{
     await phase('controlplane','Esperar a que la API y los nodos recuperados estén disponibles',ordenSaludInicial(nodes.size),240000);
     }
     kubeDebianClusterReady=true;status.textContent='Laboratorio listo desde su base limpia.';
    }else{
    if(scenario?.ha)await esperarAPIsHARecuperadas(runForPractice);
    else if(examRuntime)await phase('controlplane','Esperar el clúster del simulacro sin modificarlo',ordenSaludInicial(nodes.size),240000);
    else await phase('controlplane','Consultar la API recuperada sin esperar ni reparar nodos','kubectl get --raw=/readyz --request-timeout=15s',45000);
    const ready=await value('controlplane',`kubectl get nodes -o json --request-timeout=15s | jq -r '(.items|length)>0 and all(.items[]; any(.status.conditions[]; .type=="Ready" and .status=="True"))'`);
    if(!['true','false'].includes(ready))throw Error('No se recibió el estado real de los nodos');
    if(cleanBase&&ready!=='true')throw Error('Los nodos de la base limpia no están disponibles');
    kubeDebianClusterReady=true;
    status.textContent=ready==='true'?(saved?'Clúster guardado recuperado. Tus cambios se conservan.':'Laboratorio listo desde su base limpia.'):'Sesión recuperada con nodos no disponibles. Puedes revisarlos desde las terminales; no se han reparado tus cambios.';
    }
   }
   catch{
    // Inicio consulta de sesión de estudio
    if(saved&&!examRuntime&&!scenario?.ha&&!scenario?.manual){
     // La primera consulta puede vencer al reanudar las VM. No reparar ni
     // reiniciar nada: el alumno puede haber dejado nodos caídos a propósito.
     const probe=`set -eu
ready=$(kubectl get --raw=/readyz --request-timeout=20s)
test "$ready" = ok
nodes=$(kubectl get nodes -o json --request-timeout=20s)
printf '%s\\n' "$nodes" | jq -se 'length==1 and (.[0].items | length==${nodes.size} and all(.[]; any(.status.conditions[]; .type=="Ready" and .status=="True")))' >/dev/null`;
     for(let retry=1;retry<=2;retry++){
      if(!nodes.get('controlplane').window.kubeDebianSnapshot?.idle)break;
      try{
       await phase('controlplane','Volver a consultar la API y los nodos recuperados ('+retry+'/2)',probe,55000);
       kubeDebianClusterReady=true;
       status.textContent='Clúster guardado recuperado. Tus cambios se conservan.';
       return;
      }catch{ /* Conservar la sesión incluso si la API sigue sin responder. */ }
     }
    }
    // Fin consulta de sesión de estudio
    if(cleanBase&&scenario?.ha){initialized=false;fail(Error('La base HA se ha recuperado, pero sus APIs todavía no están disponibles; la copia verificada se conserva'));}
    else if(cleanBase){initialized=false;kubeDebianClusterReady=false;try{sessionStorage.setItem(preparedExam?failedExamKey:failedPublishedKey,'1');}catch{}try{await (preparedExam?examCleanBases:cleanBases).resetCluster(cleanBase.sha256);}catch(error){console.warn('No se ha retirado la base inválida:',error.message);}status.textContent=examRuntime?'La entrada rápida no ha superado la comprobación. Recarga para preparar una base nueva.':'La entrada rápida no ha superado la comprobación. Pulsa Reset para preparar una base nueva; tus sesiones guardadas no se han modificado.';}
    else status.textContent='Sesión recuperada. Revisa el clúster desde sus terminales; no se han reparado tus cambios.';
   }
   return;
  }
  // La prueba v4 rechaza arrancar ambas CPUs a la vez: etcd pierde readiness.
  // Conservar la preparación secuencial; fast solo evita recrear CoreDNS.
  if(scenario?.ha){
   globalThis.kubeDebianHAPrepared=await prepararClusterHA({
    context:{scenario:scenario.id,fresh:!saved,studentSession:!!saved,nodeCount:nodes.size},
    create:(id,query)=>createNode(id,query),getNode:id=>nodes.get(id)?.window,
    connect:id=>{const child=nodes.get(id).window;network.add(id,child.kubeDebianVM.bus,{copyFrame:bytes=>new child.Uint8Array(bytes)});},
    run:phase,upload,value,fetchText:async path=>{const response=await fetch(new URL(path,import.meta.url));if(!response.ok)throw Error('Material HA no disponible: '+path);return response.text();}
   });
   initialized=true;
   kubeDebianClusterReady=true;status.textContent='Copia HA lista: tres control planes y un acceso común.';return;
  }
  await createNode('controlplane','warm=1');
  if(scenario?.manual){
   const child=nodes.get('controlplane').window;
   globalThis.kubeDebianManualPrepared=await prepararMontajeManual({
    context:{scenario:scenario.id,factoryVersion,factorySha256:child.kubeDebianFactory?.sha256,freshFactory:!saved&&!child.kubeDebianRestoreNode,studentSession:!!saved,consoleOpened:child.kubeDebianSnapshot.terminalOpened,nodeCount:nodes.size},
    run:(label,command,timeout)=>phase('controlplane',label,command,timeout),
    upload:(path,text)=>upload('controlplane',path,text)
   });
   for(const index of ['1','2']){
    await createNode('worker'+index,'worker='+index+'&threaded=1');
    const epoch=await value('controlplane','date +%s');if(!/^[0-9]{10}$/.test(epoch))throw Error('Reloj del montaje inválido');
    await phase('worker'+index,'Sincronizar el worker sin incorporarlo al clúster',`date -u -s @${epoch} >/dev/null; test ! -e /etc/kubernetes/kubelet.conf; test ! -e /etc/kubernetes/admin.conf`);
   }
   initialized=true;kubeDebianClusterReady=false;
   status.textContent='Nodos preparados. El clúster se inicia desde la terminal en las clases 25 y 26.';
   return;
  }
  await phase('controlplane','Repartir CPU nativa del sistema y del control plane',factoryVersion==='v15'?'systemctl set-property --runtime system.slice CPUWeight=40 && systemctl set-property --runtime s2ktuxconsole.slice CPUWeight=10 && test "$(cat /sys/fs/cgroup/system.slice/cpu.weight)" = 40 && test "$(cat /sys/fs/cgroup/s2ktuxconsole.slice/cpu.weight)" = 10':'systemctl set-property --runtime system.slice CPUWeight=10 && test "$(cat /sys/fs/cgroup/system.slice/cpu.weight)" = 10');
  if(progressive){
   await phase('controlplane',level==='inicial'?'Preparar un único nodo para las primeras prácticas':'Preparar el control plane del modo '+level,permitirAplicacionesIniciales);
   // Los complementos se preparan al abrir su ejercicio, no en cada arranque.
   await remember('controlplane','cka-cp1','10.77.0.10');
   if(NIVELES[level].nodes>=2){await addWorker('1');await phase('controlplane','Separar coordinación y aplicaciones',separarControlPlane);}
   if(NIVELES[level].nodes>=3&&!examRuntime)await addWorker('2');
   if(integratedPolicies)await instalarPoliticasDebian(phase);
   await phase('controlplane','Comprobar la API y los nodos antes de abrir el laboratorio',ordenSaludInicial(nodes.size),240000);
   initialized=true;kubeDebianClusterReady=true;status.textContent=`Modo ${NIVELES[level].name.toLowerCase()} listo · ${nodes.size} ${nodes.size===1?'nodo':'nodos'}.`;
   // La consola todavía no está abierta: no puede contener prácticas del alumno.
   if(!examRuntime)status.textContent='Preparando la entrada rápida para próximas visitas…';
   if(!examRuntime)try{
    await capturarCluster({ordered:ordenarNodosDebian(nodes,{progressive}),network,pack:(...args)=>cleanBases.packNode(...args),write:captures=>cleanBases.write(captures)});
   }catch(error){if(error.resumeFailed)throw error;console.warn('La entrada rápida no se ha guardado:',error.message);}
   status.textContent=`Modo ${NIVELES[level].name.toLowerCase()} listo · ${nodes.size} ${nodes.size===1?'nodo':'nodos'}.`;
   return;
  }
  if(!experimentalFast)await phase('controlplane','Retirar temporalmente CoreDNS para cambiar su red','kubectl -n kube-system scale deployment coredns --replicas=0 && kubectl -n kube-system wait --for=delete pod -l k8s-app=kube-dns --timeout=120s',180000);
  await remember('controlplane','cka-cp1','10.77.0.10');await addWorker('1');
  await phase('controlplane',experimentalFast?'Comprobar CoreDNS sin recrearlo':'Restaurar CoreDNS en la red del curso',(experimentalFast?'':'kubectl -n kube-system scale deployment coredns --replicas=1 && ')+'kubectl -n kube-system rollout status deployment/coredns --timeout=180s',240000);
  if(integratedPolicies)await instalarPoliticasDebian(phase);
  initialized=true;kubeDebianClusterReady=true;status.textContent='Control plane y cka-w1 disponibles. Prueba privada.';
 }catch(error){fail(error);}finally{for(const id of stagedHANodes)try{await restaurarManifiestosHA(id,haBootToken,runForPractice);}catch(error){fail(error);}if(!examRuntime)for(const node of nodes.values())try{if(kubeDebianClusterReady)await node.window.kubeDebianGuide();node.window.kubeDebianOpenTerminal({diagnostic:!kubeDebianClusterReady});}catch(error){fail(error);}busy=false;updateControls();}
};
globalThis.kubeDebianExamOpenTerminals=()=>{
 if(!examRuntime||busy||!kubeDebianClusterReady)throw Error('El examen no está listo');
 for(const node of nodes.values())node.window.kubeDebianOpenTerminal();
};
globalThis.kubeDebianExamCacheSave=async(run)=>{
 if(typeof run!=='function'||!examRuntime||busy||!initialized||nodes.size!==2||[...nodes.values()].some(node=>node.window.kubeDebianSnapshot.terminalOpened))throw Error('La base solo se captura antes de abrir las consolas del examen');
 busy=true;updateControls();
 try{
  const empty=await run('controlplane','Comprobar que la base no contiene respuestas',`set -eu; object=$(curl --fail --silent --show-error --max-time 20 --cacert /etc/kubernetes/pki/ca.crt --cert "$S2KTUX_CKA_CERT" --key "$S2KTUX_CKA_KEY" https://127.0.0.1:6443/api/v1/namespaces); test -n "$object"; echo "$object" | jq -e 'all(.items[]; .metadata.name | startswith("examen-") | not)'`,60000);
  if(empty?.ok!==true)throw Error('No se ha comprobado que la base esté libre de respuestas');
  return await capturarCluster({ordered:ordenarNodosDebian(nodes,{progressive}),network,pack:(id,state,_text,options)=>examCleanBases.packNode(id,state,'',options),write:captures=>examCleanBases.write(captures)});
 }finally{busy=false;updateControls();}
};
add.onclick=async()=>{
 const index=siguienteWorker(nodes.keys());if(!releaseAvailable()||nodes.size>=limiteNodos(level)||busy||!initialized||!index||(progressive&&level==='inicial'))return;busy=true;updateControls();
 try{await phase('controlplane','Comprobar la API antes de añadir un nodo','kubectl get --raw=/readyz --request-timeout=15s',45000);if(!networks.size){for(const [id,node] of nodes){const name=id==='controlplane'?'cka-cp1':perfilWorker(id.slice(-1)).name,ip=id==='controlplane'?'10.77.0.10':perfilWorker(id.slice(-1)).ip;const cidr=await value('controlplane',`kubectl get node ${name} -o jsonpath='{.spec.podCIDR}'`);if(!/^10\.244\.\d{1,3}\.0\/24$/.test(cidr))throw Error('CIDR recuperado inválido');networks.set(id,{cidr,ip});}}await addWorker(index);if(progressive&&index==='1')await phase('controlplane','Reservar el control plane para coordinar; conservar los Pods existentes',separarControlPlane);if(integratedPolicies)await phase('controlplane','Comprobar políticas en el nuevo worker','kubectl -n kube-system rollout status daemonset/kube-network-policies --timeout=180s',240000);kubeDebianClusterReady=true;status.textContent=index==='1'?'Primer worker disponible. Los Pods existentes se conservan; los nuevos sin toleración al control plane se programan en el worker.':'Control plane y dos workers disponibles. Prueba privada.';}catch(error){fail(error);}finally{for(const node of nodes.values())try{node.window.kubeDebianOpenTerminal({diagnostic:!kubeDebianClusterReady});}catch(error){fail(error);}busy=false;updateControls();}
};
globalThis.kubeDebianClusterSave=async(metadata)=>{
 if(!persistSession)throw Error('La copia HA se utiliza durante esta sesión y se prepara de nuevo al abrirla.');
 if(examRuntime&&!metadata)throw Error('Faltan el reloj y los datos del intento');
 if(busy||!initialized)throw Error('Espera a las terminales antes de guardar');busy=true;save.disabled=reset.disabled=add.disabled=true;
 try{
  if(persistentHA)for(const [id]of nodes)await phase(id,'Sincronizar los discos antes de guardar','sync',120000);
  status.textContent='Guardando todas las máquinas…';
  return await capturarCluster({ordered:ordenarNodosDebian(nodes,{progressive}),network,capture:access=>persistentHA?access.disks():access.state(),pack:async(id,state,text,options)=>{status.textContent='Guardando '+nodeName(id)+'…';return sessions.packNode(id,state,text,options);},write:async captures=>{
   saved=examRuntime?await sessions.saveAttempt(captures,metadata,saved?.sha256||examPriorSha):await sessions.saveNodes(captures,saved?.sha256||null);globalThis.kubeDebianClusterSaved={nodes:captures.length,bytes:captures.reduce((sum,node)=>sum+node.bytes,0),packedBytes:captures.reduce((sum,node)=>sum+node.packedBytes,0),savedAt:saved.savedAt};status.textContent='Clúster guardado.';return kubeDebianClusterSaved;
  }});
 }catch(error){if(error.resumeFailed)fail(error);throw error;}finally{
  busy=false;updateControls();
 }
};
save.onclick=()=>kubeDebianClusterSave().catch(error=>status.textContent='No se ha guardado: '+(error.message||error));
reset.onclick=async()=>{
 if(busy||!readSaved||!confirm(scenario?`¿Resetear la copia «${scenario.title}»? Se borrarán solo sus cambios y su guardado. Las demás copias y niveles no cambian.`:progressive?`¿Resetear el modo ${NIVELES[level].name.toLowerCase()}? Se borrarán su sesión guardada y sus cambios. Los demás niveles y laboratorios no cambian.`:'¿Borrar este clúster Debian guardado y volver a empezar? Los demás laboratorios no cambian.'))return;
 busy=true;save.disabled=reset.disabled=add.disabled=true;
 try{if(persistSession)await sessions.resetCluster(saved?.sha256||null);network.destroy();await Promise.all([...nodes.values()].map(node=>node.window.kubeDebianVM.destroy()));location.reload();}
 catch(error){status.textContent='No se ha borrado: '+(error.message||error);busy=false;updateControls();}
};
for(const button of document.querySelectorAll('button[data-node]'))button.onclick=()=>{
 for(const [id,node] of nodes)node.frame.hidden=id!==button.dataset.node;
 for(const item of document.querySelectorAll('button[data-node]'))item.setAttribute('aria-pressed',String(item===button));
};
window.addEventListener('pagehide',()=>network.destroy());
async function stopForLevelChange(){
 if(busy)throw Error('Espera a que termine la operación actual');
 network.destroy();
 const results=await Promise.allSettled([...nodes.values()].map(node=>node.window.kubeDebianVM?.destroy()));
 if(results.some(result=>result.status==='rejected'))throw Error('No se han podido detener todas las máquinas; no se inicia otro modo');
 for(const node of nodes.values())node.frame.remove();nodes.clear();networks.clear();initialized=false;kubeDebianClusterReady=false;
}
async function runForPractice(id,label,command,timeout=180000){
 const node=nodes.get(id);if(!node)throw Error('No está disponible la terminal del nodo');
 status.textContent=label+'…';
 // Un exit code no cero es un resultado válido del corrector, no un fallo de transporte.
 return node.window.kubeDebianRun(label,command,timeout);
}
globalThis.kubeDebianClusterCheck=runForPractice;
if(progressive&&!examRuntime)levelUI=montarInterfazNiveles({level,getState:()=>({busy,initialized,canSave:persistSession,level,factoryVersion,scenarioId:scenario?.id||null,scenarioIndependent:!!scenario,haDownloadBytes:publishedHA?.bytes,nodeCount:nodes.size,nodes:[...nodes].map(([id,node])=>({name:nodeName(id),consoleReady:!!node.window.kubeDebianReady,error:!!node.window.kubeDebianErrors?.length}))}),run:runForPractice,setBusy:value=>{busy=value;updateControls();},save:()=>kubeDebianClusterSave(),stop:stopForLevelChange});
updateControls();
