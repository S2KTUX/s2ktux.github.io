import {test,expect} from '@playwright/test';

for(const mode of ['linux','docker']){
 test('Entrada principal · '+mode+' abre el laboratorio real',async({page})=>{
  await page.goto('/terminal.html');
  await expect(page.locator('#mode-select')).not.toContainText('Probar Linux real');
  await page.locator('[data-pick-mode="'+mode+'"]').click();
  await expect(page).toHaveURL(mode==='linux'?/\/laboratorios\/linux-real\/(?:v86-test\.html)?(?:\?|$)/:/\/laboratorios\/docker-real\/$/);
  await expect(page.locator('#start')).toBeEnabled();
  expect(await page.evaluate(()=>typeof globalThis.vm)).toBe('undefined');
 });
 test('Entrada alternativa · '+mode+' ofrece su simulador dentro del laboratorio',async({page})=>{
  await page.goto(mode==='linux'?'/laboratorios/linux-real/v86-test.html':'/laboratorios/docker-real/');
  const pages=page.context().pages().length;
  await page.locator('a[href="/terminal.html?mode='+mode+'&enter=1"]').click();const alternative=page;
  await alternative.waitForFunction(()=>document.documentElement.dataset.terminalReady==='true');
  await expect(alternative).toHaveURL(new RegExp('terminal.html\\?mode='+mode+'$'));
  await expect(alternative.locator('#terminal-shell')).toBeVisible();
  await expect(alternative.locator('#main-content')).not.toContainText('Probar Linux real');expect(page.context().pages()).toHaveLength(pages);
 });
}

test('Entrada principal · flecha y Enter abren Linux real',async({page})=>{
 await page.goto('/terminal.html');
 await expect(page.locator('[data-pick-mode="lpic"]')).toBeFocused();
 await page.keyboard.press('ArrowDown');
 await expect(page.locator('[data-pick-mode="linux"]')).toBeFocused();
 await page.keyboard.press('Enter');
 await expect(page).toHaveURL(/\/laboratorios\/linux-real\/(?:v86-test\.html)?(?:\?|$)/);
});

test('Entrada preliminar · Enter respeta el enlace de Kubernetes',async({page})=>{
 await page.goto('/terminal.html');await page.locator('[data-pick-mode="kubernetes"]').focus();await page.keyboard.press('Enter');
 await expect(page).toHaveURL(/\/laboratorios\/kubernetes-real\/debian\/multinodo\.html\?/);
 expect(new URL(page.url()).searchParams.get('view')).toBe('presentacion');
});

test('El simulador carga los módulos de la página aunque siga activa la caché del shell anterior',async({page})=>{
 await page.goto('/');
 await page.evaluate(async()=>{
  await navigator.serviceWorker.ready;
  const shell=(await caches.keys()).find(key=>key.startsWith('s2ktux-static-'));
  if(!shell)throw Error('La caché del shell no se instaló');
  const cache=await caches.open(shell);
  for(const name of ['terminal-bootstrap','terminal-docker','terminal-simulation-worker']){
   await cache.put('/assets/terminal/'+name+'.min.js',new Response('throw Error("Entrada del shell anterior")',{headers:{'Content-Type':'text/javascript'}}));
  }
 });
 await page.goto('/terminal.html?mode=docker&enter=1');
 expect(await page.evaluate(()=>Boolean(navigator.serviceWorker.controller))).toBe(true);
 await expect(page.locator('html')).toHaveAttribute('data-terminal-ready','true');
 await expect(page.locator('#term-xterm .xterm-rows')).toContainText('Simulador · Escribe docker images');
});

test('Menú inicial · no ofrece alternativas simuladas de Linux ni Docker',async({page})=>{
 await page.goto('/terminal.html');const selector=page.locator('#mode-select');
 await expect(selector.locator('[data-pick-mode]')).toHaveCount(4);
 await expect(selector).not.toContainText('Versiones simuladas');
 await expect(selector.locator('a[href*="mode=linux"],a[href*="mode=docker"],[data-legacy-mode]')).toHaveCount(0);
});

test('Entrada principal · Kubernetes abre el laboratorio y ofrece la simulada dentro',async({page})=>{
 await page.goto('/terminal.html');await page.locator('[data-pick-mode="kubernetes"]').click();
 await expect(page).toHaveURL(/laboratorios\/kubernetes-real/);await expect(page.locator('#practice-configuration')).toBeVisible();
 await page.locator('#enter-lab').click();
 await page.getByRole('complementary',{name:'Información de la máquina'}).getByRole('link',{name:'versión simulada',exact:true}).click();
 await expect(page).toHaveURL(/terminal\.html\?mode=kubernetes$/);
 await expect(page.locator('#chal-select-class')).toBeVisible();
});

test('CKA simulado · vuelve a prácticas y permite finalizar con informe',async({page})=>{
 page.on('dialog',dialog=>dialog.accept());
 await page.goto('/terminal.html?mode=kubernetes&exam=1&enter=1');
 await expect(page.locator('#exam-finish')).toBeVisible();
 await page.getByRole('link',{name:'Modo práctica',exact:true}).click();
 await expect(page).toHaveURL(/terminal\.html\?mode=kubernetes$/);
 await expect(page.locator('#chal-select-class')).toBeVisible();
 await page.getByRole('link',{name:'Modo examen',exact:true}).click();
 await expect(page.locator('#exam-finish')).toBeVisible();
 await page.locator('#exam-finish').click();
 await expect(page.locator('#chal-result')).toHaveText('SIMULACRO FINALIZADO · 0%');
 await expect(page.locator('#exam-clock')).toHaveText('Resultado: 0%');
 await expect(page.locator('#exam-finish')).toBeHidden();
 await page.locator('#exam-start').click();
 await expect(page.locator('#exam-finish')).toBeVisible();
 await page.waitForFunction(()=>document.documentElement.dataset.terminalReady==='true');
 const deadline=await page.evaluate(()=>localStorage.getItem('s2ktux-exam-v2'));
 expect(deadline).toBeTruthy();
 await page.reload();
 await expect(page.locator('#exam-finish')).toBeVisible();
 expect(await page.evaluate(()=>localStorage.getItem('s2ktux-exam-v2'))).toBe(deadline);
 await page.locator('.xterm-helper-textarea').focus();
 for(const command of ['kubectl config current-context','kubectl config get-contexts','kubectl cluster-info','kubectl get nodes']){
  await page.keyboard.type(command);
  await page.keyboard.press('Enter');
  await page.waitForFunction(()=>{
   const input=document.querySelector('#term-input');
   return input&&!input.disabled&&!input.readOnly&&input.value==='';
  });
 }
 await page.getByRole('link',{name:'Modo práctica',exact:true}).click();
 await expect(page.locator('#chal-select-class')).toBeVisible();
 await page.getByRole('link',{name:'Modo examen',exact:true}).click();
 await expect(page.locator('#exam-finish')).toBeVisible();
 await page.locator('#exam-finish').click();
 await expect(page.locator('#exam-clock')).toHaveText('Resultado: 6%');
 const scores=await page.evaluate(()=>JSON.parse(localStorage.getItem('s2ktux-reports-v2-kubernetes-exam')).filter(row=>row.type==='exam').map(row=>row.score));
 expect(scores).toEqual([100,...Array(16).fill(0)]);
 await page.getByRole('link',{name:'Modo práctica',exact:true}).click();
 await expect(page).toHaveURL(/terminal\.html\?mode=kubernetes$/);
 await expect(page.locator('#chal-select-class')).toBeVisible();
});

test.describe('Acceso a las prácticas con JavaScript desactivado',()=>{
 test.use({javaScriptEnabled:false});
 test('El selector y los cursos enlazan sus laboratorios',async({page})=>{
  await page.goto('/terminal.html');
  await expect(page.getByRole('navigation',{name:'Entornos disponibles'}).getByRole('link')).toHaveCount(4);
  await page.getByRole('link',{name:/LINUX · RHCSA 9/}).click();
  await expect(page).toHaveURL(/\/laboratorios\/linux-real\/$/);
  await page.goto('/cursos/rhcsa-9/');
  await expect(page.getByRole('link',{name:/Practicar RHCSA 9 en el laboratorio/})).toHaveAttribute('href','/laboratorios/linux-real/');
  await page.goto('/cursos/docker/');
  await page.getByRole('link',{name:/Practicar en el laboratorio Docker/}).click();
  await expect(page).toHaveURL(/\/laboratorios\/docker-real\/$/);
 });
});
