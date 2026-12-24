import {descargarFragmentoBase} from './fabrica-cluster.mjs?v=c320e045489d6b44';
const sha=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const hash=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
export function validarBaseAvanzada(manifest){
 if(manifest?.format!=='s2ktux-kubernetes-advanced-clean-v1'||manifest.level!=='avanzado'||manifest.factoryVersion!=='v15'||manifest.workerComponents!=='v7'||!sha(manifest.sourceRevision)||!sha(manifest.sha256)||!Array.isArray(manifest.nodes)||manifest.nodes.length!==3)throw Error('Base avanzada incompatible');
 for(const [i,node]of manifest.nodes.entries()){
  if(node.id!==['controlplane','worker1','worker2'][i]||node.format!=='s2ktux-v86-external-checkpoint-v1'||!sha(node.identity)||!sha(node.sha256)||!Number.isSafeInteger(node.bytes)||node.bytes<1||node.bytes>(i===0?2048:1536)*1048576||!Number.isSafeInteger(node.packedBytes)||node.packedBytes<1||node.packedBytes>node.bytes+1048576||!Array.isArray(node.parts)||!node.parts.length||node.parts.length>256)throw Error('Nodo avanzado inválido');
  let offset=0;for(const part of node.parts){if(part.offset!==offset||!Number.isSafeInteger(part.bytes)||part.bytes<1||part.bytes>8*1048576||!sha(part.sha256)||part.file!==part.sha256+'.part')throw Error('Fragmento avanzado inválido');offset+=part.bytes;}if(offset!==node.packedBytes)throw Error('Nodo avanzado incompleto');
  if(!Array.isArray(node.externalDisks)||node.externalDisks.length!==2||new Set(node.externalDisks.map(d=>d.id)).size!==2)throw Error('Discos avanzados incompletos');
  for(const disk of node.externalDisks){const size={root:3221225472,components:805306368}[disk.id];if(!size||disk.format!=='s2ktux-external-disk-v1'||disk.diskBytes!==size||disk.chunkSize!==1048576||!sha(disk.sha256)||!sha(disk.manifestSha256)||!Array.isArray(disk.parts)||disk.parts.length>size/1048576)throw Error('Disco avanzado inválido');let previous=-1;for(const part of disk.parts){if(!Number.isSafeInteger(part.index)||part.index<=previous||part.index>=size/1048576||part.bytes!==1048576||!sha(part.rawSha256)||!sha(part.sha256)||!Number.isSafeInteger(part.packedBytes)||part.packedBytes<1||part.packedBytes>1048576+65536||part.file!==part.sha256+'.part')throw Error('Bloque avanzado inválido');previous=part.index;}}
 }
 return manifest;
}
export async function cargarBaseAvanzada(config,{revision,sessions,notify=()=>{},fetcher=fetch,download}={}){
 if(config?.level!=='avanzado'||config.revision!==revision||!sha(revision)||!sha(config.sha256))throw Error('Revisión avanzada no autorizada');
 const url=new URL(config.url);if(url.origin!=='https://raw.githubusercontent.com'||!/^\/S2KTUX\/s2ktux\.github\.io\/[a-f0-9]{40}\/kubernetes\/advanced-clean-v1\/cluster\.json$/.test(url.pathname)||url.search||url.hash)throw Error('Origen avanzado no autorizado');
 const response=await fetcher(url,{signal:AbortSignal.timeout(30000)});if(!response.ok)throw Error('Base avanzada no disponible');const bytes=await response.arrayBuffer();if(bytes.byteLength>2*1048576||await hash(bytes)!==config.sha256)throw Error('Manifiesto avanzado alterado');
 const manifest=validarBaseAvanzada(JSON.parse(new TextDecoder().decode(bytes))),jobs=[],nodes=manifest.nodes.map(node=>{const {parts,...metadata}=node,buffers=new Array(parts.length),result={...metadata,packed:null,terminalText:'',externalDisks:node.externalDisks.map(d=>({...d,parts:d.parts.map(p=>({...p,packed:null}))}))};parts.forEach((part,i)=>jobs.push({part,bytes:part.bytes,put:value=>buffers[i]=value}));result.externalDisks.forEach(d=>d.parts.forEach(part=>jobs.push({part,bytes:part.packedBytes,put:value=>{part.packed=new Blob([value]);delete part.file;}})));return {result,buffers};});
 const total=jobs.reduce((n,j)=>n+j.bytes,0),progress=new Map();let next=0,received=0,percent=-1,failure;
 await Promise.all(Array.from({length:Math.min(6,jobs.length)},async()=>{try{while(!failure){const i=next++,job=jobs[i];if(!job)return;const update=count=>{received+=count-(progress.get(i)||0);progress.set(i,count);const current=Math.floor(received/total*100);if(current!==percent){percent=current;notify('Descargando base avanzada… '+current+' %');}};const value=await descargarFragmentoBase(new URL('fragmentos/'+job.part.file,url),{hash:job.part.sha256,bytes:job.bytes,cacheGroup:'kubernetes-base',notify:update},download);update(job.bytes);job.put(value);}}catch(error){failure??=error;}}));
 if(failure)throw failure;
 for(const node of nodes){node.result.packed=await memoriaVerificada(node,notify);node.buffers.length=0;}const results=nodes.map(n=>n.result);notify('Verificando los tres nodos…');if(await sessions.validate(results)!==manifest.sha256)throw Error('Los nodos avanzados no coinciden');return {nodes:results,sha256:manifest.sha256};
}
// Inicio ensamblado de memoria validada
async function memoriaVerificada(node,notify){
 // Conservar los fragmentos validados hasta que el navegador confirme que
 // puede leer el estado completo. Un error de suma nunca se reintenta.
 const {hashBlob}=await import('../../docker-real/v86-sessions.mjs?v=3852a1206e14ad3b');
 let packed=new Blob(node.buffers);
 try{
  if(await hashBlob(packed)!==node.result.sha256)throw Error('Estado del nodo alterado');
 }catch(error){
  if(error.name!=='NotReadableError')throw error;
  notify('Recomponiendo la memoria de '+node.result.id+' tras un error de lectura local…');
  let i=0;
  packed=await new Response(new ReadableStream({
   pull(controller){
    if(i===node.buffers.length){controller.close();return;}
    controller.enqueue(new Uint8Array(node.buffers[i++]));
   }
  })).blob();
  if(await hashBlob(packed)!==node.result.sha256)throw Error('Estado del nodo alterado');
 }
 return packed;
}
// Fin ensamblado de memoria validada
