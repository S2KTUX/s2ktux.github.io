// Flujo manual de aceptación. No se guarda consola, credenciales ni estado.
import {chromium,firefox} from '@playwright/test';
import {writeFileSync,mkdirSync,statfsSync,readFileSync} from 'node:fs';
import {freemem,totalmem} from 'node:os';
import assert from 'node:assert/strict';
import {ejerciciosNivel,ejerciciosClase} from '../laboratorios/kubernetes-real/debian/ejercicios-niveles.mjs';
import {urlEscenarioCurso} from '../laboratorios/kubernetes-real/debian/escenarios-curso.mjs';
const engine=process.argv[2],origin='http://127.0.0.1:4189';
assert(['chrome','firefox'].includes(engine));
assert(process.env.GITHUB_ACTIONS==='true'&&process.env.RUNNER_ENVIRONMENT==='github-hosted');
const scenes=[['study',['c24-b','c31-b']],['ha-cluster',['c24-ha']],['c28-b',['c28-b']],['c33-c',['c33-c']],['montaje-cluster',['c25-a','c25-b','c26-a','c26-b']]];
const root='test-results/tres',start=Date.now(),mb=x=>Math.round(x/1048576);
mkdirSync(root,{recursive:true});
function resources(){
 const disk=statfsSync('.');
 const info={ram:mb(totalmem()),available:mb(freemem()),disk:mb(disk.bavail*disk.bsize)};
 for(const key of ['current','max'])try{const n=Number(readFileSync('/sys/fs/cgroup/memory.'+key));if(Number.isFinite(n))info[key]=mb(n)}catch{}
 return info
}
const report={engine,initial:resources(),events:[],cases:{}};
const emit=(phase,data={})=>{
 const row={s:Math.round((Date.now()-start)/100)/10,phase,...data};
 console.log(JSON.stringify(row));report.events.push(row);
 writeFileSync(root+'/'+engine+'.json',JSON.stringify(report,null,2))
};
const tasks=ejerciciosNivel('avanzado');
let count=0,stop=false;
for(const [scene,ids] of scenes){
 if(stop)break;
 const t=Date.now(); let phase=scene,page,context,monitor,current;
 emit(scene,resources());
 try{
  context=await (engine==='chrome'?chromium:firefox).launchPersistentContext('',{
   headless:true,viewport:{width:1280,height:840},
   ...(engine==='chrome'?{channel:'chrome'}:{channel:'moz-firefox',executablePath:'/usr/bin/firefox',args:['-no-remote']})
  });
  page=context.pages()[0]||await context.newPage();
  emit('browser',{version:context.browser().version()});
  page.on('dialog',d=>d.type()==='beforeunload'?d.accept():d.dismiss());
  page.on('crash',()=>emit('crash',resources()));
  page.on('response',r=>{if(r.status()>=400)emit('HTTP',{host:new URL(r.url()).hostname,status:r.status()})});
  monitor=setInterval(()=>{const info=resources();emit('resources',{step:phase,...info});
    if(info.available<1300||info.disk<750||info.max-info.current<800){
      stop=true;clearInterval(monitor);emit('resource-limit');context.close().catch(()=>{});
    }
  },15000);
  const el=sel=>page.locator(sel);
  const enabled=sel=>el(sel+':enabled').waitFor({timeout:840000});
  const shell=async (script,node='controlplane',timeout=420000)=>{
   const key='S2QA'+(++count)+'END';
   await el('button[data-node="'+node+'"]').click();
   const input=page.frameLocator('#nodes iframe:visible').locator('.xterm-helper-textarea').first();
   await input.focus();
   for(const line of (script.trim()+"\necho S2''"+key.slice(2)+"$?").split('\n')){
    if(line)await input.pressSequentially(line,{timeout:60000});
    await input.press('Enter')
   }
   const data=await page.waitForFunction(({node,key})=>{
    const log=kubeDebianClusterNodes.get(node).window.kubeDebianTranscript.replace(/\r|\x1b\[[0-?]*[ -/]*[@-~]/g,'');
    const end=log.match(new RegExp('^'+key+'(\\d+)$','m'));
    if(end)return {rc:Number(end[1]),out:log.slice(0,end.index).split(/^S2QA\d+END\d+$/m).at(-1)}
   },{node,key},{timeout,polling:500}).then(h=>h.jsonValue());
   if(data.rc!==0){emit('command-failed',{node,rc:data.rc});throw Error('command')}
   return data.out
  };
  phase='menu';
  await page.goto(origin+'/terminal.html');
  await el('[data-pick-mode=kubernetes]').click();await page.waitForURL(/laboratorios\/kubernetes-real\//);
  await el('#mode-practice:visible,#stage-avanzado:visible').first().waitFor();
  if(await el('#mode-practice').isVisible())await el('#mode-practice').click();
  await el('#stage-avanzado').click();
  await el('#stage-avanzado[aria-pressed=true]').waitFor();
  await el('#enter-lab').click();
  await page.waitForURL(/level=avanzado/);
  await enabled('#start-cluster');
  if(scene!=='study'){
   await page.goto(urlEscenarioCurso(page.url(),scene));
   await enabled('#start-cluster');
  }
  const profile=await page.evaluate(()=>globalThis.kubeDebianClusterProfile);
  assert.equal(profile.scenarioId||'study',scene);assert.equal(profile.level,'avanzado');
  phase='boot';const click=Date.now();await el('#start-cluster').click();
  await page.waitForFunction(()=>document.querySelector('.lab-milestones progress')?.value===100,null,{timeout:1000000});
  assert.equal(await page.evaluate(()=>kubeDebianClusterNodes.size),3);
  assert(!await page.evaluate(()=>globalThis.kubeDebianClusterRecovered));
  const manual=scene==='montaje-cluster';
  const names=await shell(manual?'hostname':'kubectl get nodes --no-headers');
  if(!manual)assert.equal(names.match(/\sReady\s/g)?.length,3);
  else assert(/^cka-cp1$/m.test(names));
  emit('usable',{scene,ms:Date.now()-click,terminals:3,ready:manual?0:3});
  const check=async()=>{
   await enabled('#exercise-check');
   await el('#exercise-check').click();
   await page.waitForFunction(()=>!document.querySelector('#exercise-check').disabled&&document.querySelector('#exercise-result').dataset.result,null,{timeout:350000});
   return el('#exercise-result').getAttribute('data-result')
  };
  for(const id of ids){
   try{
   current=report.cases[id]={};
   const task=tasks.find(x=>x.id===id),n=task.classNumber;
   phase=id+' select';const since=Date.now();
   if(scene==='study'||manual){
    await el('#exercise-class-select').selectOption(String(n));
    await el('#exercise-select').selectOption(String(ejerciciosClase(n).findIndex(x=>x.id===id)))
   }
   assert((await el('#exercise-select option:checked').innerText()).includes(task.title));
   phase=id+' prepare';
   if(await el('#exercise-prepare').isVisible()){
    await el('#exercise-prepare').click();
    await enabled('#exercise-check');
    assert.match(await el('#exercise-result').innerText(),/Ejercicio preparado/)
   }
   phase=id+' initial';current.before=await check();emit(phase,{grade:current.before});
   assert.equal(current.before,'incomplete');
   phase=id+' solve';
   await el('#exercise-solution-toggle').click();
   const code=await el('#exercise-solution pre code').first().textContent();
   assert(code.trim());
   if(id==='c24-b'){
    assert(code.includes('timeout -k 3s 180s sh'));
    const edit=code.replace(/vi (\S+)\n\n# Contenido del archivo:\n([\s\S]*?)\n\n/,"cat > $1 <<'EOF'\n$2\nEOF\n");
    assert(!edit.includes('\nvi '));
    const text=await shell(edit.replace('old=$uid','old=$uid\necho PREV_"UID" "$old"'));
    const old=text.match(/^PREV_UID ([a-f0-9-]+)$/m)?.[1];
    const fresh=text.match(/^Nuevo mirror Pod listo: ([a-f0-9-]+)$/m)?.[1];
    current.changed=!!old&&!!fresh&&fresh!==old;assert(current.changed);
    const verify=await shell("kubectl -n p24b get pod curso-static-b-cka-cp1 -o jsonpath='{.metadata.uid}|{.metadata.deletionTimestamp}|{.status.conditions[?(@.type==\"Ready\")].status}{\"\\n\"}'");
    current.ready=verify.split('\n').includes(fresh+'||True');assert(current.ready);
   }else if(id==='c31-b'){
    assert(code.includes('status.readyReplicas'));
    assert(/^OPERADOR_REAL$/m.test(await shell(code)));
   }else if(id==='c24-ha'){
    const parts=code.split('# En cka-cp2');
    assert.equal(parts.length,2);
    await shell(parts[0]);
    const peer=await shell("kubectl wait --for=create configmap/prueba-ha --timeout=120s && "+parts[1].split('# Al terminar')[0].trim(),'worker1');
    assert(peer.includes('dato: conservado'));
   }else if(id==='c33-c'||id==='c28-b'){
    assert.equal(profile.scenarioId,id);
    await shell(task.solutionNative);
    const wait=id==='c28-b'?'test "$(kubectl get cm p28b-testigo -o jsonpath=\\x27{.data.valor}\\x27 --request-timeout=8s)" = ANTES':'kubectl get --raw=/readyz --request-timeout=8s';
    await shell('timeout 300 sh -c '+("'until "+wait.replaceAll('\\x27','"')+"; do sleep 4; done'")+' && kubectl wait --for=condition=Ready nodes --all --timeout=120s','controlplane',520000);
   }else if(n===25){
    await shell(code,'controlplane',1000000)
   }else if(n===26){
    const worker=id==='c26-a'?1:2;
    const join=(await shell('kubeadm token create --ttl=2h --print-join-command')).match(/^kubeadm join 10\.77\.0\.10:6443 --token [a-z0-9]{6}\.[a-z0-9]{16} --discovery-token-ca-cert-hash sha256:[a-f0-9]{64}/m);
    assert(join);
    await shell(join[0]+' --node-name cka-w'+worker+' --cri-socket=unix:///run/containerd/containerd.sock --ignore-preflight-errors=NumCPU,Mem','worker'+worker,780000);
    await shell('kubectl wait --for=condition=Ready node/cka-w'+worker+' --timeout=240s');
   }
   phase=id+' first';current.after=await check();current.ms=Date.now()-since;
   emit(phase,current);assert.equal(current.after,'correct');
   if(id==='c31-b'){
    await shell(task.negative);current.wrong=await check();emit(id+' wrong',{grade:current.wrong});assert.equal(current.wrong,'incomplete');
   }
   current.pass=true;
   }catch(error){emit("interrupted",{id,phase,kind:error.name});if(scene!=="study"||stop)throw error;}
  }
 }catch(err){
   const status=await page?.locator('#cluster-status').textContent({timeout:1500}).catch(()=>null);
   emit('failure',{scene,phase,kind:err.name,message:err.name==='AssertionError'?'assertion':err.name==='TimeoutError'?'timeout':'No se completó el paso',status:status?.replace(/[^a-zA-Z0-9 .%áéíóúñ]/g,' ').slice(0,100)});
   if(['boot','menu'].includes(phase)&&scene==='study')stop=true;
 }finally{clearInterval(monitor);await context?.close().catch(()=>{});emit('closed',{scene,ms:Date.now()-t})}
}
if(!scenes.flatMap(x=>x[1]).every(id=>report.cases[id]?.pass))process.exitCode=1;
