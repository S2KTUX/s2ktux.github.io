import { defaultDockerImageCommand, dockerRegistryMetadata, DOCKER_REGISTRY_CATALOG, parseDockerImageReference } from './terminal-docker-state.js';
import { createFile, normalizeVirtualPath, resolveVirtualNode, resolveVirtualParent } from './terminal-virtual-fs.js';
import {dockerImageFiles} from './terminal-docker-http.js';

const copy=value=>structuredClone(value);
const randomId=()=>Math.random().toString(16).slice(2,14).padEnd(12,'0');
const defaultNetworks=()=>[
  {id:randomId(),name:'bridge',driver:'bridge',scope:'local',subnet:'172.17.0.0/16',gateway:'172.17.0.1',nextIp:2},
  {id:randomId(),name:'host',driver:'host',scope:'local',subnet:'',gateway:'',nextIp:0},
  {id:randomId(),name:'none',driver:'null',scope:'local',subnet:'',gateway:'',nextIp:0}
];

export function repairDockerState(value={}){
  const state=value;
  state.images=Array.isArray(state.images)?state.images:[];
  state.containers=Array.isArray(state.containers)?state.containers:[];
  state.networks=Array.isArray(state.networks)&&state.networks.length?state.networks:defaultNetworks();
  state.volumes=Array.isArray(state.volumes)?state.volumes:[];
  state.composeProjects=state.composeProjects&&typeof state.composeProjects==='object'?state.composeProjects:{};
  state.timeline=Array.isArray(state.timeline)?state.timeline:[];
  state.services=state.services||{docker:{active:true,enabled:true},containerd:{active:true,enabled:true}};
  state.fs=state.fs||{};state.cwd=Array.isArray(state.cwd)?state.cwd:['root'];state.currentUser=state.currentUser||'root';
  state.env=state.env||{};return state;
}

const makeContext=(state,payload)=>{
  const outputs=[],effects=[];let status=0;
  const emit=(fd,text,color='')=>{outputs.push({fd,text:String(text??''),color});if(fd===2&&status===0)status=1;};
  const out=(text,color)=>emit(1,text,color),outMany=(lines,color)=>(lines||[]).forEach(line=>out(line,color));
  const err=(text,code=1)=>{status=code;emit(2,text,'#ef8a7a');},ok=text=>out(text,'#8fa876');
  const findContainer=ref=>state.containers.find(item=>item.name===ref||item.id.startsWith(ref||'~'));
  const findNetwork=ref=>state.networks.find(item=>item.name===ref||item.id.startsWith(ref||'~'));
  const event=(type,data={})=>state.timeline.push({ts:Date.now(),source:'docker',type,data});
  const attach=(container,network)=>{container.networks=container.networks||{};if(container.networks[network.name])return false;const base=(network.subnet||'172.17.0.0/16').split('/')[0].split('.').slice(0,3).join('.');container.networks[network.name]={ip:network.subnet?base+'.'+Math.max(2,network.nextIp||2):''};network.nextIp=Math.max(2,network.nextIp||2)+1;container.net=network.name;return true;};
  const start=container=>{container.running=true;container.paused=false;container.status='running';container.exitCode=0;container.startedAt=Date.now();event('start',{id:container.id,name:container.name});};
  const stop=(container,code=0,reason='exited')=>{container.running=false;container.paused=false;container.status=reason;container.exitCode=code;container.finishedAt=Date.now();event('die',{id:container.id,name:container.name,exitCode:code});};
  const norm=value=>normalizeVirtualPath(value,state.cwd,['root']);
  const getNode=value=>resolveVirtualNode(state.fs,Array.isArray(value)?value:norm(value));
  const getParent=value=>resolveVirtualParent(state.fs,Array.isArray(value)?value:norm(value));
  const missingValue=(args,flags)=>{for(const flag of flags){const index=args.indexOf(flag);if(index!==-1&&(!args[index+1]||args[index+1].startsWith('-')))return flag;if(args.includes(flag+'='))return flag;}return'';};
  const operands=(args,valueFlags=new Set())=>{const result=[];for(let index=1;index<args.length;index+=1){if(valueFlags.has(args[index])){index+=1;continue;}if(!args[index].startsWith('-'))result.push(args[index]);}return result;};
  const pull=reference=>{const parsed=parseDockerImageReference(reference),metadata=dockerRegistryMetadata(parsed.repo);if(!metadata){err('Error response from daemon: pull access denied for '+parsed.repo+', repository does not exist or may require docker login');return null;}let image=state.images.find(item=>item.repo===parsed.repo&&item.tag===parsed.tag);const digest='sha256:'+metadata.layers.join('').padEnd(64,'0').slice(0,64),lines=[parsed.tag+': Pulling from library/'+parsed.repo];if(image)lines.push('Digest: '+digest,'Status: Image is up to date for '+parsed.repo+':'+parsed.tag);else{metadata.layers.forEach(layer=>lines.push(layer+': Pulling fs layer'));metadata.layers.forEach((layer,index)=>lines.push(layer+': Downloading  [===============>                                   ]  '+(index+1)+'.8MB/'+['3.42MB','28.6MB','62.1MB','14.8MB'][index%4],layer+': Download complete',layer+': Extracting   [==================================>                ]',layer+': Pull complete'));lines.push('Digest: '+digest,'Status: Downloaded newer image for '+parsed.repo+':'+parsed.tag);image={repo:parsed.repo,tag:parsed.tag,id:digest.slice(7,19),size:metadata.size,layers:metadata.layers.map((layer,index)=>({instruction:index?'COPY layer '+layer:'FROM '+parsed.repo+':'+parsed.tag,size:index?((index+1)*8)+'MB':'0B'})),fs:{}};state.images.push(image);}effects.push({type:'sequence',lines,delay:35});event('pull',{image:parsed.repo+':'+parsed.tag});return image;};
  return {state,payload,outputs,effects,out,outMany,err,ok,findContainer,findNetwork,event,attach,start,stop,norm,getNode,getParent,missingValue,operands,pull,get status(){return status;}};
};

const age=at=>{const seconds=Math.max(0,Math.floor((Date.now()-(at||Date.now()))/1000));if(seconds<1)return'Less than a second';if(seconds<60)return seconds+' second'+(seconds===1?'':'s');const minutes=Math.floor(seconds/60);return minutes+' minute'+(minutes===1?'':'s');};
const publishedPorts=value=>String(value||'').split(/\s*,\s*/).filter(Boolean).map(port=>{const match=port.match(/^(?:(\d+\.\d+\.\d+\.\d+):)?(\d+):(\d+)(?:\/(tcp|udp))?$/);return match?(match[1]||'0.0.0.0')+':'+match[2]+'->'+match[3]+'/'+(match[4]||'tcp'):port;}).join(', ');
const containerStatus=container=>container.paused?'Up '+age(container.startedAt)+' (Paused)':container.running?'Up '+age(container.startedAt):'Exited ('+(container.exitCode||0)+') '+age(container.finishedAt)+' ago';

export async function executeDockerCommand(input,payload={}){
  const state=repairDockerState(input),ctx=makeContext(state,payload),{out,outMany,err,ok,findContainer,findNetwork,event,attach,start,stop,norm,getNode,getParent,missingValue,operands,pull,effects}=ctx;
  const name=payload.name,args=payload.args||[],command=payload.cmd||[name,...args].join(' ');
  if(!['docker','docker-compose'].includes(name))throw new Error('Comando Docker no soportado: '+name);
  let tokens=name==='docker-compose'?['compose',...args]:args,sub=tokens[0];
  if(sub==='image'&&['inspect','save','load','tag','pull'].includes(tokens[1])){tokens=tokens.slice(1);sub=tokens[0];}
  if(!(state.services.docker&&state.services.docker.active)&&!['version','--version','help','--help'].includes(sub)){err('Cannot connect to the Docker daemon at unix:///var/run/docker.sock. Is the docker daemon running?');return result();}
  if(!sub||sub==='help'||sub==='--help')outMany(['Uso:  docker [OPCIONES] COMANDO','','Gestión de contenedores e imágenes.','','Comandos comunes:','  run       Crea y arranca un contenedor desde una imagen','  ps        Lista contenedores (-a incluye los parados)','  images    Lista imágenes locales','  pull      Descarga una imagen de un registro','  build     Construye una imagen desde un Dockerfile','  exec      Ejecuta un comando dentro de un contenedor','  logs      Muestra los logs de un contenedor','  compose   Define y ejecuta apps multi-contenedor']);
  else if(sub==='ps'){out('CONTAINER ID   IMAGE           COMMAND                  STATUS                         PORTS                                      NAMES');const rows=tokens.includes('-a')||tokens.includes('--all')?state.containers:state.containers.filter(item=>item.running);rows.forEach(item=>out(item.id+'   '+item.image.padEnd(15)+' "'+(item.cmd||'/bin/sh').slice(0,22).padEnd(22)+'"  '+containerStatus(item).padEnd(31)+' '+publishedPorts(item.ports).padEnd(42)+' '+item.name));}
  else if(sub==='images'||sub==='image'&&tokens[1]==='ls'){out('REPOSITORY                              TAG       IMAGE ID       SIZE');state.images.forEach(item=>out(item.repo.padEnd(39)+' '+item.tag.padEnd(9)+' '+item.id+'   '+item.size));}
  else if(sub==='search'){const query=(tokens[1]||'').toLowerCase();if(!query)err('"docker search" requires exactly 1 argument.');else{out('NAME'.padEnd(34)+'DESCRIPTION'.padEnd(48)+'STARS     OFFICIAL');DOCKER_REGISTRY_CATALOG.filter(item=>item.name.toLowerCase().includes(query)||item.description.toLowerCase().includes(query)).slice(0,25).forEach(item=>out(item.name.padEnd(34)+item.description.slice(0,47).padEnd(48)+item.stars.padEnd(10)+(item.official?'[OK]':'')));}}
  else if(sub==='pull'){const reference=operands(tokens).pop();if(!reference)err('"docker pull" requires exactly 1 argument.');else pull(reference);}
  else if(sub==='run'){
    const valueFlags=['--name','-p','--publish','-v','--volume','--mount','-e','--env','--restart','-m','--memory','--memory-reservation','--memory-swap','--cpus','--network','--net','-w','--workdir','-u','--user','--health-cmd','--health-interval','--health-timeout','--health-retries'],missing=missingValue(tokens,valueFlags);
    if(missing)err('flag needs an argument: '+missing);else{
      const values=(...flags)=>{const result=[];for(let index=1;index<tokens.length;index+=1){const flag=flags.find(item=>tokens[index]===item||tokens[index].startsWith(item+'='));if(flag)result.push(tokens[index]===flag?tokens[++index]:tokens[index].slice(flag.length+1));}return result;},value=(...flags)=>values(...flags)[0]||'',flags=new Set(valueFlags);let reference='',inside=[];
      for(let index=1;index<tokens.length;index+=1){if(tokens[index].startsWith('-')){if(flags.has(tokens[index]))index+=1;continue;}reference=tokens[index];inside=tokens.slice(index+1);break;}
      if(!reference)err('docker: "docker run" requires at least 1 argument');else{const parsed=parseDockerImageReference(reference);let image=state.images.find(item=>item.repo===parsed.repo&&item.tag===parsed.tag);if(!image){out("Unable to find image '"+reference+"' locally");image=pull(reference);}if(image){const containerName=value('--name')||parsed.repo.replace(/[^a-z0-9]/gi,'_')+'_'+randomId().slice(0,4);if(state.containers.some(item=>item.name===containerName))err('docker: Error response from daemon: Conflict. The container name "/'+containerName+'" is already in use.');else{const network=findNetwork(value('--network','--net')||'bridge');if(!network)err('docker: Error response from daemon: network '+value('--network','--net')+' not found');else{const mounts=[];for(const spec of values('-v','--volume')){const parts=spec.split(':'),type=parts[0].startsWith('/')||parts[0].startsWith('.')?'bind':'volume';mounts.push({type,source:parts[0],target:parts[1]||'',readOnly:parts[2]==='ro'});if(type==='volume'&&!state.volumes.some(item=>item.name===parts[0]))state.volumes.push({name:parts[0],driver:'local',data:{},createdAt:Date.now()});}const container={id:randomId(),image:reference,cmd:inside.join(' ')||defaultDockerImageCommand(parsed.repo),running:true,paused:false,status:'running',exitCode:0,name:containerName,ports:values('-p','--publish').join(', '),user:value('-u','--user'),env:runEnvironment(values('-e','--env'),state.env),restart:value('--restart')||'no',mem:value('-m','--memory'),memorySwap:value('--memory-swap'),cpus:value('--cpus'),net:network.name,networks:{},mounts,fs:{...dockerImageFiles(reference),...(image.fs||{}),'/etc/hostname':containerName},createdAt:Date.now(),startedAt:Date.now()};attach(container,network);state.containers.push(container);event('create',{id:container.id,name:containerName,image:reference});event('start',{id:container.id,name:containerName});if(parsed.repo==='hello-world'){out('');out('Hello from Docker!','#8fa876');out('This message shows that your installation appears to be working correctly.');stop(container);}else if(inside[0]==='echo'&&['alpine','busybox'].includes(parsed.repo)){
        container.logs=inside.slice(1).join(' ');
        stop(container);
        if(tokens.includes('-d')||tokens.includes('--detach'))out(container.id);
        else out(container.logs);
        if(tokens.includes('--rm'))state.containers.splice(state.containers.indexOf(container),1);
      }else if(tokens.includes('-d')||tokens.includes('--detach'))out(container.id);else if((tokens.includes('-it')||tokens.includes('-i')&&tokens.includes('-t'))&&(!inside.length||['sh','bash','/bin/sh','/bin/bash'].includes(inside[0])))effects.push({type:'container-shell',name:containerName,image:reference,kind:'docker'});else{if(inside.length)out(inside.join(' '));stop(container);if(tokens.includes('--rm'))state.containers.splice(state.containers.indexOf(container),1);}}}}}}
    }
  if(!['help','--help','ps','images','image','search','pull','run'].includes(sub))await executeSecondary(ctx,tokens,sub,command);
  return result();
  function result(){return {state:copy(state),outputs:ctx.outputs,effects,status:ctx.status};}
}

function runEnvironment(values,env){
  const entries=[];
  for(const spec of values){
    const i=spec.indexOf('=');
    if(i>0)entries.push([spec.slice(0,i),spec.slice(i+1)]);
    else if(i<0&&Object.hasOwn(env,spec))entries.push([spec,env[spec]]);
  }
  return Object.fromEntries(entries);
}

function updateLimits(ctx,tokens){
  const options={'--memory':'mem','-m':'mem','--memory-swap':'memorySwap','--cpus':'cpus','--restart':'restart'};
  const changes={},refs=[];
  for(let i=1;i<tokens.length;i++){
    const token=tokens[i];
    if(!token.startsWith('-')){refs.push(token);continue;}
    const [option,inline,...extra]=token.split('=');
    if(extra.length)return ctx.err('Invalid value for '+option);
    const key=options[option];
    if(!key)return ctx.err('unknown flag: '+option);
    const value=inline??tokens[++i];
    const valid=key==='restart'?/^(no|always|unless-stopped|on-failure(:[0-9]+)?)$/.test(value):
      key==='cpus'?/^(?:\d+|\d*\.\d+)$/.test(value)&&Number(value)>0:
      /^\d+[kmgt]?b?$/i.test(value)||(key==='memorySwap'&&value==='-1');
    if(!valid)return ctx.err('Invalid value for '+option);
    changes[key]=value;
  }
  if(!refs.length||!Object.keys(changes).length)return ctx.err('docker update: se necesita una opción y un contenedor');
  for(const ref of refs){
    const container=ctx.findContainer(ref);
    if(!container){ctx.err('Error: No such container: '+ref);continue;}
    Object.assign(container,changes);
    ctx.out(container.name);
  }
}

function memoryBytes(spec){
  const match=String(spec||'0').match(/^(\d+)([kmgt]?)b?$/i);
  return match ? Number(match[1])*1024**['','k','m','g','t'].indexOf(match[2].toLowerCase()) : Number(spec);
}

function inspectLimits(tokens,container,out){
  const flag=tokens.findIndex(t=>t==='-f'||t==='--format');
  if(flag<0)return false;
  const fields={'.Id':container.id,'.HostConfig.Memory':memoryBytes(container.mem),
    '.HostConfig.MemorySwap':memoryBytes(container.memorySwap),'.HostConfig.NanoCpus':Math.round(Number(container.cpus||0)*1e9)};
  const format=tokens[flag+1];
  if(!format || format.replace(/{{\s*\.[.a-zA-Z]+\s*}}/g,'').trim())return false;
  let supported=true;
  const text=format.replace(/{{\s*(\.[.a-zA-Z]+)\s*}}/g,(_,key)=>{
    if(!Object.hasOwn(fields,key))supported=false;
    return fields[key];
  });
  if(supported)out(text);
  return supported;
}

async function executeSecondary(ctx,tokens,sub){
  const {state,out,outMany,err,ok,findContainer,findNetwork,event,attach,start,stop,norm,getNode,getParent,missingValue,operands,effects}=ctx;
  if(sub==='update')return updateLimits(ctx,tokens);
  if(sub==='create'){const index=tokens.indexOf('--name'),reference=operands(tokens,new Set(['--name'])).pop()||'image',name=index<0?'cont_'+randomId().slice(0,4):tokens[index+1],container={id:randomId(),image:reference,cmd:'/bin/sh',running:false,paused:false,status:'created',exitCode:0,name,ports:'',networks:{},mounts:[],fs:{'/etc/hostname':name},createdAt:Date.now()};attach(container,findNetwork('bridge'));state.containers.push(container);out(container.id);return;}
  if(['start','stop','restart','pause','unpause','kill','wait'].includes(sub)){const missing=missingValue(tokens,['-t','--time','-s','--signal']);if(missing){err('flag needs an argument: '+missing);return;}const reference=operands(tokens,new Set(['-t','--time','-s','--signal'])).pop();if(!reference){err('docker: "docker '+sub+'" requires at least 1 argument');return;}const container=findContainer(reference);if(!container){err('Error: No such container: '+reference);return;}if(sub==='wait')out(String(container.exitCode||0));else{if(sub==='start'||sub==='restart')start(container);else if(sub==='pause'){if(!container.running){err('Error response from daemon: container '+reference+' is not running');return;}container.paused=true;container.status='paused';}else if(sub==='unpause'){container.paused=false;start(container);}else stop(container,sub==='kill'?137:0,sub==='kill'?'killed':'exited');out(reference);}return;}
  if(sub==='rm'){const reference=operands(tokens).pop(),container=findContainer(reference);if(!reference)err('docker: "docker rm" requires at least 1 argument');else if(!container)err('Error: No such container: '+reference);else if(container.running&&!tokens.includes('-f'))err('Error response from daemon: cannot remove a running container '+reference+' — detenlo o usa -f');else{state.containers.splice(state.containers.indexOf(container),1);out(reference);}return;}
  if(sub==='logs'){const missing=missingValue(tokens,['--tail','--since','--until']);if(missing){err('flag needs an argument: '+missing);return;}const reference=operands(tokens,new Set(['--tail','--since','--until'])).pop(),container=findContainer(reference);if(!reference)err('docker: "docker logs" requires at least 1 argument');else if(!container)err('Error: No such container: '+reference);else if(typeof container.logs==='string')out(container.logs);else{out(new Date(container.startedAt||Date.now()).toISOString()+' [notice] container '+container.name+' started');out(new Date().toISOString()+' [info] '+container.image.split(':')[0]+' ready');if(tokens.includes('-f')||tokens.includes('--follow'))effects.push({type:'follow',name:container.name});}return;}
  if(sub==='exec'||sub==='attach'){const nonOptions=tokens.filter(item=>!item.startsWith('-'));if(sub==='attach'&&nonOptions.length<2){err('docker: "docker attach" requires at least 1 argument');return;}if(sub==='exec'&&nonOptions.length<3){err('docker: "docker exec" requires at least 2 arguments');return;}const reference=nonOptions[1],container=findContainer(reference);if(!container)err('Error response from daemon: No such container: '+(reference||''));else if(!container.running)err('Error response from daemon: container '+reference+' is not running');else{const index=tokens.indexOf(reference),inside=tokens.slice(index+1);if(sub==='attach'||['sh','bash','/bin/sh','/bin/bash'].includes(inside[0]))effects.push({type:'container-shell',name:container.name,image:container.image,kind:'docker'});else effects.push({type:'container-command',container:container.name,args:inside});}return;}
  if(sub==='inspect'){const missing=missingValue(tokens,['-f','--format','--type']);if(missing){err('flag needs an argument: '+missing);return;}const reference=operands(tokens,new Set(['-f','--format','--type'])).pop(),container=findContainer(reference);if(!reference)err('docker: "docker inspect" requires at least 1 argument');else if(container&&inspectLimits(tokens,container,out))return;else if(container)out(JSON.stringify([{Id:container.id,Image:container.image,State:{Status:container.running?'running':container.status||'exited',Running:container.running,Paused:!!container.paused,ExitCode:container.exitCode||0},HostConfig:{Memory:container.mem||'0',NanoCpus:container.cpus||'0',NetworkMode:container.net||'bridge'},NetworkSettings:{Networks:container.networks||{}},Mounts:container.mounts||[],Name:'/'.concat(container.name)}],null,2));else{const image=state.images.find(item=>item.id.startsWith(reference)||(item.repo+':'+item.tag)===reference||item.repo===reference&&item.tag==='latest');image?out(JSON.stringify([{Id:'sha256:'+image.id,RepoTags:[image.repo+':'+image.tag],Size:image.size}],null,2)):err('Error: No such object: '+reference);}return;}
  if(sub==='top'){outMany(['UID    PID   PPID   C   STIME   TTY   TIME    CMD','root   1     0      0   10:00   ?     0:00    /bin/sh']);return;}
  if(sub==='stats'){const lines=['CONTAINER   CPU %   MEM USAGE / LIMIT     MEM %   NET I/O       BLOCK I/O'];state.containers.filter(item=>item.running).forEach(item=>lines.push(item.name.slice(0,11).padEnd(11)+' 0.42%   32MiB / '+(item.mem||'512MiB')+'   6.2%   1.2kB / 800B   0B / 0B'));tokens.includes('--no-stream')?outMany(lines):effects.push({type:'pager',label:'docker stats',lines});return;}
  if(sub==='build'){const tagIndex=tokens.indexOf('-t'),tag=tagIndex<0?'imagen:latest':tokens[tagIndex+1],fileIndex=tokens.indexOf('-f'),context=tokens.at(-1)&&!tokens.at(-1).startsWith('-')&&tokens.length-1!==tagIndex+1&&tokens.length-1!==fileIndex+1?tokens.at(-1):'.',path=fileIndex<0?(context==='.'?'Dockerfile':'/'+norm(context).concat('Dockerfile').join('/')):tokens[fileIndex+1],node=getNode(path);if(!node||node.type!=='file'){err('ERROR: failed to solve: failed to read dockerfile: open '+path+': no such file or directory');return;}const instructions=node.content.split('\n').map(line=>line.trim()).filter(line=>line&&!line.startsWith('#'));if(!instructions.length||!/^FROM\s+/i.test(instructions[0])){err('ERROR: failed to solve: no build stage in current context');return;}instructions.forEach((line,index)=>{out('#'+(index+1)+' ['+(index?'stage-0':'internal')+'] '+line);out('#'+(index+1)+' DONE '+(0.1+index*.1).toFixed(1)+'s');});const reference=parseDockerImageReference(tag),image={repo:reference.repo,tag:reference.tag,id:randomId(),size:(70+instructions.length*6)+'MB',layers:instructions.map((instruction,index)=>({instruction,size:index?index*7+'MB':'0B'})),buildKey:instructions.join('\n'),fs:{}};const old=state.images.findIndex(item=>item.repo===reference.repo&&item.tag===reference.tag);old<0?state.images.push(image):state.images.splice(old,1,image);out('=> exporting to image');out('=> => naming to docker.io/library/'+reference.repo+':'+reference.tag);ok('Successfully tagged '+reference.repo+':'+reference.tag);return;}
  if(sub==='tag'){const source=parseDockerImageReference(tokens[1]),target=parseDockerImageReference(tokens[2]),image=state.images.find(item=>item.repo===source.repo&&item.tag===source.tag);if(!tokens[1]||!tokens[2])err('"docker tag" requires exactly 2 arguments.');else if(!image)err('Error response from daemon: No such image: '+tokens[1]);else{const old=state.images.findIndex(item=>item.repo===target.repo&&item.tag===target.tag),tagged={...image,repo:target.repo,tag:target.tag};old<0?state.images.push(tagged):state.images.splice(old,1,tagged);}return;}
  if(sub==='commit'){const reference=parseDockerImageReference(tokens.at(-1)||'nueva-imagen');state.images.push({repo:reference.repo,tag:reference.tag,id:randomId(),size:'96MB'});out('sha256:'+randomId());return;}
  if(sub==='push'){const reference=tokens.at(-1)||'usuario/imagen';out('The push refers to repository [docker.io/'+(reference.includes('/')?'':'library/')+reference.split(':')[0]+']');outMany(['a1b2c3d4e5f6: Pushed','d4e5f67890ab: Pushed',(reference.split(':')[1]||'latest')+': digest: sha256:'+randomId()+' size: 1573']);return;}
  if(sub==='save'){const index=tokens.indexOf('-o'),path=index<0?'':tokens[index+1],reference=tokens.filter((item,itemIndex)=>!item.startsWith('-')&&item!=='save'&&itemIndex!==index+1).pop(),parsed=parseDockerImageReference(reference),image=state.images.find(item=>item.repo===parsed.repo&&item.tag===parsed.tag);if(!path)err('docker save: flag needs an argument: -o');else if(!image)err('Error response from daemon: reference does not exist');else{const segments=norm(path),parent=getParent(segments);if(!parent||parent.type!=='dir')err('open '+path+': no such file or directory');else parent.children[segments.at(-1)]=createFile(JSON.stringify({format:'s2ktux-docker-image',image}),{owner:state.currentUser,group:state.currentUser});}return;}
  if(sub==='load'){const index=tokens.indexOf('-i'),path=index<0?'':tokens[index+1],node=getNode(path);if(!node||node.type!=='file')err('open '+path+': no such file or directory');else try{const bundle=JSON.parse(node.content);if(bundle.format!=='s2ktux-docker-image'||!bundle.image)throw new Error();const old=state.images.findIndex(item=>item.repo===bundle.image.repo&&item.tag===bundle.image.tag);old<0?state.images.push(bundle.image):state.images.splice(old,1,bundle.image);out('Loaded image: '+bundle.image.repo+':'+bundle.image.tag);}catch{err('Error processing tar file: invalid tar header');}return;}
  if(sub==='history'){const reference=parseDockerImageReference(operands(tokens).pop()),image=state.images.find(item=>item.repo===reference.repo&&item.tag===reference.tag);out('IMAGE          CREATED        CREATED BY                                      SIZE');(image?.layers||[]).slice().reverse().forEach((layer,index)=>out((index?'<missing>':image.id).padEnd(14)+' 1 minute ago   '+layer.instruction.slice(0,47).padEnd(47)+' '+layer.size));return;}
  if(sub==='rmi'||sub==='image'&&tokens[1]==='rm'){const raw=sub==='image'?tokens[2]:tokens.at(-1),reference=parseDockerImageReference(raw),index=state.images.findIndex(item=>item.repo===reference.repo&&item.tag===reference.tag||item.id.startsWith(raw||'~'));if(index<0)err('Error: No such image: '+raw);else if(state.containers.some(container=>parseDockerImageReference(container.image).repo===state.images[index].repo))err('Error response from daemon: conflict: unable to remove repository reference '+raw);else{const image=state.images.splice(index,1)[0];out('Untagged: '+image.repo+':'+image.tag);}return;}
  if(sub==='port'){const container=findContainer(tokens[1]);container?out(publishedPorts(container.ports)):err('Error: No such container: '+(tokens[1]||''));return;}
  if(sub==='rename'){const container=findContainer(tokens[1]);container?container.name=tokens[2]:err('Error: No such container: '+(tokens[1]||''));return;}
  if(sub==='network'){executeNetwork(ctx,tokens);return;}
  if(sub==='volume'){executeVolume(ctx,tokens);return;}
  if(sub==='compose'){executeCompose(ctx,tokens.slice(1));return;}
  if(sub==='container'&&tokens[1]==='prune'||sub==='system'&&tokens[1]==='prune'){const count=state.containers.filter(item=>!item.running).length;state.containers=state.containers.filter(item=>item.running);ok('Total reclaimed space: '+count*12+'MB');return;}
  if(sub==='system'&&tokens[1]==='df'){outMany(['TYPE            TOTAL     ACTIVE    SIZE      RECLAIMABLE','Images          '+state.images.length+'         '+state.images.length+'         420MB     120MB (28%)','Containers      '+state.containers.length+'         '+state.containers.filter(item=>item.running).length+'         12MB      6MB (50%)']);return;}
  if(sub==='events'){state.timeline.filter(item=>item.source==='docker').slice(-30).forEach(item=>out(new Date(item.ts).toISOString()+' container '+item.type+' '+(item.data.id||'')+' (name='+(item.data.name||'')+')'));return;}
  if(sub==='login'||sub==='logout'){ok(sub==='login'?'Login Succeeded':'Removing login credentials for docker.io');return;}
  if(sub==='version'||sub==='--version'){outMany(['Docker version '+(ctx.payload.system?.DOCKER_VERSION||'29.7.2')+', build rocky-lab','Server: Docker Engine - Community',' Engine: Version: '+(ctx.payload.system?.DOCKER_VERSION||'29.7.2')+' · API version: 1.53 · Storage Driver: overlay2']);return;}
  if(sub==='info'){outMany(['Client: Docker',' Version: '+(ctx.payload.system?.DOCKER_VERSION||'29.7.2'),'Server:',' Containers: '+state.containers.length,'  Running: '+state.containers.filter(item=>item.running).length,'  Stopped: '+state.containers.filter(item=>!item.running).length,' Images: '+state.images.length,' Storage Driver: overlay2']);return;}
  err("docker: '"+sub+"' no es un comando de docker. Prueba 'docker --help'.");
}

function executeNetwork(ctx,tokens){
  const {state,out,err,ok,findNetwork,findContainer,attach}=ctx,operation=tokens[1],reference=tokens[2];
  if(operation==='ls'){out('NETWORK ID     NAME      DRIVER    SCOPE');state.networks.forEach(item=>out(item.id+'   '+item.name.padEnd(9)+' '+item.driver.padEnd(9)+' '+item.scope));return;}
  if(operation==='create'){const name=tokens.at(-1);if(findNetwork(name)){err('Error response from daemon: network with name '+name+' already exists');return;}const subnetIndex=tokens.indexOf('--subnet'),subnet=subnetIndex<0?'172.'+(18+state.networks.length)+'.0.0/16':tokens[subnetIndex+1],network={id:randomId(),name,driver:'bridge',scope:'local',subnet,gateway:subnet.split('/')[0].split('.').slice(0,3).join('.')+'.1',nextIp:2};state.networks.push(network);out(network.id);return;}
  if(operation==='inspect'){const network=findNetwork(reference);if(!network){err('Error: No such network: '+(reference||''));return;}const containers={};state.containers.forEach(container=>{const link=container.networks&&container.networks[network.name];if(link||container.net===network.name)containers[container.id]={Name:container.name,IPv4Address:(link?.ip||'')+(network.subnet?'/'+network.subnet.split('/')[1]:'')};});out(JSON.stringify([{Name:network.name,Id:network.id,Scope:network.scope,Driver:network.driver,IPAM:{Config:[{Subnet:network.subnet,Gateway:network.gateway}]},Containers:containers}],null,2));return;}
  if(operation==='connect'||operation==='disconnect'){const network=findNetwork(reference),container=findContainer(tokens[3]);if(!network||!container){err('Error response from daemon: network or container not found');return;}if(operation==='connect'){if(!attach(container,network))err('Error response from daemon: endpoint already exists');}else if(!container.networks?.[network.name])err('Error response from daemon: container is not connected');else delete container.networks[network.name];return;}
  if(operation==='rm'){const index=state.networks.findIndex(item=>item.name===reference||item.id.startsWith(reference||'~'));if(index<0){err('Error response from daemon: network '+reference+' not found');return;}if(index<3){err('Error response from daemon: '+reference+' is a pre-defined network and cannot be removed');return;}if(state.containers.some(container=>container.networks?.[state.networks[index].name])){err('Error response from daemon: network '+state.networks[index].name+' has active endpoints');return;}out(state.networks[index].name);state.networks.splice(index,1);return;}
  if(operation==='prune'){const used=new Set(state.containers.flatMap(container=>Object.keys(container.networks||{}))),before=state.networks.length;state.networks=state.networks.filter((item,index)=>index<3||used.has(item.name));ok('Deleted Networks: '+(before-state.networks.length));return;}
  out('docker network: usa ls | create | inspect | connect | disconnect | rm | prune');
}

function executeVolume(ctx,tokens){
  const {state,out,err,ok}=ctx,operation=tokens[1],reference=tokens[2],find=()=>state.volumes.find(item=>item.name===reference);
  if(operation==='ls'){out('DRIVER    VOLUME NAME');state.volumes.forEach(item=>out(item.driver.padEnd(10)+item.name));return;}
  if(operation==='create'){const name=reference||'volume_'+randomId().slice(0,6);if(!state.volumes.some(item=>item.name===name))state.volumes.push({name,driver:'local',data:{},createdAt:Date.now()});out(name);return;}
  if(operation==='inspect'){const volume=find();volume?out(JSON.stringify([{Driver:volume.driver,Mountpoint:'/var/lib/docker/volumes/'+volume.name+'/_data',Name:volume.name,Scope:'local'}],null,2)):err('Error: No such volume: '+(reference||''));return;}
  if(operation==='rm'){const index=state.volumes.findIndex(item=>item.name===reference);if(index<0){err('Error: No such volume: '+(reference||''));return;}if(state.containers.some(container=>(container.mounts||[]).some(mount=>mount.type==='volume'&&mount.source===reference))){err('Error response from daemon: remove '+reference+': volume is in use');return;}state.volumes.splice(index,1);out(reference);return;}
  if(operation==='prune'){const used=new Set(state.containers.flatMap(container=>(container.mounts||[]).filter(mount=>mount.type==='volume').map(mount=>mount.source))),before=state.volumes.length;state.volumes=state.volumes.filter(item=>used.has(item.name));ok('Total reclaimed space: '+(before-state.volumes.length)*16+'MB');return;}
  out('docker volume: usa ls | create | inspect | rm | prune');
}

function parseCompose(text){
  const result={services:{},volumes:[]};let section='',current='';
  for(const raw of text.split(/\r?\n/)){if(!raw.trim()||raw.trim().startsWith('#'))continue;const indent=(raw.match(/^\s*/)||[''])[0].length,line=raw.trim();if(indent===0&&line==='services:'){section='services';current='';continue;}if(indent===0&&line==='volumes:'){section='volumes';current='';continue;}if(section==='services'&&indent===2&&/^[\w.-]+:$/.test(line)){current=line.slice(0,-1);result.services[current]={image:current+':latest',ports:[],volumes:[]};continue;}if(section==='volumes'&&indent===2&&/^[\w.-]+:/.test(line)){result.volumes.push(line.split(':')[0]);continue;}if(section==='services'&&current){const service=result.services[current],property=line.match(/^(image|container_name|command):\s*["']?([^"']+?)["']?$/),item=line.match(/^[-]\s*["']?([^"']+)["']?$/);if(property)service[property[1]]=property[2];if(item&&/\d+:\d+/.test(item[1]))service.ports.push(item[1]);else if(item&&item[1].includes(':'))service.volumes.push(item[1]);}}
  return result;
}

function executeCompose(ctx,args){
  const {state,out,err,findNetwork,attach,norm,getNode}=ctx;let fileName='',projectName='app',index=0;
  for(;index<args.length;index+=1){if(args[index]==='-f'||args[index]==='--file'){fileName=args[++index]||'';continue;}if(args[index]==='-p'||args[index]==='--project-name'){projectName=args[++index]||'app';continue;}break;}
  const operation=args[index],rest=args.slice(index+1);if(!operation||operation==='--help'){out('Uso: docker compose [-f fichero] COMANDO');return;}
  const candidates=fileName?[fileName]:['compose.yaml','compose.yml','docker-compose.yaml','docker-compose.yml'];let node=null,path='';for(const candidate of candidates){const found=getNode(norm(candidate));if(found&&found.type==='file'){node=found;path=candidate;break;}}if(!node){err('no configuration file provided: not found');return;}
  const spec=parseCompose(node.content),entries=Object.entries(spec.services);if(!entries.length){err('validating '+path+': services must be a mapping');return;}const project=state.composeProjects[projectName]||(state.composeProjects[projectName]={running:false,services:[],volumes:[]}),containers=()=>state.containers.filter(item=>item.composeProject===projectName);
  if(operation==='config'){out(node.content);return;}
  if(operation==='up'){
    const scales={};
    for(let i=0;i<rest.length;i++){
      const raw=rest[i]==='--scale'?rest[++i]:rest[i].startsWith('--scale=')?rest[i].slice(8):null;
      if(raw!==null){
        const match=String(raw||'').match(/^([\w.-]+)=(\d+)$/);
        if(!match||!spec.services[match[1]]){err('invalid scale specification: '+raw);return;}
        scales[match[1]]=Number(match[2]);
      }
    }
    let network=findNetwork(projectName+'_default');
    if(!network){network={id:randomId(),name:projectName+'_default',driver:'bridge',scope:'local',subnet:'172.31.0.0/16',gateway:'172.31.0.1',nextIp:2};state.networks.push(network);out(' ✔ Network '+network.name+'  Created');}
    for(const volume of spec.volumes){
      const full=projectName+'_'+volume;
      if(!state.volumes.some(item=>item.name===full))state.volumes.push({name:full,driver:'local',data:{},createdAt:Date.now(),composeProject:projectName});
    }
    containers().forEach(item=>state.containers.splice(state.containers.indexOf(item),1));
    let created=1;
    for(const [service,specification] of entries){
      const mounts=specification.volumes.map(value=>{
        const [source,target,options]=value.split(':'),named=!source.startsWith('.')&&!source.startsWith('/');
        return {type:named?'volume':'bind',source:named?projectName+'_'+source:'/'+norm(source).join('/'),target,readOnly:options==='ro'};
      });
      for(let replica=1;replica<=(scales[service]??1);replica++){
        const name=specification.container_name&&(scales[service]??1)===1?specification.container_name:projectName+'-'+service+'-'+replica;
        const container={id:randomId(),image:specification.image||service+':latest',cmd:specification.command||'/bin/sh',running:true,status:'running',exitCode:0,name,ports:specification.ports[0]||'',networks:{},mounts:copy(mounts),fs:{'/etc/hostname':name},composeProject:projectName,composeService:service,createdAt:Date.now(),startedAt:Date.now()};
        attach(container,network);state.containers.push(container);out(' ✔ Container '+name+'  Started');created++;
      }
    }
    project.running=true;project.services=Object.keys(spec.services);project.volumes=spec.volumes.map(name=>projectName+'_'+name);
    out('[+] Running '+created+'/'+created);return;
  }
  if(operation==='down'){containers().forEach(item=>{state.containers.splice(state.containers.indexOf(item),1);out(' ✔ Container '+item.name+'  Removed');});const network=findNetwork(projectName+'_default');if(network){state.networks.splice(state.networks.indexOf(network),1);out(' ✔ Network '+network.name+'  Removed');}project.running=false;return;}
  if(operation==='ps'){out('NAME'.padEnd(24)+'IMAGE'.padEnd(22)+'SERVICE'.padEnd(14)+'STATUS'.padEnd(14)+'PORTS');containers().forEach(item=>out(item.name.padEnd(24)+item.image.padEnd(22)+item.composeService.padEnd(14)+(item.running?'Up':'Exited').padEnd(14)+(item.ports||'')));return;}
  if(operation==='logs'){containers().forEach(item=>out(item.name+'  | service ready'));return;}
  err("docker compose: '"+operation+"' no reconocido. Usa up | down | ps | logs | exec | build | pull");
}
