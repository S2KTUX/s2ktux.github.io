const nginx=image=>['nginx','nginx:latest','docker.io/library/nginx:latest'].includes(image);
const millicores=value=>value?.endsWith('m')?Number(value.slice(0,-1)):Number(value)*1000;
const bytes=value=>{
  const match=/^(\d+)(Ki|Mi|Gi)?$/.exec(value);
  return match?Number(match[1])*({Ki:1024,Mi:1048576,Gi:1073741824}[match[2]]||1):NaN;
};

export function configurarInterfazLigera(exam){
  const heading=document.querySelector('#term-heading');
  heading.textContent=exam?'Examen de Kubernetes':'Kubernetes · Práctica ligera';
  const nav=document.querySelector('.lab-modes');
  const [practice,review]=nav.querySelectorAll('a');
  const url='/terminal.html?mode=kubernetes&perfil=ligero';
  practice.href=url;
  review.href=url+'&exam=1';
  review.textContent='Modo examen';
  const intro=document.createElement('p');
  intro.className='lab-information';
  intro.textContent=exam?'Seis tareas simuladas en 45 minutos. El intento se guarda en este navegador.':'Practica con dos nodos simulados. Tu trabajo se guarda en este navegador.';
  nav.after(intro);
  for(const id of ['#term-reboot','#term-rebootm'])document.querySelector(id).hidden=true;
  document.querySelector('#term-reset').hidden=exam;
  if(exam){
    document.querySelector('[data-sim-exam-title]').textContent='Examen simulado';
    document.querySelector('[data-sim-exam-copy]').textContent='Verás el resultado al finalizar.';
    document.querySelector('#exam-start').textContent='Nuevo intento';
  }
  const note=document.querySelector('[data-simulated-scope]');
  const real=note.querySelector('a');
  note.replaceChildren('* Para practicar Helm, Gateway API, CRD, tráfico entre Pods y recuperación del clúster, usa el entorno real. ',real);
  if(exam){
    real.textContent='Simulacro CKA real avanzado';
    real.href='/laboratorios/kubernetes-real/debian/multinodo.html?view=exam';
  }
  const classic=document.createElement('a');
  classic.textContent='Simulación anterior';
  classic.href='/terminal.html?mode=kubernetes&enter=1'+(exam?'&exam=1':'');
  note.append(' · ',classic);
}

export function tareasKubernetesLigero(ctx,{exam=false}={}){
  const state=()=>ctx.state.k8s;
  const find=(collection,name,namespace='default')=>state()[collection].find(item=>item.name===name&&item.namespace===namespace);
  const ready=pod=>pod.status==='Running'&&pod.ready==='1/1';
  const task=(id,lesson,title,goal,solution,test)=>({
    id:`ligero-${id}`,classes:[lesson],title,goal,solution,
    check:()=>({ok:Boolean(test()),msg:'Comprueba el estado de los recursos que pide el enunciado.'}),
  });
  const service=task('servicio',5,'Service para dos réplicas',
    'Crea el Deployment portal con dos réplicas de nginx en default. Expón ese Deployment con un Service ClusterIP que use el puerto 80 hacia el 80. Las dos réplicas deben estar disponibles.',
    'kubectl create deployment portal --image=nginx --replicas=2\nkubectl expose deployment portal --port=80 --target-port=80\nkubectl rollout status deployment/portal',()=>{
      const app=find('deployments','portal'),svc=find('services','portal');
      return nginx(app?.image)&&app.replicas===2&&svc?.type==='ClusterIP'&&svc.port==='80/TCP'&&Number(svc.targetPort)===80&&
        svc.selector?.app==='portal'&&state().pods.filter(p=>p.owner==='portal'&&p.namespace==='default'&&p.labels?.app==='portal'&&nginx(p.image)&&ready(p)).length===2;
    });
  const resources=task('recursos',7,'Requests y limits de un Deployment',
    'Crea el Deployment recursos con nginx. Su contenedor debe solicitar 100m de CPU y 64Mi de memoria, con límites de 200m y 128Mi. En esta práctica se comprueba la configuración del Deployment.',
    'kubectl create deployment recursos --image=nginx\nkubectl set resources deployment recursos --requests=cpu=100m,memory=64Mi --limits=cpu=200m,memory=128Mi\nkubectl get deployment recursos -o yaml',()=>{
      const app=find('deployments','recursos');
      const config=app?.resources;
      return nginx(app?.image)&&millicores(config?.requests?.cpu)===100&&bytes(config.requests.memory)===64*1048576&&
        millicores(config.limits?.cpu)===200&&bytes(config.limits.memory)===128*1048576;
    });
  const storage=task('pvc',12,'Enlazar un PVC',
    'Crea el PVC datos-ligeros en default con 128Mi, acceso ReadWriteOnce y clase local-path. El modelo debe mostrar el PVC enlazado a un PV.',
    `cat > /root/datos-ligeros.yaml <<'EOF'
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: datos-ligeros
spec:
  accessModes: [ReadWriteOnce]
  storageClassName: local-path
  resources:
    requests:
      storage: 128Mi
EOF
kubectl apply -f /root/datos-ligeros.yaml
kubectl get pvc datos-ligeros`,()=>{
      const claim=find('pvcs','datos-ligeros');
      const volume=state().pvs.find(pv=>pv.name===claim?.volume);
      return claim?.status==='Bound'&&bytes(claim.capacity)===128*1048576&&claim.storageClass==='local-path'&&claim.access==='ReadWriteOnce'&&volume?.status==='Bound'&&volume.claim==='default/datos-ligeros';
    });
  const accounts=task('cuenta',14,'ServiceAccount en su namespace',
    'Crea el namespace herramientas y la ServiceAccount inventario dentro de él. La cuenta debe estar únicamente en herramientas.',
    'kubectl create namespace herramientas\nkubectl -n herramientas create serviceaccount inventario',()=>{
      return state().namespaces.includes('herramientas')&&find('serviceaccounts','inventario','herramientas')&&
        state().serviceaccounts.filter(item=>item.name==='inventario').length===1;
    });
  const rbac=task('rol',13,'Permitir solo consultar Pods',
    'En default, crea la ServiceAccount lectora, el Role solo-consulta con get y list sobre Pods y el RoleBinding lectura que los vincule. La cuenta no debe tener otros vínculos.',
    'kubectl create serviceaccount lectora\nkubectl create role solo-consulta --verb=get,list --resource=pods\nkubectl create rolebinding lectura --role=solo-consulta --serviceaccount=default:lectora\nkubectl auth can-i list pods --as=system:serviceaccount:default:lectora',()=>{
      const role=find('roles','solo-consulta'),binding=find('rolebindings','lectura');
      const bindings=state().rolebindings.filter(item=>item.serviceaccount==='default:lectora'||item.namespace==='default'&&item.serviceaccount==='lectora');
      return find('serviceaccounts','lectora')&&role?.verbs.slice().sort().join(',')==='get,list'&&role.resources.join(',')==='pods'&&
        binding?.role==='solo-consulta'&&binding.serviceaccount==='default:lectora'&&bindings.length===1;
    });
  const ingress=task('ingress',15,'Declarar el host de un Ingress',
    'Crea un Service web para un Deployment web de nginx. Declara en default el Ingress entrada para el host portal.curso.test, la ruta / y el backend web:80. Se comprobará la regla guardada.',
    'kubectl create deployment web --image=nginx\nkubectl expose deployment web --port=80\nkubectl create ingress entrada --rule=portal.curso.test/*=web:80\nkubectl get ingress entrada -o yaml',()=>{
      const rule=find('ingresses','entrada')?.rule;
      const svc=find('services','web');
      return rule?.host==='portal.curso.test'&&rule.path==='/'&&rule.service==='web'&&rule.port===80&&svc?.port==='80/TCP'&&svc.selector?.app==='web'&&nginx(find('deployments','web')?.image);
    });
  const taint=task('taint',20,'Reservar el worker',
    'Añade a worker-1 el taint reservado=curso:NoSchedule. Crea el Pod sin-tolerancia con nginx. Debe quedar Pendiente porque no tolera el taint de ninguno de los dos nodos.',
    'kubectl taint nodes worker-1 reservado=curso:NoSchedule\nkubectl run sin-tolerancia --image=nginx\nkubectl get pods',()=>{
      const worker=state().nodes.find(item=>item.name==='worker-1'),pod=find('pods','sin-tolerancia');
      return worker?.status==='Ready'&&worker.schedulable&&worker.taints?.includes('reservado=curso:NoSchedule')&&
        nginx(pod?.image)&&pod.status==='Pending'&&pod.reason==='Unschedulable'&&pod.node==='<none>';
    });
  const recover=task('recuperar',32,'Recuperar un Pod averiado',
    'Investiga api-broken en default con describe y logs. Corrige el Pod ya existente para que use nginx:1.27 y quede Running y Ready.',
    'kubectl describe pod api-broken\nkubectl logs api-broken\nkubectl set image pod/api-broken "*=nginx:1.27"\nkubectl get pod api-broken',()=>{
      const pod=find('pods','api-broken');
      return pod?.createdAt===0&&pod.image==='nginx:1.27'&&ready(pod)&&pod.inspectedFailure&&pod.readFailureLog;
    });
  return exam?[accounts,service,resources,rbac,storage,recover]:[service,resources,storage,rbac,accounts,ingress,taint,recover];
}
