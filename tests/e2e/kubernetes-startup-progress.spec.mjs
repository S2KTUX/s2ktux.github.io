import {test, expect} from '@playwright/test';

const root = '/laboratorios/kubernetes-real/debian/';
const panel = '.lab-milestones';
const setStatus = (page,text) => page.locator('#cluster-status').evaluate((node,value) => { node.textContent=value; },text);

test('el indicador de práctica mantiene los hitos alcanzados y espera a la terminal',async({page})=>{
 await page.goto(root+'multinodo.html');
 await page.locator('#enter-lab').click();
 await expect(page.locator('#start-cluster')).toBeEnabled();
 const bar=page.getByRole('progressbar');
 await expect(bar).toBeVisible();
 await expect(bar).toHaveAttribute('value','0');
 await setStatus(page,'Recuperando cka-cp1…');
 for(let n=0;n<36;n++)await setStatus(page,'Descargando base preparada… '+n+' %');
 await setStatus(page,'Descargando base preparada… 36 %');
 await expect(bar).toHaveAttribute('value','9');
 await setStatus(page,'Descargando base preparada… 100 %');
 await expect(bar).toHaveAttribute('value','25');
 await setStatus(page,'Descargando otra base… 7 %');
 await expect(bar).toHaveAttribute('value','25');
 await setStatus(page,'cka-cp1 · systemd es PID 1…');
 await expect(bar).toHaveAttribute('value','50');
 await setStatus(page,'Esperar a que la API y los nodos recuperados estén disponibles…');
 await expect(bar).toHaveAttribute('value','50');
  const top=await page.locator('#nodes').evaluate(node=>node.getBoundingClientRect().top);
  await page.locator('.lab-milestones summary').click();
  await expect(page.locator('.lab-milestones ol')).toContainText('Esperar a que la API y los nodos recuperados estén disponibles');
  await expect(page.locator('.lab-milestones li').filter({hasText:'Descargando base preparada'})).toHaveCount(1);
  await expect(page.locator('.lab-milestones li').filter({hasText:'Recuperando cka-cp1'})).toHaveCount(1);
  expect(await page.locator('#nodes').evaluate(node=>node.getBoundingClientRect().top)).toBeGreaterThan(top);
  await expect(page.locator('.lab-milestones .lab-milestones-waiting')).toContainText('s en esta fase');
  await page.keyboard.press('Escape');
 await page.evaluate(()=>{
  globalThis.kubeDebianClusterReady=true;
  globalThis.kubeDebianClusterNodes.set('controlplane',{window:{kubeDebianSnapshot:{terminalOpened:false,idle:false}}});
 });
 await expect(bar).toBeVisible();
 await page.evaluate(()=>{globalThis.kubeDebianClusterNodes.get('controlplane').window.kubeDebianSnapshot.terminalOpened=true;});
 await expect(bar).toBeVisible();
 await page.evaluate(()=>{globalThis.kubeDebianClusterNodes.get('controlplane').window.kubeDebianSnapshot.idle=true;});
 await expect(bar).toHaveAttribute('value','100');
 await expect(page.locator('.lab-milestones details')).not.toHaveAttribute('open');
 await expect(page.locator('.lab-milestones a')).toHaveCount(0);
});

for(const ok of [true,false])test('reabrir práctica · la barra termina con API '+(ok?'disponible':'sin confirmar'),async({page})=>{
 await page.goto(root+'multinodo.html');
 await page.locator('#enter-lab').click();
 await expect(page.locator('#start-cluster')).toBeEnabled();
 await setStatus(page,'Recuperando cka-cp1…');
 await page.evaluate(()=>{
  globalThis.kubeDebianClusterRecovered=true;
  globalThis.kubeDebianClusterReady=false;
  for(const id of ['controlplane','worker1'])kubeDebianClusterNodes.set(id,{window:{kubeDebianSnapshot:{terminalOpened:false,idle:true}}});
 });
 await setStatus(page,'Volver a consultar la API y los nodos recuperados (1/2)…');
 await expect(page.locator(panel)).not.toHaveAttribute('data-state','failed');
 await page.evaluate(ok=>{
  globalThis.kubeDebianClusterReady=ok;
  for(const node of kubeDebianClusterNodes.values())node.window.kubeDebianSnapshot.terminalOpened=true;
 },ok);
 await expect(page.locator(panel)).toHaveAttribute('data-state',ok?'ready':'failed');
 if(ok)await expect(page.getByRole('progressbar')).toHaveAttribute('value','100');
 else{
  await expect(page.getByRole('progressbar')).not.toHaveAttribute('value','100');
  await expect(page.locator(panel)).toContainText('kubectl get nodes');
 }
});

test('el indicador móvil del examen ofrece reintento y simulación al fallar @mobile',async({page})=>{
 page.on('dialog',dialog=>dialog.accept());
 await page.goto(root+'examen.html?lang=en');
 await expect(page.locator('#begin-exam')).toBeEnabled();
 await setStatus(page,'Opening the mock exam…');
 await setStatus(page,'Descargando el examen preparado… 7 %');
 await expect(page.getByRole('progressbar')).toHaveAttribute('value','1');
 await page.locator('#exam-error').evaluate(node=>{node.textContent='Unavailable';});
 await expect(page.locator(panel)).toHaveAttribute('data-state','failed');
 await expect(page.getByRole('progressbar')).toHaveAttribute('value','1');
 await expect(page.locator(panel)).toContainText('Your saved sessions are kept.');
 await expect(page.locator(panel).getByRole('button',{name:'Retry'})).toBeVisible();
 await expect(page.getByRole('link',{name:'Open the simulated CKA'})).toHaveCount(1);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(await page.evaluate(()=>innerWidth));
 await expect(page.locator('#exam-attempt')).toBeHidden();
 await expect(page.locator(panel).getByRole('link')).toHaveCount(0);
 await page.getByRole('link',{name:'Open the simulated CKA'}).click();
 await page.waitForFunction(()=>document.documentElement.dataset.terminalReady==='true');
 await page.getByRole('button',{name:'Finalizar'}).click();
 await expect(page.locator('#exam-clock')).toHaveText('Resultado: 0%');
});
