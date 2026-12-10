const alpine='alpine:3.23',nginx='s2ktux/nginx-lab:2';
const active=name=>`test "$(docker inspect -f '{{.State.Running}}' ${name})" = true`;
const newTasks=[];
const add=(id,goal,solution,check)=>newTasks.push({id,goal,solution,checks:typeof check==='string'?[[goal,check]]:check});
add('imagen-etiqueta','Usa la imagen Alpine 3.23 que trae el laboratorio y añade la etiqueta practica/alpine:1. Conserva la original.',`docker tag ${alpine} practica/alpine:1\ndocker images`,`test "$(docker image inspect -f '{{.Id}}' ${alpine})" = "$(docker image inspect -f '{{.Id}}' practica/alpine:1)"`);
add('dos-contenedores','Deja activos primero y segundo desde Alpine 3.23 con sleep 3600. Deben ser dos contenedores distintos que usan la misma imagen.',`docker run -d --name primero ${alpine} sleep 3600\ndocker run -d --name segundo ${alpine} sleep 3600\ndocker ps`,[
 ['El contenedor primero debe estar en ejecución.',active('primero')],
 ['El contenedor segundo debe estar en ejecución.',active('segundo')],
 ['Comprueba que ambos contenedores usen la misma imagen.',`test "$(docker inspect -f '{{.Image}}' primero)" = "$(docker inspect -f '{{.Image}}' segundo)"`],
]);
add('ciclo-limpieza','Crea temporal con Alpine y sleep 3600. Guarda el ID que devuelve Docker en /root/temporal-id.txt. Detén y elimina temporal, conservando los demás contenedores.',`docker run -d --name temporal ${alpine} sleep 3600 > /root/temporal-id.txt\ndocker stop temporal\ndocker rm temporal\ndocker ps -a`,`id=$(cat /root/temporal-id.txt) && test -n "$id" && events=$(docker events --since 0 --until "$(($(date +%s)+1))" --filter type=container --filter container="$id" --format '{{.Action}}') && printf '%s\\n' "$events" | grep -Fxq create && printf '%s\\n' "$events" | grep -Fxq destroy && ! docker container inspect "$id" >/dev/null 2>&1 && ! docker container inspect temporal >/dev/null 2>&1`);
add('logs-i','Crea saludo-log desde Alpine: debe escribir Hola Docker, terminar correctamente y conservarse para consultar sus logs.',`docker run --name saludo-log ${alpine} echo 'Hola Docker'\ndocker logs saludo-log`,[
 ['saludo-log debe existir y haber terminado con código 0.',`test "$(docker inspect -f '{{.State.Status}} {{.State.ExitCode}}' saludo-log)" = "exited 0"`],
 ['La salida registrada debe ser «Hola Docker».',`test "$(docker logs saludo-log)" = "Hola Docker"`],
]);
add('inspect-i','Con web ya creado y activo, guarda la lista de contenedores activos en /root/web-contenedores.txt. No cambies el contenedor.', 'docker ps > /root/web-contenedores.txt\ncat /root/web-contenedores.txt',active('web')+` && id=$(docker inspect -f '{{.Id}}' web | cut -c1-12) && grep -q 'CONTAINER ID' /root/web-contenedores.txt && grep -E "^$id[[:space:]]" /root/web-contenedores.txt | grep -Eq '[[:space:]]web$'`);
add('env-i','Deja activo variable con Alpine y sleep 3600. Dentro debe estar definida MENSAJE=Hola.',`docker run -d --name variable -e MENSAJE=Hola ${alpine} sleep 3600\ndocker exec variable printenv MENSAJE`,[
 ['El contenedor variable debe estar en ejecución.',active('variable')],
 ['Dentro del contenedor, MENSAJE debe valer «Hola».','test "$(docker exec variable printenv MENSAJE)" = Hola'],
]);
add('arg-i','Construye versionado:1 desde /root/versionado. Usa Alpine y ARG VERSION para guardar la versión de construcción en /version. Construye con VERSION=2.0 y conserva version-prueba, que debe mostrar 2.0 y terminar.',`mkdir -p /root/versionado\ncat > /root/versionado/Dockerfile <<'EOF'\nFROM ${alpine}\nARG VERSION=1.0\nRUN echo "$VERSION" > /version\nCMD ["cat", "/version"]\nEOF\ndocker build --build-arg VERSION=2.0 -t versionado:1 /root/versionado\ndocker run --name version-prueba versionado:1`,`docker image inspect versionado:1 >/dev/null && test "$(docker logs version-prueba)" = 2.0`);
add('cmd-i','Construye saludo-simple:1 desde /root/saludo-simple usando Alpine y un CMD que muestre Hola. Conserva saludo-simple, ejecutado con el comando predeterminado.',`mkdir -p /root/saludo-simple\ncat > /root/saludo-simple/Dockerfile <<'EOF'\nFROM ${alpine}\nCMD ["echo", "Hola"]\nEOF\ndocker build -t saludo-simple:1 /root/saludo-simple\ndocker run --name saludo-simple saludo-simple:1`,`test "$(docker logs saludo-simple)" = Hola && test "$(docker image inspect -f '{{json .Config.Cmd}}' saludo-simple:1)" = '["echo","Hola"]'`);
add('commit-i','Crea captura-simple desde Alpine con sleep 3600. Escribe Dato en /dato y conserva ese estado en la imagen captura-simple:1, sin usar volúmenes.',`docker run -d --name captura-simple ${alpine} sleep 3600\ndocker exec captura-simple sh -c 'echo Dato > /dato'\ndocker commit captura-simple captura-simple:1`,`test "$(docker run --rm captura-simple:1 cat /dato)" = Dato`);
add('tag-i','Etiqueta Alpine 3.23 como alumno/alpine:1 sin construir otra imagen. Conserva ambas etiquetas.',`docker tag ${alpine} alumno/alpine:1\ndocker images`,`test "$(docker image inspect -f '{{.Id}}' ${alpine})" = "$(docker image inspect -f '{{.Id}}' alumno/alpine:1)"`);
add('image-details-i','Consulta la información de Alpine 3.23 y guarda el resultado completo en /root/imagen-alpine.json, sin cambiar sus etiquetas.',`docker image inspect ${alpine} > /root/imagen-alpine.json\ncat /root/imagen-alpine.json`,`docker image inspect ${alpine} > /tmp/imagen-alpine-esperada.json && cmp -s /root/imagen-alpine.json /tmp/imagen-alpine-esperada.json`);
add('save-i','Exporta Alpine 3.23 a /root/alpine.tar. No elimines la imagen original.',`docker save -o /root/alpine.tar ${alpine}\nls -lh /root/alpine.tar`,`test -s /root/alpine.tar && id=$(docker image inspect -f '{{.Id}}' ${alpine} | cut -d: -f2) && manifest=$(tar -xOf /root/alpine.tar manifest.json) && printf '%s' "$manifest" | grep -Fq '"alpine:3.23"' && config=$(printf '%s' "$manifest" | sed -n 's/.*"Config"[[:space:]]*:[[:space:]]*"\\([^"]*\\)".*/\\1/p') && test -n "$config" && test "$(tar -xOf /root/alpine.tar "$config" | sha256sum | cut -d ' ' -f1)" = "$id"`);
add('cp-i','Crea /root/para-docker.txt con Archivo. Crea copia-simple desde Alpine y copia el archivo a /tmp/dato dentro de ese contenedor, sin montajes.',`echo Archivo > /root/para-docker.txt\ndocker run -d --name copia-simple ${alpine} sleep 3600\ndocker cp /root/para-docker.txt copia-simple:/tmp/dato\ndocker exec copia-simple cat /tmp/dato`,active('copia-simple')+' && test "$(docker exec copia-simple cat /tmp/dato)" = Archivo');
add('red-i','Crea una red bridge llamada primera-red y conecta a ella un contenedor activo red-simple con Alpine y sleep 3600.',`docker network create primera-red\ndocker run -d --name red-simple --network primera-red ${alpine} sleep 3600\ndocker network inspect primera-red`,[
 ['El contenedor red-simple debe estar en ejecución.',active('red-simple')],
 ['red-simple debe estar conectado a primera-red.',`docker network inspect -f '{{range .Containers}}{{.Name}}{{println}}{{end}}' primera-red | grep -Fxq red-simple`],
]);
add('compose-i','Crea /root/compose-inicio/compose.yaml con un servicio web basado en Nginx. Despliega el proyecto inicio sin publicar puertos todavía.',`mkdir -p /root/compose-inicio\ncat > /root/compose-inicio/compose.yaml <<'EOF'\nservices:\n  web:\n    image: ${nginx}\nEOF\ncd /root/compose-inicio\ndocker compose -p inicio up -d\ndocker compose -p inicio ps`,`test "$(docker ps -q --filter label=com.docker.compose.project=inicio --filter label=com.docker.compose.service=web | wc -l)" = 1`);
add('registro-i','Deja activo registro-inicio con s2ktux/registry-lab:2. Publica su puerto 5000 en el 5001 de Linux; no necesitas registrarte en Docker Hub.', 'docker run -d --name registro-inicio -p 5001:5000 s2ktux/registry-lab:2\ncurl --retry 5 --retry-all-errors http://localhost:5001/v2/',[
 ['El contenedor registro-inicio debe estar en ejecución.',active('registro-inicio')],
 ['El registro no responde en el puerto 5001 de la máquina.','curl -fsS --max-time 5 http://localhost:5001/v2/ >/dev/null'],
]);
add('cpu-i','Deja activo cpu-simple desde Alpine, con sleep 3600 y un límite de 0,25 CPU.',`docker run -d --name cpu-simple --cpus 0.25 ${alpine} sleep 3600\ndocker inspect cpu-simple`,active('cpu-simple')+` && test "$(docker inspect -f '{{.HostConfig.NanoCpus}}' cpu-simple)" = 250000000`);
add('multistage-i','En /root/etapas crea una imagen dos-etapas:1. La primera etapa se llamará build y creará /mensaje con Hola etapas. La segunda, también basada en Alpine, copiará ese archivo desde build. Conserva etapas-prueba mostrando ese texto.',`mkdir -p /root/etapas\ncat > /root/etapas/Dockerfile <<'EOF'\nFROM ${alpine} AS build\nRUN echo "Hola etapas" > /mensaje\nFROM ${alpine}\nCOPY --from=build /mensaje /mensaje\nCMD ["cat", "/mensaje"]\nEOF\ndocker build -t dos-etapas:1 /root/etapas\ndocker run --name etapas-prueba dos-etapas:1`,`test "$(docker logs etapas-prueba)" = "Hola etapas" && test "$(grep -ic '^FROM ' /root/etapas/Dockerfile)" = 2 && grep -q 'COPY --from=build' /root/etapas/Dockerfile`);
add('usuario-i','Deja activo sin-root desde Alpine con sleep 3600, ejecutando como UID 1000.',`docker run -d --name sin-root --user 1000 ${alpine} sleep 3600\ndocker exec sin-root id`,active('sin-root')+' && test "$(docker exec sin-root id -u)" = 1000');
add('salud-i','Deja activo salud-inicio con Nginx y un healthcheck HTTP sobre /. Debe llegar al estado healthy.',`docker run -d --name salud-inicio --health-cmd='wget -qO- -T 2 http://127.0.0.1/ >/dev/null' --health-interval=5s --health-timeout=3s --health-retries=2 ${nginx}\n# Espera unos segundos y consulta:\ndocker inspect -f '{{.State.Health.Status}}' salud-inicio`,[
 ['El contenedor salud-inicio debe estar en ejecución.',active('salud-inicio')],
 ['La comprobación de salud de salud-inicio aún no indica healthy.',`test "$(docker inspect -f '{{.State.Health.Status}}' salud-inicio)" = healthy`],
]);
const pairs=[
 [1,'Imágenes y etiquetas','alpine','imagen-etiqueta'],[1,'Ejecutar contenedores','primer','dos-contenedores'],[1,'Ciclo de vida','ciclo','ciclo-limpieza'],[1,'Logs y salida','logs-i','tarea-logs'],[1,'Inspección','inspect-i','diagnostico'],[1,'Publicar una aplicación','web','build-run'],[1,'Dockerfile','build','arg-i'],[1,'CMD y ENTRYPOINT','cmd-i','cmd-entrypoint'],[1,'Variables de entorno','env-i','entorno'],[1,'ARG y ENV','arg-i','arg-env'],
 [2,'Consultar y exportar imágenes','image-details-i','exportar'],[2,'Guardar y cargar','save-i','load'],[2,'Conservar cambios en una imagen','commit-i','commit'],[2,'Volúmenes','inicio-volumen','volumen'],[2,'Persistencia','volumen','recrear'],[2,'Bind mounts','bind','sololectura'],[2,'Copiar archivos','cp-i','copiar'],[2,'Redes','red-i','red'],[2,'Cambiar de red','red-i','mover-red'],[2,'Registro local','registro-i','registro'],[2,'Compose','compose-i','compose'],[2,'Operar Compose','compose-i','compose-scale'],[2,'Construir con Compose','build','compose-build'],
 [3,'Memoria','inicio-memoria','limites'],[3,'CPU','cpu-i','actualizar-limites'],[3,'Multi-stage','multistage-i','multistage'],[3,'Usuario y contexto de construcción','usuario-i','imagen-segura'],[3,'Healthcheck','salud-i','salud'],
];
export function buildDockerBank(base){
 const all=new Map([...base,...newTasks].map(task=>[task.id,task])),result=[];
 for(const [number,topic,first,second]of pairs)for(const [stage,id]of [['I',first],['II',second]]){
  const source=all.get(id);if(!source)throw Error('Falta la práctica Docker '+id);
  const duplicate=result.some(task=>task.sourceId===id);
  const task={...source,id:duplicate?'docker-'+number+'-'+id+'-'+stage:id,sourceId:id,class:number,topic,stage,title:topic+' · '+stage,order:result.length};
  if(['logs-i','env-i','red-i','registro-i','salud-i'].includes(id))task.checkFeedback=[null,{dependsOn:0}];
  if(id==='dos-contenedores')task.checkFeedback=[null,null,{dependsOn:[0,1]}];
  result.push(task);
 }
 return result;
}
export const DOCKER_OBJECTIVE_PAIRS=Object.freeze(pairs);
export const DOCKER_NEW_TASKS=Object.freeze(newTasks);
