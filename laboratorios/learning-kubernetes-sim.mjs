export function simulatedLearningKubernetes(ctx,legacy=[]){
 for(const task of legacy)if(!/ · II$/.test(task.title))task.title+=' · II';
 const nginx=image=>['nginx','nginx:latest','docker.io/library/nginx:latest'].includes(image);
 const tasks=[
  {classes:[1],order:0,title:'Laboratorio · I',goal:'Consulta los nodos del clúster y guarda el listado en /root/nodos-inicio.txt. No cambies sus recursos.',solution:'kubectl get nodes\nkubectl get nodes > /root/nodos-inicio.txt',check:()=>{const text=ctx.getNode(['root','nodos-inicio.txt'])?.content||'',names=text.split(/\r?\n/).map(line=>line.trim().split(/\s+/)[0]);return ctx.state.k8s.nodes.length>0&&ctx.state.k8s.nodes.every(node=>names.includes(node.name));}},
  {classes:[2],order:1,title:'Crear un Pod sencillo',goal:'Crea el Pod primer-pod con nginx en el namespace default. Consulta su estado.',solution:'kubectl run primer-pod --image=nginx\nkubectl get pods',check:()=>ctx.state.k8s.pods.some(pod=>pod.name==='primer-pod'&&pod.namespace==='default'&&pod.status==='Running'&&nginx(pod.image))},
  {classes:[6],order:2,title:'Crear un namespace',goal:'Crea el namespace aprendizaje y comprueba que aparece en el listado. Todavía no hace falta crear Pods.',solution:'kubectl create namespace aprendizaje\nkubectl get namespaces',check:()=>ctx.state.k8s.namespaces.includes('aprendizaje')},
  {classes:[4],order:3,title:'Crear un Deployment sencillo',goal:'Crea el Deployment inicio-web en default con una réplica de nginx. Consulta su estado.',solution:'kubectl create deployment inicio-web --image=nginx\nkubectl get deployments',check:()=>ctx.state.k8s.deployments.some(deployment=>deployment.name==='inicio-web'&&deployment.namespace==='default'&&deployment.replicas===1&&nginx(deployment.image))},
 ];
 tasks[1].title='Pods · I';tasks[2].title='Namespaces · I';tasks[3].title='Deployment · I';
 const state=()=>ctx.state.k8s;
 tasks.push(
  {classes:[1],order:1,title:'Laboratorio · II',goal:'Guarda el listado ampliado de nodos en /root/nodos-ampliados.txt. El archivo debe incluir todos los nodos y sus direcciones internas.',solution:'kubectl get nodes -o wide > /root/nodos-ampliados.txt\ncat /root/nodos-ampliados.txt',check:()=>{const text=ctx.getNode(['root','nodos-ampliados.txt'])?.content||'';return state().nodes.length>0&&state().nodes.every(node=>text.includes(node.name)&&(!node.ip||text.includes(node.ip)));}},
  {classes:[2],order:2,title:'Pods · II',goal:'Crea herramientas con nginx en default. Escribe Aprendiendo en /tmp/mensaje dentro del contenedor.',solution:"kubectl run herramientas --image=nginx\nkubectl exec herramientas -- sh -c 'echo Aprendiendo > /tmp/mensaje'\nkubectl exec herramientas -- cat /tmp/mensaje",check:()=>{const pod=state().pods.find(item=>item.name==='herramientas'&&item.namespace==='default'&&item.status==='Running');return nginx(pod?.image)&&pod.fs?.['/tmp/mensaje']?.trim()==='Aprendiendo';}},
  {classes:[4],order:4,title:'Deployment · II',goal:'Crea un Deployment llamado despliegue con nginx en default. Déjalo con dos réplicas disponibles.',solution:'kubectl create deployment despliegue --image=nginx\nkubectl scale deployment despliegue --replicas=2\nkubectl get deployments',check:()=>state().deployments.some(item=>item.name==='despliegue'&&item.namespace==='default'&&item.replicas===2&&nginx(item.image))&&state().pods.filter(item=>item.owner==='despliegue'&&item.namespace==='default'&&item.status==='Running'&&item.ready==='1/1'&&nginx(item.image)).length===2},
  {classes:[6],order:5,title:'Namespaces · II',goal:'Crea separados y un Pod llamado aplicacion con nginx dentro. No lo crees en default.',solution:'kubectl create namespace separados\nkubectl -n separados run aplicacion --image=nginx\nkubectl -n separados get pods',check:()=>state().namespaces.includes('separados')&&state().pods.some(item=>item.name==='aplicacion'&&item.namespace==='separados'&&item.status==='Running'&&nginx(item.image))&&!state().pods.some(item=>item.name==='aplicacion'&&item.namespace==='default')},
  {classes:[10],order:6,title:'ConfigMap · I',goal:'Crea el ConfigMap primer-config con MODO=curso en default. No hace falta conectarlo a un Pod.',solution:'kubectl create configmap primer-config --from-literal=MODO=curso\nkubectl get configmap primer-config -o yaml',check:()=>state().configmaps.some(item=>item.name==='primer-config'&&item.namespace==='default'&&item.data?.MODO==='curso')},
  {classes:[11],order:7,title:'Secret · I',goal:'Crea primer-secret con CLAVE=practica en default. Usa solo estos datos de ejemplo.',solution:'kubectl create secret generic primer-secret --from-literal=CLAVE=practica\nkubectl describe secret primer-secret',check:()=>state().secrets.some(item=>item.name==='primer-secret'&&item.namespace==='default'&&(item.data?.CLAVE==='practica'||item.data?.CLAVE==='cHJhY3RpY2E='))},
  {practiceExam:true,classes:[],title:'Una utilidad disponible',goal:'En default crea repaso-util con busybox:1.37.0-musl, sleep 3600 y la etiqueta equipo=repaso. El Pod debe estar Running.',solution:'kubectl run repaso-util --image=busybox:1.37.0-musl --labels=equipo=repaso --command -- sleep 3600',check:()=>state().pods.some(item=>item.name==='repaso-util'&&item.namespace==='default'&&item.status==='Running'&&item.labels?.equipo==='repaso'&&item.image==='busybox:1.37.0-musl')},
  {practiceExam:true,classes:[],title:'Mantener tres réplicas',goal:'En default deja repaso-aplicacion con tres réplicas disponibles de nginx.',solution:'kubectl create deployment repaso-aplicacion --image=nginx\nkubectl scale deployment repaso-aplicacion --replicas=3',check:()=>state().deployments.some(item=>item.name==='repaso-aplicacion'&&item.namespace==='default'&&item.replicas===3)&&state().pods.filter(item=>item.owner==='repaso-aplicacion'&&item.status==='Running').length>=3},
 );
 const image='busybox:1.37.0-musl';
 const find=(collection,name)=>state()[collection].find(item=>item.name===name&&item.namespace==='default');
 const manifest=(name,yaml,resource)=>`cat > ${name}.yaml <<'EOF'\n${yaml}\nEOF\nkubectl apply -f ${name}.yaml\nkubectl get ${resource}`;
 const container=`  containers:\n  - name: utilidad\n    image: ${image}\n    command: ["sleep", "3600"]`;
 const controller=(kind,name,config)=>`apiVersion: apps/v1\nkind: ${kind}\nmetadata:\n  name: ${name}\nspec:\n${config}  selector:\n    matchLabels:\n      app: ${name}\n  template:\n    metadata:\n      labels:\n        app: ${name}\n    spec:\n${container.split('\n').map(line=>'    '+line).join('\n')}`;
 const pod=(name,spec)=>`apiVersion: v1\nkind: Pod\nmetadata:\n  name: ${name}\nspec:\n${spec}`;
 const webKustomize=`apiVersion: apps/v1
kind: Deployment
metadata:
  name: web-kustomize
spec:
  replicas: 2
  selector:
    matchLabels:
      app: web-kustomize
  template:
    metadata:
      labels:
        app: web-kustomize
    spec:
      containers:
      - name: nginx
        image: nginx
---
apiVersion: v1
kind: Service
metadata:
  name: web-kustomize
spec:
  selector:
    app: web-kustomize
  ports:
  - port: 80`;
 tasks.push(
  {id:'sim-k8s-resourcequota',classes:[8],title:'Declarar una cuota de Pods',goal:'En default, declara la ResourceQuota dos-pods con un máximo de dos Pods. Consulta el valor en el objeto. Aquí se comprueba la declaración de la cuota.',solution:'kubectl create quota dos-pods --hard=pods=2\nkubectl get quota dos-pods -o json',check:()=>state().resourcequotas?.some(item=>item.name==='dos-pods'&&item.namespace==='default'&&item.hard?.pods==='2')},
  {id:'sim-k8s-replicaset',classes:[3],title:'Identificar un ReplicaSet',goal:'Crea el Deployment rs-curso con nginx y dos réplicas. Guarda en /root/rs-curso.txt el listado que muestra su ReplicaSet.',solution:'kubectl create deployment rs-curso --image=nginx --replicas=2\nkubectl get replicasets > /root/rs-curso.txt\ncat /root/rs-curso.txt',check:()=>{const rs=state().replicasets.find(item=>item.owner==='rs-curso'&&item.namespace==='default'&&item.replicas===2);return rs&&ctx.getNode(['root','rs-curso.txt'])?.content?.split('\n').some(line=>line.trim().split(/\s+/)[0]===rs.name);}},
  {id:'sim-k8s-readiness',classes:[9],title:'Readiness con una ruta incorrecta',goal:'Crea en default un Pod sonda-web con nginx y una sonda de readiness que falle, por ejemplo HTTP a /fail en el puerto 80. Observa que el Pod está en marcha pero no Ready.',solution:manifest('sonda-web',pod('sonda-web','  containers:\n  - name: web\n    image: nginx\n    readinessProbe:\n      httpGet:\n        path: /fail\n        port: 80'),'pods'),check:()=>{const p=find('pods','sonda-web');return p?.image==='nginx'&&p.probes?.readinessFail===true&&p.status==='Running'&&p.ready==='0/1';}},
  {id:'sim-k8s-daemonset',classes:[16],title:'Declarar un DaemonSet',goal:`Crea en default el DaemonSet agente con ${image}. Comprueba que figura en el listado de DaemonSets.`,solution:manifest('agente',controller('DaemonSet','agente',''),'daemonsets'),check:()=>find('daemonsets','agente')?.image===image},
  {id:'sim-k8s-statefulset',classes:[17],title:'Configurar un StatefulSet',goal:`Declara en default el StatefulSet datos-curso con ${image}, dos réplicas y serviceName datos-internos. Esta práctica comprueba la configuración del objeto.`,solution:manifest('datos-curso',controller('StatefulSet','datos-curso','  serviceName: datos-internos\n  replicas: 2\n'),'statefulsets'),check:()=>{const item=find('statefulsets','datos-curso');return item?.image===image&&item.replicas===2&&item.serviceName==='datos-internos';}},
  {id:'sim-k8s-job',classes:[18],title:'Ejecutar un Job',goal:`Crea en default un Job informe con ${image} y comprueba que termina en el simulador.`,solution:`kubectl create job informe --image=${image} -- echo 'Informe listo'\nkubectl get job informe`,check:()=>{const item=find('jobs','informe');return item?.image===image&&item.completions===1;}},
  {id:'sim-k8s-cronjob',classes:[18],title:'Programar un CronJob',goal:`Programa en default un CronJob informe-periodico con ${image} para cada cuarto de hora. Comprueba el horario en el listado.`,solution:`kubectl create cronjob informe-periodico --image=${image} --schedule='*/15 * * * *' -- echo Informe\nkubectl get cronjob informe-periodico`,check:()=>{const item=find('cronjobs','informe-periodico');return item?.image===image&&item.schedule==='*/15 * * * *'&&!item.suspend;}},
  {id:'sim-k8s-node-selector',classes:[19],title:'Elegir un nodo por etiqueta',goal:`Crea en default el Pod utilidad-ssd con ${image}. Usa nodeSelector con disk=ssd para que quede en worker-1.`,solution:manifest('utilidad-ssd',pod('utilidad-ssd','  nodeSelector:\n    disk: ssd\n'+container),'pods -o wide'),check:()=>{const item=find('pods','utilidad-ssd');return item?.image===image&&item.nodeSelector?.disk==='ssd'&&item.node==='worker-1'&&item.status==='Running';}},
  {id:'sim-k8s-hpa',classes:[29],title:'Declarar el rango de un HPA',goal:'Crea el Deployment web-escala con nginx en default y configúrale un HPA de dos a cuatro réplicas con objetivo de CPU del 60 %. Comprueba la configuración del HPA.',solution:'kubectl create deployment web-escala --image=nginx\nkubectl autoscale deployment web-escala --min=2 --max=4 --cpu-percent=60\nkubectl get hpa',check:()=>{const item=find('hpas','web-escala');return find('deployments','web-escala')?.image==='nginx'&&item?.target==='web-escala'&&item.min===2&&item.max===4&&item.cpu===60;}},
  {id:'sim-k8s-kustomize-resources',classes:[30],title:'Agrupar recursos con Kustomize',goal:'En /root/paquete-web, agrupa con Kustomize el Deployment web-kustomize (nginx y dos réplicas) y el Service del mismo nombre (puerto 80 y selector app=web-kustomize). Ambos deben quedar en default. Aplica la carpeta con kubectl apply -k.',solution:`mkdir -p /root/paquete-web
cat > /root/paquete-web/web.yaml <<'EOF'
${webKustomize}
EOF
cd /root/paquete-web
echo 'apiVersion: kustomize.config.k8s.io/v1beta1' > kustomization.yaml
echo 'kind: Kustomization' >> kustomization.yaml
echo 'resources:' >> kustomization.yaml
echo '  - web.yaml' >> kustomization.yaml
kubectl apply -k .
kubectl get deployment web-kustomize
kubectl get service web-kustomize`,check:()=>{
   const base=['root','paquete-web'];
   const spec=ctx.getNode([...base,'kustomization.yaml'])?.content||'';
   const deployment=find('deployments','web-kustomize'),service=find('services','web-kustomize');
   return /(?:^|\n)resources:\s*\n\s*-\s+web\.yaml(?:\s|$)/.test(spec)&&ctx.getNode([...base,'web.yaml'])?.type==='file'&&
    deployment?.image==='nginx'&&deployment.replicas===2&&deployment.selector?.app==='web-kustomize'&&service?.port==='80/TCP'&&service.selector?.app==='web-kustomize';
  }},
 );
 return tasks.map((task,index)=>({...task,id:task.id||'inicio-k8s-'+index,badge:'PRÁCTICA',check:()=>({ok:Boolean(task.check()),msg:'Comprueba el resultado indicado en el enunciado.'})}));
}
