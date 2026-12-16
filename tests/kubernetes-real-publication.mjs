import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {crearResolverRecursos} from '../laboratorios/kubernetes-real/recursos-publicados.mjs';
const base=new URL('../laboratorios/kubernetes-real/',import.meta.url),read=p=>readFile(new URL(p,base),'utf8');
const deployment=JSON.parse(await read('publicacion.json'));
assert.equal(deployment.kind,'beta');assert.equal(deployment.replacesCurrentTerminal,true);assert.match(deployment.assetCommit,/^[a-f0-9]{40}$/);
assert.ok(deployment.files.length>40);let total=0;
for(const record of deployment.files){assert.ok(!record.path.split('/').includes('..'));const data=await readFile(new URL(record.path,base));assert.equal(data.length,record.bytes,record.path);assert.equal(createHash('sha256').update(data).digest('hex'),record.sha256,record.path);total+=data.length;assert.doesNotMatch(record.path,/(?:^|\/)(?:qa-|Resultado|diagnosticar|probar-|ha-privado)/);}
assert.ok(total<5*1048576,'Solo la interfaz, materiales pequeños y manifiestos van a Pages');
for(const record of deployment.files){assert.ok(record.bytes<1048576,'No incluir discos o capturas en Pages: '+record.path);assert.doesNotMatch(record.path,/\.(?:ext4|qcow2|wasm|bin|data)$/);}
const resolve=crearResolverRecursos(`https://raw.githubusercontent.com/S2KTUX/s2ktux.github.io/${deployment.assetCommit}/kubernetes/v1/`);
for(const file of ['debian/disco-v6/disco-fragmentado.json','componentes/disco-v7/disco-fragmentado.json','componentes/disco-v8/disco-fragmentado.json','debian/fabrica/v6/estado-fragmentado.json','debian/disco-admin-v3/disco-fragmentado.json','debian/fabrica/v14/estado-fragmentado.json','debian/fabrica/v15/estado-fragmentado.json']){
 const manifest=JSON.parse(await read(file));assert.ok(manifest.parts.length);
 for(const part of manifest.parts)if(part.file){assert.match(part.file,/^[a-f0-9]{64}\.(gz|part)$/);assert.equal(resolve(new URL('fragmentos/'+part.file,new URL(file,base))).hostname,'raw.githubusercontent.com');}
}
const page=await read('debian/multinodo.html'),hub=await readFile(new URL('../terminal.html',import.meta.url),'utf8');
const uiRevision=async path=>createHash('sha256').update((await read(path)).replaceAll('\r\n','\n')).digest('hex').slice(0,16);
for(const child of ['ejercicios-administracion','ejercicios-ciclo-cluster','ejercicios-avanzados'])assert.ok((await read('debian/ejercicios-niveles.mjs')).includes("from './"+child+".mjs?v="+await uiRevision('debian/'+child+'.mjs')+"'"));
assert.ok(page.includes('src="entrada-laboratorio.mjs?v='+await uiRevision('debian/entrada-laboratorio.mjs')+'"'));
assert.ok(page.includes('href="niveles.css?v='+await uiRevision('debian/niveles.css')+'"'));
assert.ok((await read('debian/entrada-laboratorio.mjs')).includes("import('./multinodo.mjs?v="+await uiRevision('debian/multinodo.mjs')+"')"));
assert.ok((await read('debian/multinodo.mjs')).includes("from './interfaz-niveles.mjs?v="+await uiRevision('debian/interfaz-niveles.mjs')+"'"));
assert.ok((await read('debian/multinodo.mjs')).includes("from './salud-inicial.mjs?v="+await uiRevision('debian/salud-inicial.mjs')+"'"));
assert.ok((await read('debian/multinodo.mjs')).includes("const nodeUIRevision='"+await uiRevision('debian/index.html')+"'"));
assert.ok((await read('debian/index.html')).includes('src="cliente.mjs?v='+await uiRevision('debian/cliente.mjs')+'"'));
for(const [parent,child,relative]of [['debian/cliente.mjs','disco-kubernetes.mjs','../disco-kubernetes.mjs'],['debian/cliente.mjs','serial-checks.mjs','../serial-checks.mjs'],['disco-kubernetes.mjs','cache-bloques.mjs','./cache-bloques.mjs'],['debian/ejercicios-almacenamiento.mjs','debian/herramientas-practicas.mjs','./herramientas-practicas.mjs'],['debian/ejercicios-niveles.mjs','debian/ejercicios-almacenamiento.mjs','./ejercicios-almacenamiento.mjs'],['debian/fabrica-cluster.mjs','../verified-download.mjs','../../verified-download.mjs']])assert.ok((await read(parent)).includes("from '"+relative+'?v='+await uiRevision(child)+"'"));
assert.doesNotMatch(page,/Versión preliminar/);assert.match(page,/<a data-lab-simulator href="\/terminal\.html\?mode=kubernetes&amp;enter=1">versión simulada<\/a>/);assert.doesNotMatch(page,/Prototipo local|pendientes|completo de CKA/i);assert.match(hub,/<a\b[^>]*data-pick-mode="kubernetes"[^>]*href="\/laboratorios\/kubernetes-real\/"/);
assert.match(await readFile(new URL('../sw.js',import.meta.url),'utf8'),/pathname\.startsWith\('\/laboratorios\/kubernetes-real\/'\)/);
assert.match(await read('perfil-motor.mjs'),/checked\(recursoPesado\(wasm\)/);
assert.match(await read('disco-kubernetes.mjs'),/bloqueVerificado\(url,\{hash:part\.packedSha256,bytes:part\.packedBytes/);
assert.match(await read('cache-bloques.mjs'),/data\.byteLength===bytes&&await sha\(data\)===hash/);
console.log('✓ Kubernetes: entrada principal real, interfaz íntegra, recursos inmutables y sin perfiles o informes privados publicados.');
