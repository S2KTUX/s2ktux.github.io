import assert from 'node:assert/strict';
import {revisionPreparacion} from '../scripts/kubernetes-preparation-revision.mjs';
const profile={policies:false,materials:false};
const files=[{path:'debian/multinodo.mjs',source:"const cleanRevision='aaa'; const nodeUIRevision='bbb'; import {ui} from './interfaz-niveles.mjs?v=123'; const boot='real';"},{path:'debian/preparar-worker.mjs',source:'native worker'},{path:'debian/ejercicios-acceso.mjs',source:'pregunta original'},{path:'debian/interfaz-niveles.mjs',source:'interfaz original'}];
const hash=revisionPreparacion(files,profile);
const changed=files.map(file=>({...file,source:file.source.replace('original','corregida').replace("'aaa'","'ccc'").replace("'bbb'","'ddd'").replace('?v=123','?v=456')}));
assert.equal(revisionPreparacion(changed,profile),hash,'Editar preguntas o referencias visuales no obliga a repetir join');
assert.equal(revisionPreparacion([...files].reverse(),profile),hash);
assert.notEqual(revisionPreparacion(files.map(file=>({...file,source:file.source.replace('native worker','worker corregido')})),profile),hash,'Cambiar la preparación sí invalida la base');
assert.notEqual(revisionPreparacion([...files,{path:'debian/nuevo-componente.mjs',source:'nativo'}],profile),hash,'Un módulo nuevo se incluye por defecto');
const transport=files.map(file=>file.path==='debian/multinodo.mjs'?{
 ...file,source:'// Inicio transporte HA\nimport "./fabrica-ha-compacta.mjs";\n// Fin transporte HA\n'+file.source
}:file);
transport.push({path:'debian/fabrica-ha-compacta.mjs',source:'transporte de los mismos bytes'});
assert.equal(revisionPreparacion(transport,profile),hash,'Cambiar el transporte exacto de HA conserva la preparación de estudio');
const resume=files.map(file=>file.path==='debian/multinodo.mjs'?{
 ...file,source:'// Inicio consulta de sesión de estudio\nif(saved&&!examRuntime)consultar();\n// Fin consulta de sesión de estudio\n'+file.source
}:file);
assert.equal(revisionPreparacion(resume,profile),hash,'Consultar una sesión personal no altera la base limpia');
assert.notEqual(revisionPreparacion(resume.map(f=>({...f,source:f.source.replace("boot='real'","boot='nuevo'")})),profile),hash,'Una modificación del arranque sigue invalidando la base');
const examConsole=[...files,{path:'debian/cliente.mjs',source:'arranque nativo\n'}];
const examWithTransport=[...files,{path:'debian/cliente.mjs',source:'arranque nativo\n// Inicio perfil interactivo del examen\nexportar ajuste después de abrir la consola\n// Fin perfil interactivo del examen\n'}];
assert.equal(revisionPreparacion(examWithTransport,profile),revisionPreparacion(examConsole,profile),'El transporte de la consola del examen conserva la revisión de la base');
const nodeInterface=[...files,{path:'debian/cliente.mjs',source:'arranque nativo\n// Inicio estado de la interfaz del nodo\nstart.disabled=false;\n// Fin estado de la interfaz del nodo\n'}];
assert.equal(revisionPreparacion(nodeInterface,profile),revisionPreparacion(examConsole,profile),'Habilitar el botón del nodo antes de iniciar la VM no cambia la base');
assert.notEqual(revisionPreparacion(files,{...profile,materials:true}),hash,'Activar materiales modifica la preparación');
assert.notEqual(revisionPreparacion(files,{...profile,policies:true}),hash);
const optional=[...files,{path:'debian/gateway-curso.mjs',source:'addon1'},{path:'debian/materiales-curso.mjs',source:'archive1'}],editedOptional=optional.map(file=>({...file,source:file.source.replace('addon1','addon2').replace('archive1','archive2')}));
const manual=[...files,{path:'debian/montaje-manual-curso.mjs',source:'montaje1'}];assert.equal(revisionPreparacion(manual,profile),revisionPreparacion(manual.map(file=>({...file,source:file.source.replace('montaje1','montaje2')})),profile),'El montaje independiente no se ejecuta ni se captura en la base de estudio');
assert.equal(revisionPreparacion(optional,profile),revisionPreparacion(editedOptional,profile),'Un complemento bajo demanda no invalida la base sin complementos');
assert.notEqual(revisionPreparacion(optional,{...profile,materials:true}),revisionPreparacion(editedOptional,{...profile,materials:true}),'Sí invalida una captura que lo incluyera');
assert.throws(()=>revisionPreparacion(files,{}));
console.log('Kubernetes: la base se invalida por cambios nativos, no por editar preguntas o presentación.');
