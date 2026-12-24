import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {validarBaseAvanzada,cargarBaseAvanzada} from '../laboratorios/kubernetes-real/debian/base-avanzada-publicada.mjs';
const data=new Uint8Array([1,2,3]),hash=value=>createHash('sha256').update(value).digest('hex'),revision='a'.repeat(64);
const disk=id=>({id,format:'s2ktux-external-disk-v1',diskBytes:id==='root'?3221225472:805306368,chunkSize:1048576,sha256:'b'.repeat(64),manifestSha256:'c'.repeat(64),parts:[]});
const node=id=>({id,format:'s2ktux-v86-external-checkpoint-v1',identity:'d'.repeat(64),bytes:1024,packedBytes:3,sha256:hash(data),externalDisks:[disk('root'),disk('components')],parts:[{offset:0,bytes:3,sha256:hash(data),file:hash(data)+'.part'}]});
const manifest={format:'s2ktux-kubernetes-advanced-clean-v1',sourceRevision:revision,level:'avanzado',factoryVersion:'v15',workerComponents:'v7',sha256:'e'.repeat(64),nodes:['controlplane','worker1','worker2'].map(node)},bytes=new TextEncoder().encode(JSON.stringify(manifest)),config={level:'avanzado',revision,sha256:hash(bytes),url:'https://raw.githubusercontent.com/S2KTUX/s2ktux.github.io/'+'f'.repeat(40)+'/kubernetes/advanced-clean-v1/cluster.json'};
assert.equal(validarBaseAvanzada(manifest),manifest);
for(const wrong of [{...manifest,factoryVersion:'v6'},{...manifest,workerComponents:'v8'},{...manifest,level:'intermedio'},{...manifest,nodes:manifest.nodes.slice(0,2)},{...manifest,nodes:manifest.nodes.toReversed()},{...manifest,nodes:[{...manifest.nodes[0],parts:[{...manifest.nodes[0].parts[0],file:'../secreto'}]},...manifest.nodes.slice(1)]},{...manifest,nodes:[{...manifest.nodes[0],externalDisks:[disk('root'),disk('root')]},...manifest.nodes.slice(1)]}])assert.throws(()=>validarBaseAvanzada(wrong));
let downloads=0,validated=false;const notices=[];
const deps={revision,fetcher:async()=>new Response(bytes),download:async(url,options)=>{downloads++;assert.equal(options.hash,hash(data));assert.equal(options.bytes,3);options.notify(1);options.notify(3);return data.buffer;},notify:text=>notices.push(text),sessions:{validate:async nodes=>{validated=true;assert.equal(nodes.length,3);for(const n of nodes){assert.equal(n.terminalText,'');assert.equal(hash(Buffer.from(await n.packed.arrayBuffer())),n.sha256);}return manifest.sha256;}}};
assert.equal((await cargarBaseAvanzada(config,deps)).nodes.length,3);assert.equal(downloads,3);assert.equal(validated,true);
assert.ok(notices.some(text=>text.endsWith('100 %')));assert.equal(notices.at(-1),'Verificando los tres nodos…');
const before=downloads;for(const wrong of [{...config,level:'inicial'},{...config,revision:'0'.repeat(64)},{...config,url:'https://otro.test/cluster.json'},{...config,url:config.url+'?otro=1'},{...config,sha256:'0'.repeat(64)}])await assert.rejects(cargarBaseAvanzada(wrong,deps));assert.equal(downloads,before);
await assert.rejects(cargarBaseAvanzada(config,{...deps,sessions:{validate:async()=>{throw Error('Perfil o disco alterado');}}}),/Perfil o disco alterado/);
const many={...manifest,nodes:manifest.nodes.map(n=>({...n,packedBytes:36,parts:Array.from({length:12},(_,i)=>({offset:i*3,bytes:3,sha256:hash(data),file:hash(data)+'.part'}))}))},manyBytes=new TextEncoder().encode(JSON.stringify(many));let attempted=0,inFlight=0;
await assert.rejects(cargarBaseAvanzada({...config,sha256:hash(manyBytes)},{...deps,fetcher:async()=>new Response(manyBytes),sessions:{validate:async()=>{throw Error('No validar una descarga incompleta');}},download:async()=>{const first=++attempted===1;inFlight++;try{await new Promise(r=>setTimeout(r,first?0:5));if(first)throw Error('Checksum incorrecto');return data.buffer;}finally{inFlight--;}}}),/Checksum incorrecto/);
assert.equal(inFlight,0,'Esperar a las descargas ya iniciadas antes de devolver el fallo');assert.ok(attempted<=6,'No seguir descargando la base completa tras un fallo');
console.log('Base avanzada: tres nodos v15, origen y checksum fijados; rechaza estados parciales y no omite validar perfiles ni discos.');

// El estado puede llegar desordenado. Evitar conservar un Blob intermedio
// por fragmento hasta el hash global (NotReadableError en Chrome).
const payloads=[Uint8Array.of(10,11),Uint8Array.of(21)];
const combined=Uint8Array.of(10,11,21);
const split={...manifest,nodes:manifest.nodes.map(n=>({...n,sha256:hash(combined),parts:payloads.map((p,i)=>({
 offset:i===0?0:2,bytes:p.length,sha256:hash(p),file:hash(p)+'.part'
}))}))};
const splitBytes=new TextEncoder().encode(JSON.stringify(split));
const NativeBlob=globalThis.Blob;
let nested=false;
try{
 globalThis.Blob=class extends NativeBlob{
  constructor(parts,...opts){
   if(parts.some(part=>part instanceof NativeBlob))nested=true;
   super(parts,...opts);
  }
 };
 const loaded=await cargarBaseAvanzada({...config,sha256:hash(splitBytes)},{
  ...deps,fetcher:async()=>new Response(splitBytes),download:async(url,{hash:expected})=>{
   const packet=payloads.find(p=>hash(p)===expected);
   if(packet===payloads[0])await new Promise(resolve=>setTimeout(resolve,5));
   return packet.buffer;
  }
 });
 assert.equal(nested,false);
 for(const node of loaded.nodes)assert.deepEqual(new Uint8Array(await node.packed.arrayBuffer()),combined);
}finally{globalThis.Blob=NativeBlob}

// El primer Blob falla al leerse en Chromium. Una relectura debe mantener
// la validación completa sin volver a descargar ni construir máquinas.
const arrayBuffer=NativeBlob.prototype.arrayBuffer;
let reads=0,retries=0;
try{
 NativeBlob.prototype.arrayBuffer=async function(){
  if(++reads===1)throw new DOMException('No se pudo leer el archivo temporal','NotReadableError');
  return arrayBuffer.call(this);
 };
 const previousCount=downloads;
 validated=false;
 await cargarBaseAvanzada(config,{...deps,notify:line=>{if(line.includes('Recomponiendo'))retries++;}});
 assert.equal(validated,true);assert.equal(retries,1);assert.equal(downloads-previousCount,3);
 NativeBlob.prototype.arrayBuffer=async function(){throw new DOMException('No se puede leer tampoco la copia','NotReadableError');};
 await assert.rejects(cargarBaseAvanzada(config,deps),{name:'NotReadableError'});
 NativeBlob.prototype.arrayBuffer=async function(){return new Uint8Array([0,2,3]).buffer;};
 await assert.rejects(cargarBaseAvanzada(config,{...deps,notify:line=>{if(line.includes('Recomponiendo'))retries++;}}),/Estado del nodo alterado/);
 assert.equal(retries,1,'Nunca intentar recomponer un hash incorrecto');
}finally{NativeBlob.prototype.arrayBuffer=arrayBuffer;}
