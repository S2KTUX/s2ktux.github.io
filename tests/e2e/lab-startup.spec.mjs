import {test,expect} from '@playwright/test';

async function holdModule(page,path){
 const loading=Promise.withResolvers(),release=Promise.withResolvers();
 await page.route(url=>url.pathname===path,async route=>{
  loading.resolve();
  await release.promise;
  await route.continue();
 },{times:1});
 return {loading:loading.promise,release:release.resolve};
}

async function clickDuringLoad(page,button){
 const box=await button.boundingBox();
 expect(box).not.toBeNull();
 await page.mouse.click(box.x+box.width/2,box.y+box.height/2);
 await expect(button).toBeDisabled();
}

test('Docker · el primer clic disponible inicia la descarga con el módulo servido tarde',async({page})=>{
 const module=await holdModule(page,'/laboratorios/docker-real/docker.mjs');
 const manifest='**/docker-real/artefactos/disco-v4/disco-fragmentado.json';
 await page.route(manifest,route=>route.fulfill({status:503,body:'Base no disponible en esta prueba'}));
 await page.goto('/laboratorios/docker-real/',{waitUntil:'commit'});
 const start=page.getByRole('button',{name:'Iniciar laboratorio'});
 try{
  await module.loading;
  await clickDuringLoad(page,start);
  await expect(page.locator('#status')).toHaveText('Cargando interfaz…');
 }finally{module.release();}
 await expect(start).toBeEnabled();
 await expect(page.locator('#status')).toHaveText('Listo para iniciar.');
 await Promise.all([page.waitForRequest(manifest),start.click()]);
 await expect(page.locator('#status')).toContainText('No se pudo descargar');
 await expect(start).toBeEnabled();
});

test('Kubernetes · se puede elegir modo al terminar de cargar la entrada',async({page})=>{
 const module=await holdModule(page,'/laboratorios/kubernetes-real/debian/entrada-laboratorio.mjs');
 await page.goto('/laboratorios/kubernetes-real/',{waitUntil:'commit'});
 const exam=page.getByRole('button',{name:'Modo examen',exact:true});
 try{
  await module.loading;
  await clickDuringLoad(page,exam);
  await expect(page.locator('#lab-loading')).toBeVisible();
  await expect(page.locator('#lab-loading')).toHaveText('Cargando interfaz…');
 }finally{module.release();}
 await exam.click();
 await expect(page.locator('#exam-configuration')).toBeVisible();
 await expect(page.locator('#lab-loading')).toBeHidden();
});

test('Kubernetes · la terminal de un nodo espera a que su botón pueda iniciar el disco',async({page})=>{
 const module=await holdModule(page,'/laboratorios/kubernetes-real/debian/cliente.mjs');
 const manifest='**/debian/disco-v3/disco-fragmentado.json';
 await page.route(manifest,route=>route.fulfill({status:503,body:'Base no disponible en esta prueba'}));
 await page.goto('/laboratorios/kubernetes-real/debian/index.html',{waitUntil:'commit'});
 const start=page.getByRole('button',{name:'Iniciar terminal'});
 try{
  await module.loading;
  await clickDuringLoad(page,start);
  await expect(page.locator('#status')).toHaveText('Cargando interfaz…');
 }finally{module.release();}
 await Promise.all([page.waitForRequest(manifest),start.click()]);
 await expect(page.locator('#status')).toContainText('Base Debian no disponible');
});

test('CKA · el primer clic disponible prepara el examen y un fallo deja acceso al simulado',async({page})=>{
 const module=await holdModule(page,'/laboratorios/kubernetes-real/debian/examen-cka-ui.mjs');
 const cluster='**/debian/multinodo.mjs*';
 await page.route(cluster,route=>route.abort());
 await page.goto('/laboratorios/kubernetes-real/debian/examen.html',{waitUntil:'commit'});
 const start=page.getByRole('button',{name:'Iniciar examen'});
 try{
  await module.loading;
  await clickDuringLoad(page,start);
  await expect(page.locator('#cluster-status')).toHaveText('Cargando interfaz…');
 }finally{module.release();}
 await expect(start).toBeEnabled();
 await Promise.all([page.waitForRequest(cluster),start.click()]);
 await expect(page.locator('#exam-error')).toContainText('No se pudo preparar el CKA real');
 await page.getByRole('link',{name:'Usar el CKA simulado'}).click();
 await expect(page.locator('#exam-finish')).toBeVisible();
});

for(const viewport of ['escritorio','@mobile'])test('Detalles se abre en el flujo, admite teclado y conserva la terminal · '+viewport,async({page})=>{
 for(const path of ['/laboratorios/linux-real/','/laboratorios/docker-real/','/laboratorios/kubernetes-real/debian/examen.html','/laboratorios/kubernetes-real/']){
  await page.goto(path);
  if(path.endsWith('kubernetes-real/'))await page.locator('#enter-lab').click();
  const bar=page.locator('.lab-milestones'),summary=bar.locator('summary');
  await expect(summary).toBeVisible();
  const height=await bar.evaluate(el=>el.offsetHeight);
  await summary.focus();await page.keyboard.press('Enter');
  await expect(bar.locator('details')).toHaveAttribute('open','');
  const geometry=await bar.evaluate(el=>{
   const log=el.querySelector('.lab-milestones-details').getBoundingClientRect();
   return {height:el.offsetHeight,limit:innerHeight*.28,details:log.height,
    below:log.top>=el.querySelector('progress').getBoundingClientRect().bottom,
    inside:log.bottom<=el.getBoundingClientRect().bottom+1,overflow:document.documentElement.scrollWidth>innerWidth+1};
  });
  expect(geometry.height).toBeGreaterThan(height);
  expect(geometry.details).toBeLessThanOrEqual(geometry.limit);
  expect(geometry).toMatchObject({below:true,inside:true,overflow:false});
  await page.keyboard.press('Tab');await expect(bar.locator('ol')).toBeFocused();
  await page.keyboard.press('Escape');await expect(summary).toBeFocused();
  await expect(bar.locator('details')).not.toHaveAttribute('open');
  await expect(page.locator('.site-header a[href="/proyectos.html"]')).toHaveCount(1);
  await expect(page.locator('body > .site-app-shell > .site-footer')).toBeVisible();
 }
});

test('CKA · la barra sigue visible mientras se guarda el primer estado',async({page})=>{
 await page.route('**/debian/examen-cka-ui.mjs*',route=>route.fulfill({contentType:'text/javascript',body:`
  document.querySelector('#cluster-status').textContent='Abriendo el simulacro…';
  document.querySelector('#save-exam').disabled=true;
  globalThis.kubeDebianClusterReady=true;
  const idleConsole={window:{kubeDebianSnapshot:{terminalOpened:true,idle:false}}};
  globalThis.kubeDebianClusterNodes=new Map([['controlplane',idleConsole],['worker1',idleConsole]]);
  globalThis.ckaExam={attempt:{}};
 `}));
 await page.goto('/laboratorios/kubernetes-real/debian/examen.html');
 const progress=page.getByRole('progressbar',{name:'Progreso del arranque'});
 await expect(progress).toBeVisible();
 await expect(progress).not.toHaveAttribute('value','100');
 await page.evaluate(()=>{for(const node of kubeDebianClusterNodes.values())node.window.kubeDebianSnapshot.idle=true;});
 await expect(progress).toHaveAttribute('value','100');
 await expect(page.locator('.lab-milestones')).toContainText('Guardando el intento inicial');
 await page.locator('#save-exam').evaluate(button=>{button.disabled=false;});
 await expect(progress).toHaveCount(1);
});

test('Linux · el examen muestra el progreso de su consola antes de enseñar las preguntas @mobile',async({page})=>{
 await page.route('**/laboratorios/linux-real/v86-test.html?*',route=>route.fulfill({
  contentType:'text/html',body:`<script>
   const send=(kind,text)=>parent.postMessage({kind:'s2ktux-exam-'+kind,text,attempt:new URLSearchParams(location.search).get('exam')},location.origin);
   send('startup','Recuperando Linux: 38 %');
   send('startup-log','[ 0.000000] Linux version real');
   addEventListener('message',({data})=>send(data));
  </script>`,
 }));
 await page.goto('/laboratorios/linux-real/examen.html');
 await page.locator('#exam-start').click();
 const progress=page.getByRole('progressbar');
 await expect(progress).toHaveAttribute('value','9');
 await page.locator('.lab-milestones summary').click();
 await expect(page.locator('.lab-milestones-log li').filter({hasText:'Linux version real'}).locator('strong')).toHaveText('M1 · Linux');
 await expect(page.locator('body > .site-app-shell > .site-footer')).toBeVisible();
 await expect(page.locator('#exam-question-workspace')).toBeHidden();
 const frame=page.locator('#exam-machines iframe');
 await frame.evaluate(node=>node.contentWindow.postMessage('ready',location.origin));
 await expect(progress).toHaveAttribute('value','100');
 await expect(page.locator('#exam-question-workspace')).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});

test('Linux · no duplica el menú del sitio mientras carga la consola del examen',async({page})=>{
 const module=await holdModule(page,'/laboratorios/linux-real/v86-test.mjs');
 await page.route('**/disco-fragmentado.json',route=>route.abort());
 await page.goto('/laboratorios/linux-real/examen.html');
 await page.locator('#exam-start').click();
 try{
  await module.loading;
  await expect(page.frameLocator('#exam-machines iframe').locator('.site-header')).toBeHidden();
  await expect(page.getByRole('progressbar')).toBeVisible();
 }finally{module.release();}
});

for(const [path,panel,ready] of [
 ['/laboratorios/linux-real/','#exercise-panel','#start'],
 ['/laboratorios/docker-real/','#docker-practices','#start'],
 ['/laboratorios/kubernetes-real/','#exercises','#enter-lab'],
])test('La práctica espera al arranque en '+path,async({page})=>{
 await page.goto(path);
 await expect(page.locator(ready)).toBeEnabled();
 if(ready==='#enter-lab')await page.locator(ready).click();
 await expect(page.locator(panel)).toBeHidden();
});

for(const [mode,command] of [['docker','docker images'],['kubernetes','kubectl get nodes']]){
 test('El simulador '+mode+' escribe una pista junto al primer prompt',async({page})=>{
  await page.goto('/terminal.html?mode='+mode+'&enter=1');
  await page.waitForFunction(()=>document.documentElement.dataset.terminalReady==='true');
  const rows=page.locator('#term-xterm .xterm-rows');
  await expect(rows).toContainText('Simulador · Escribe '+command);
  await expect(page.locator('.lab-environment')).toHaveText('Simulador');
 });
}

test('Linux simulado · la guía precede al prompt y vuelve a aparecer con bienvenida',async({page})=>{
 await page.goto('/terminal.html?mode=linux&enter=1');
 await page.waitForFunction(()=>document.documentElement.dataset.terminalReady==='true');
 const rows=page.locator('#term-xterm .xterm-rows');
 const title='Bienvenido a Linux · Simulador';
 await expect(rows).toContainText(title);
 await expect(rows).toContainText('más limitadas que en Debian');
 const input=page.locator('#term-xterm .xterm-helper-textarea');
 await input.pressSequentially('bienvenida');
 await input.press('Enter');
 await expect(rows.getByText(title,{exact:true})).toHaveCount(2);
 await input.pressSequentially('ls -la');
 await input.press('Enter');
 await expect(rows).toContainText(/total \d+/);
});
