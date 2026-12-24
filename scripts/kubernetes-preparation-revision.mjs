import {createHash} from 'node:crypto';

// Los enunciados y la presentación no forman parte del estado de la VM.
// Todo módulo nuevo se incluye por defecto: excluirlo exige decidirlo aquí.
const presentationOnly=new Set([
 // Cambiar dónde se descarga la misma base HA no cambia la preparación.
 'debian/base-ha-publicada.mjs','debian/fabrica-ha-compacta.mjs',
 'debian/entrada-laboratorio.mjs','debian/interfaz-niveles.mjs','debian/bases-publicadas.mjs','debian/progreso-arranque.mjs','debian/progreso-practica.mjs','debian/nodo-interfaz.mjs',
 'debian/clases-curso.mjs','debian/disponibilidad-curso.mjs',
 'debian/herramientas-practicas.mjs','debian/criterios-equivalentes.mjs',
 'debian/comprobaciones-json.mjs','debian/motor-practicas.mjs',
 // El banco y el flujo de examen se preparan después del arranque del
 // clúster. No invalidar las entradas limpias de estudio al editarlos.
 'debian/examen-cka-banco.mjs','debian/examen-cka-motor.mjs','debian/examen-cka-ui.mjs','debian/examen-runtime.mjs','debian/examen-cache.mjs','debian/examen-base-publicada.mjs','debian/sesiones-examen.mjs'
]);
// Estos complementos se preparan desde una práctica, nunca al restaurar la
// base limpia sin materiales. Sus cambios no invalidan esos mismos bytes.
const courseMaterials=new Set(['debian/materiales-curso.mjs','debian/ingress-curso.mjs','debian/gateway-curso.mjs','debian/rewrite-curso.mjs','debian/crds-curso.mjs','debian/complementos-avanzados.mjs','debian/cni-montaje-curso.mjs','debian/montaje-manual-curso.mjs','debian/leer-join-curso.mjs','debian/esperar-nodo-curso.mjs']);
export function revisionPreparacion(files,{policies,materials}){
 if(typeof policies!=='boolean'||typeof materials!=='boolean')throw Error('Preparación sin perfil de componentes');
 const records=files.filter(({path})=>path.endsWith('.mjs')&&!presentationOnly.has(path)&&!(!materials&&courseMaterials.has(path))&&!/^debian\/ejercicios-[a-z-]+\.mjs$/.test(path)).map(({path,source})=>{
  source=source.replaceAll('\r\n','\n').replace(/\?v=[a-zA-Z0-9-]+(?=['"])/g,'');
  // Solo cambia el ensamblado en navegador: un Blob por nodo frente a uno
  // por fragmento. Se conservan el orden, la validación y la identidad de la VM.
  if(path==='debian/base-avanzada-publicada.mjs')source=source
   .replace('buffers[i]=value','buffers[i]=new Blob([value])')
   .replace('node.result.packed=await memoriaVerificada(node,notify)','node.result.packed=new Blob(node.buffers)')
   .replace(/^\/\/ Inicio ensamblado de memoria validada\n[\s\S]*?^\/\/ Fin ensamblado de memoria validada\n/gm,'');
  // El transporte compacto recompone los mismos bytes de HA. El perfil y
  // las recetas que construyen otras bases no dependen de cómo se descargan.
  if(path==='debian/multinodo.mjs'||path==='debian/cliente.mjs')source=source.replace(/^[ \t]*\/\/ Inicio transporte HA\n[\s\S]*?^[ \t]*\/\/ Fin transporte HA\n/gm,'');
  // Estas lecturas solo ocurren al reabrir una sesión personal, después
  // de descartar las bases limpias. No forman parte de su construcción.
  if(path==='debian/multinodo.mjs')source=source.replace(/^[ \t]*\/\/ Inicio consulta de sesión de estudio\n[\s\S]*?^[ \t]*\/\/ Fin consulta de sesión de estudio\n/gm,'');
  // Solo se instala tras la captura limpia del curso, fuera del examen.
  if(path==='debian/multinodo.mjs')source=source.replace('if(kubeDebianClusterReady)await node.window.kubeDebianGuide();','');
  // La detección interactiva solo se ejecuta después de abrir la consola.
  // La preparación y la captura siguen usando el mismo detector de arranque.
  if(path==='debian/cliente.mjs'||path==='debian/estado-consola.mjs')source=source.replace(/^[ \t]*\/\/ Inicio prompt interactivo\n[\s\S]*?^[ \t]*\/\/ Fin prompt interactivo\n/gm,'');
  // Los atajos del examen solo se ejecutan después de abrir la terminal.
  if(path==='debian/cliente.mjs')source=source.replace(/^[ \t]*\/\/ Inicio perfil interactivo del examen\n[\s\S]*?^[ \t]*\/\/ Fin perfil interactivo del examen\n/gm,'');
  // El estado del botón se fija antes de que haya una máquina.
  if(path==='debian/cliente.mjs')source=source.replace(/^[ \t]*\/\/ Inicio estado de la interfaz del nodo\n[\s\S]*?^[ \t]*\/\/ Fin estado de la interfaz del nodo\n/gm,'');
  if(path==='debian/cliente.mjs'||path==='debian/presentacion-consola.mjs')source=source.replace(/^[ \t]*\/\/ Inicio bienvenida de consola\n[\s\S]*?^[ \t]*\/\/ Fin bienvenida de consola\n/gm,'');
  // El booleano de la sonda no es parte de su veredicto ni de la base capturada.
  if(path==='debian/salud-inicial.mjs')source=source.replace(' >/dev/null; then exit 0; fi; sleep 2; done; api /readyz?verbose','; then exit 0; fi; sleep 2; done; api /readyz?verbose');
  if(path==='debian/multinodo.mjs')source=source.replace(/const cleanRevision='[a-f0-9]+'/g,"const cleanRevision='' ").replace(/const nodeUIRevision='[a-f0-9]+'/g,"const nodeUIRevision='' ");
  return path+'\0'+source;
 }).sort();
 return createHash('sha256').update(JSON.stringify({policies,materials})).update('\0'+records.join('\0')).digest('hex');
}
