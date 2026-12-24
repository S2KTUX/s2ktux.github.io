export const dockerCommands=[
 '  docker images        · Lista las imágenes disponibles.',
 '  docker ps -a         · Muestra los contenedores, incluso los parados.',
 '  docker run --rm alpine echo hola · Ejecuta un contenedor de prueba.',
 '  docker logs NOMBRE   · Consulta la salida de un contenedor.',
 '  docker compose ps    · Lista los servicios del proyecto actual.',
];

export const kubernetesCommands=[
 '  kubectl get nodes    · Lista los nodos y su estado.',
 '  kubectl get pods     · Lista los Pods del espacio de nombres actual.',
 '  kubectl get services · Lista los servicios.',
 '  kubectl get ns       · Lista los espacios de nombres.',
 '  kubectl describe pod NOMBRE · Muestra el detalle de un Pod.',
];

// Solo ejemplos. Se imprimen literalmente, nunca se ejecutan al abrir la guía.
const line=(command,action)=>'  '+command+' · '+action;
const linux=simulated=>[
 'Directorios y archivos',
 line('pwd','Muestra tu ruta actual'),line('ls -la','Incluye archivos ocultos'),
 line('cd /tmp','Entra en la carpeta temporal'),line('cd ..','Sube un nivel'),
 'Leer y buscar',
 line('cat /etc/passwd','Lista las cuentas locales'),line('head /etc/passwd','Lee las primeras líneas'),
 line('grep root /etc/passwd','Busca las líneas que contienen root'),
 'Crear y revisar',
 line('mkdir ensayo','Crea una carpeta nueva'),line('touch ensayo/nota','Crea un archivo vacío'),
 line('ls -l ensayo','Revisa propietario y permisos'),
 'Identidad y servicios',
 line('whoami','Muestra tu usuario'),line('id','Consulta tus grupos'),
 line(simulated?'systemctl status crond':'systemctl status cron','Consulta el servicio de tareas programadas'),
];
const docker=[
 'Imágenes y contenedores',
 line('docker images','Lista las imágenes locales'),line('docker ps','Muestra los contenedores activos'),
 line('docker ps -a','Incluye los detenidos'),
 'Prueba con Alpine',
 line('docker run --name saludo alpine echo hola','Crea y ejecuta saludo'),
 line('docker logs saludo','Lee su salida'),line('docker inspect saludo','Consulta su configuración'),
 line('docker start saludo','Ejecuta de nuevo el contenedor'),
 'Redes y datos',
 line('docker network ls','Lista redes'),line('docker volume ls','Lista volúmenes'),
 line('docker volume create ejemplo','Crea un volumen de prueba'),
 'Compose · desde una carpeta con compose.yaml',
 line('docker compose up -d','Arranca los servicios en segundo plano'),
 line('docker compose ps','Consulta los servicios del proyecto'),
];
const kubernetes=[
 'Explorar el clúster',
 line('kubectl get nodes','Comprueba el estado de los nodos'),
 line('kubectl get ns','Lista los espacios de nombres'),
 line('kubectl get pods','Consulta el espacio actual'),
 line('kubectl get pods -n kube-system','Consulta los pods del sistema'),
 'Aplicaciones y red',
 line('kubectl get deployments','Consulta las réplicas'),
 line('kubectl get services','Revisa los servicios y puertos'),
 line('kubectl get configmaps','Lista configuraciones'),
 'Diagnóstico · sustituye POD por un nombre de la lista',
 line('kubectl describe pod POD','Revisa el estado y los eventos'),
 line('kubectl logs POD','Lee la salida del contenedor'),
 'Manifiestos · usa la ruta de tu archivo',
 line('kubectl apply -f app.yaml','Aplica los recursos del archivo'),
 line('kubectl get pods -o wide','Revisa las IP y los nodos asignados'),
];
export function guide(mode,{simulated=false,worker=false}={}){
 const title=simulated?'Simulador':'Entorno real';
 if(mode==='linux')return ['Linux · '+title,...linux(simulated),...(simulated?['La red y las opciones de cada orden se simulan.']:[
  'Ayuda y registros',line('man ls','Lee el manual, sal con q'),line('journalctl -b -n 10','Últimos mensajes de arranque')])];
 if(mode==='docker')return ['Docker · '+title,...docker,...(simulated?['El modelo no ejecuta imágenes ni descarga capas reales.']:[
  line('docker compose config','Valida el archivo Compose'),line('docker compose logs','Lee los registros')])];
 if(worker)return ['Kubernetes · Nodo de trabajo · Entorno real','Ejecuta kubectl desde el control plane.',
  'Estado del nodo',line('hostname','Identifica la máquina'),line('uptime','Consulta el tiempo activo'),line('df -h','Comprueba el espacio disponible'),line('ip addr','Muestra las interfaces'),
  'Servicios',line('systemctl status kubelet','Estado del agente'),line('systemctl status containerd','Estado del runtime'),
  line('journalctl -u kubelet -n 20','Últimos mensajes del agente'),
  'Contenedores',line('crictl ps -a','Incluye los detenidos'),line('crictl pods','Lista los pods locales'),line('crictl images','Lista las imágenes')];
 return ['Kubernetes · '+title,...kubernetes,...(simulated?['Los objetos se simulan. No hay tráfico real entre nodos.']:[
  'Contexto y eventos',line('kubectl config current-context','Confirma el contexto'),line('kubectl get events','Revisa los últimos eventos')])];
}
const quote=value=>"'"+value.replaceAll("'","'\\''")+"'";
// El alumno puede haber creado su propia orden. Nunca sobreescribirla.
export function installGuide(mode,options={}){
 const print="printf '%s\\n' "+guide(mode,options).map(quote).join(' ');
 // La serie trabaja con bytes. El texto se codifica para preservar tildes.
 const encode=text=>btoa(Array.from(new TextEncoder().encode(text),n=>String.fromCharCode(n)).join(''));
 const path='/usr/local/bin/bienvenida';
 const content=encode('#!/bin/sh\n'+print+'\n');
 const install=options.shellOnly?'':`if ! command -v bienvenida >/dev/null 2>&1 && test ! -e ${path} && test ! -L ${path}; then (umask 022; set -C; printf %s ${content} | base64 -d > ${path}) && chmod 755 ${path}; fi; `;
 if(mode!=='linux')return '{ '+install+'command -v bienvenida >/dev/null 2>&1; }';
 // Una sesión antigua puede conservar el guion original. No modificarlo.
 const old='c96a1b2881c844cb278ab94c1d48521be773ed7e3ff19569a0cbf684d3500b56';
 const legacy=`test -f ${path} && test ! -L ${path} && test "$(sha256sum ${path} | cut -d ' ' -f1)" = ${old}`;
 return `{ ${install}if { ${legacy}; } || ! command -v bienvenida >/dev/null 2>&1; then bienvenida() { printf %s ${encode(guide(mode,options).join('\n')+'\n')} | base64 -d; }; fi; }`;
}
