import {LocalSessions,hashBlob,packState} from './v86-sessions.mjs?v=20261114';
import {EXAM_SECONDS} from './v86-exam-data.mjs?v=20261114';

const KEY='linux-exam-attempt-v1';
const validAttempt=value=>typeof value==='string'&&/^[a-f0-9]{32}$/.test(value);
const validRevision=value=>typeof value==='string'&&/^[a-f0-9-]{36}$/.test(value);
const format='s2ktux-linux-exam-attempt-v1';
const stateFormat='s2ktux-v86-session-v1';
const maxState=2*1024**3-1;

export async function packExamMachine(identity,state,terminalText){
 if(!state.byteLength||state.byteLength>maxState)throw Error('La memoria guardada de la máquina supera el tamaño admitido.');
 const packed=await packState(state);
 return {format:stateFormat,identity,bytes:state.byteLength,packedBytes:packed.size,sha256:await hashBlob(packed),
  packed,terminalText:terminalText.slice(-100000)};
}

export function validateExamAttempt(record){
 const {attempt,revision,remainingMs,startedAt,selected,indices,mode,nodes,savedAt}=record||{};
 if(record?.format!==format||record.key!==KEY||!validAttempt(attempt)||!validRevision(revision)||
   !Number.isSafeInteger(startedAt)||startedAt<1||!Number.isFinite(Date.parse(savedAt))||
   !Number.isSafeInteger(remainingMs)||remainingMs<0||remainingMs>EXAM_SECONDS*1000||!['1','2'].includes(selected)||
   !['attempt','grading'].includes(mode)||!['1','2'].every(id=>Number.isSafeInteger(indices?.[id])&&indices[id]>=0&&indices[id]<22)||
   !Array.isArray(nodes)||nodes.length<1||nodes.length>2||nodes[0]?.id!=='1'||(nodes.length===2&&nodes[1]?.id!=='2')){
  throw Error('El intento guardado está incompleto o corresponde a otra versión.');
 }
 for(const node of nodes){
  const state=node.state;
  if(typeof node.touched!=='boolean'||state?.format!==stateFormat||!/^([a-f0-9]{64})$/.test(state.identity||'')||
    !/^[a-f0-9]{64}$/.test(state.sha256||'')||!Number.isSafeInteger(state.bytes)||state.bytes<1||state.bytes>maxState||
    !(state.packed instanceof Blob)||state.packed.size!==state.packedBytes||state.packedBytes<1||
    state.packedBytes>state.bytes+1048576||typeof state.terminalText!=='string'||state.terminalText.length>100000){
   throw Error('Faltan datos de una máquina del intento. El guardado se conserva.');
  }
 }
 return record;
}

export class LinuxExamSessions extends LocalSessions{
 async read(){
  const record=await this.get(KEY);
  return record?validateExamAttempt(record):null;
 }
 async machine(attempt,revision,id){
  const record=await this.read();
  if(record?.attempt!==attempt||record.revision!==revision)throw Error('El intento ha cambiado en otra pestaña.');
  const node=record.nodes.find(node=>node.id===id);
  if(!node)throw Error('No se encuentra la máquina guardada.');
  return {...node.state,savedAt:record.savedAt};
 }
 async write(data,expectedRevision){
  const record=validateExamAttempt({...data,format,key:KEY,revision:crypto.randomUUID(),savedAt:new Date().toISOString()});
  await this.change(expectedRevision,store=>store.put(record));
  return record;
 }
 async clear(expectedRevision){await this.change(expectedRevision,store=>store.delete(KEY));}
 async change(expectedRevision,operation){
  const db=await this.open();
  try{await new Promise((resolve,reject)=>{
   const transaction=db.transaction('sessions','readwrite');
   const store=transaction.objectStore('sessions');
   let failure;
   const read=store.get(KEY);
   read.onsuccess=()=>{
    try{
     if((read.result?.revision??null)!==expectedRevision)throw Error('Otra pestaña ha cambiado el intento. El guardado se conserva.');
     operation(store);
    }catch(error){failure=error;transaction.abort();}
   };
   transaction.oncomplete=resolve;
   transaction.onabort=()=>reject(failure||transaction.error||Error('Operación de guardado cancelada.'));
  });}finally{db.close();}
 }
}
