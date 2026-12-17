import {test,expect} from '@playwright/test';
import {adaptLegacyPracticeSelection} from './legacy-practice-selection.mjs';
import {exposePracticeLayout} from './practice-layout-fixture.mjs';
test.beforeEach(async({page})=>{await adaptLegacyPracticeSelection(page);});
const cases=[['Linux','/laboratorios/linux-real/v86-test.html','#exercise-select','archivo','[data-exercise-solution]','#exercise-solution'],['Docker','/laboratorios/docker-real/','#exercise','web','#solution-toggle','#solution'],['Kubernetes','/laboratorios/kubernetes-real/','#exercise-select','0','#exercise-solution-toggle','#exercise-solution']];
async function enter(page,name,path){await page.goto(path);if(name==='Kubernetes'){await page.locator('#mode-practice').click();await page.locator('#enter-lab').click();await expect(page.locator('#nodes iframe')).toHaveCount(0);}}
for(const [name,path,select,value,toggle,solution]of cases){
 test(name+' · estructura común y soluciones compactas sin iniciar máquina',async({page})=>{
  await exposePracticeLayout(page);
  const errors=[];page.on('pageerror',error=>errors.push(error.message));await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{globalThis.copiedLabText=text;}}}));
  await enter(page,name,path);await page.selectOption(select,value);
  await expect(page.locator('.lab-practice-actions button')).toHaveText(['Comprobar ejercicio','Ver solución']);
  await expect(page.locator('.lab-practice-actions button').first()).toBeDisabled();
  const main=await page.locator('.lab-machine-actions button:visible').allTextContents();expect(main).toEqual(['Iniciar laboratorio','Guardar sesión','Reset']);
  await expect(page.locator('.lab-practices')).not.toContainText('¿Qué quieres practicar?');
  const order=await page.evaluate(()=>['.lab-machine-actions','.lab-milestones','.console','.lab-practices'].map(selector=>document.querySelector(selector).getBoundingClientRect().top));
  for(let i=1;i<order.length;i++)expect(order[i-1]).toBeLessThan(order[i]);
  await page.locator(toggle).click();
  {
   const alternatives=page.locator(solution+' [data-solution-alternative]');
   await expect(alternatives).toHaveCount(2);
   for(const alternative of await alternatives.all()){
    const code=await alternative.locator('pre code').textContent();
    expect(code.trim()).not.toBe('');
    await alternative.getByRole('button',{name:'Copiar solución'}).click();
    await expect.poll(()=>page.evaluate(()=>globalThis.copiedLabText)).toBe(code);
   }
  }
  expect(await page.evaluate(()=>!!globalThis.vm||!!globalThis.dockerVM||!!globalThis.kubeDebianClusterNodes?.size)).toBe(false);expect(errors).toEqual([]);
 });
}
test('Kubernetes · muestra las prácticas al arrancar y confirma la salida si el clúster ya se usó',async({page})=>{
 await page.goto('/laboratorios/kubernetes-real/');await page.locator('#lab-entry').waitFor();
 await page.evaluate(async()=>{const {montarInterfazNiveles}=await import('/laboratorios/kubernetes-real/debian/interfaz-niveles.mjs');globalThis.uiState={busy:true,initialized:false,nodeCount:0,nodes:[]};globalThis.ui=montarInterfazNiveles({level:'inicial',getState:()=>uiState,run:async()=>{throw Error('No debe ejecutarse');},setBusy:()=>{},save:async()=>{},stop:async()=>{}});uiState.busy=false;ui.update();});
 await page.locator('#mode-practice').click();await page.locator('#enter-lab').click();await page.evaluate(()=>{uiState.busy=true;ui.update();});
 await expect(page.locator('#start-cluster')).toBeDisabled();await expect(page.locator('#exercise-check')).toBeDisabled();
 await expect(page.locator('#exercises')).toBeHidden();
 const alternative=page.getByRole('complementary',{name:'Información de la máquina'}).getByRole('link',{name:'versión simulada',exact:true});
 await page.evaluate(()=>{uiState.nodeCount=1;ui.update();});
 await expect(alternative).toBeVisible();
 expect(await alternative.evaluate(link=>Boolean(link.closest('.lab-milestones')))).toBe(false);
 await page.evaluate(()=>{uiState.busy=false;uiState.initialized=true;ui.update();});
 await expect(alternative).toBeVisible();
 await expect(page.locator('#startup-alternative')).toHaveCount(0);
 await page.selectOption('#exercise-class-select','5');await page.selectOption('#exercise-select','1');await page.locator('#exercise-solution-toggle').click();await expect(page.locator('#exercise-help')).toBeVisible();await expect(page.locator('#exercise-title')).not.toBeEmpty();await expect(page.locator('#nodes iframe')).toHaveCount(0);
 await page.evaluate(()=>{uiState.initialized=false;ui.update();});
 await expect(page.locator('#exercise-check')).toBeDisabled();
 await page.getByRole('link',{name:'versión simulada',exact:true}).click();
 const dialog=page.locator('#switch-level-dialog');
 await expect(dialog).toBeVisible();
 await dialog.getByRole('button',{name:'Salir sin guardar'}).click();
 await expect(page).toHaveURL(/terminal\.html\?mode=kubernetes$/);
 await expect(page.locator('#terminal-shell')).toBeVisible();
});
test('Kubernetes · se puede cambiar al simulador con la descarga en curso',async({page})=>{
 await page.goto('/laboratorios/kubernetes-real/');
 await page.locator('#lab-entry').waitFor();
 await page.evaluate(async()=>{
  const {montarInterfazNiveles}=await import('/laboratorios/kubernetes-real/debian/interfaz-niveles.mjs');
  globalThis.testState={busy:false,initialized:false,nodeCount:0,nodes:[]};
  globalThis.kubeDebianClusterReady=false;
  globalThis.testLab=montarInterfazNiveles({level:'inicial',getState:()=>testState,run:async()=>{},setBusy:()=>{},save:async()=>{},stop:async()=>{}});
 });
 await page.locator('#mode-practice').click();await page.locator('#enter-lab').click();
 await page.evaluate(()=>{Object.assign(testState,{busy:true,initialized:true,nodeCount:1});testLab.update();});
 await page.getByRole('complementary',{name:'Información de la máquina'}).getByRole('link',{name:'versión simulada'}).click();
 await expect(page).toHaveURL(/terminal\.html\?mode=kubernetes$/);
 await expect(page.locator('#terminal-shell')).toBeVisible();
});
test('Laboratorios · móvil sin desbordamiento @mobile',async({page})=>{await exposePracticeLayout(page);for(const [name,path,select,value,toggle]of cases){await enter(page,name,path);await page.selectOption(select,value);await page.locator(toggle).click();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);}});
