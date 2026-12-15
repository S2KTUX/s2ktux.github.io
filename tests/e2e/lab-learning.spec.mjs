import {test,expect} from '@playwright/test';
import {exposePracticeLayout} from './practice-layout-fixture.mjs';
async function command(page,text){
 await page.locator('#term-input').evaluate((input,value)=>{input.focus();input.value=value;input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',code:'Enter',bubbles:true,cancelable:true}));},text);
 await page.waitForFunction(()=>{const input=document.querySelector('#term-input');return input&&!input.readOnly&&!input.disabled&&input.value==='';});
}
for(const mode of ['linux','docker','kubernetes'])test(mode+' simulado · clase, pregunta y práctica libre',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{globalThis.__S2KTUX_TEST_FIXTURES__=true;});
 await page.goto('/terminal.html?mode='+mode+'&enter=1');await page.waitForFunction(()=>document.documentElement.dataset.terminalReady==='true');
 await expect(page.locator('#chal-select-class')).toHaveValue('free');await expect(page.locator('#chal-select').locator('..')).toBeHidden();
 await expect(page.locator('#term-solved')).toHaveCount(0);await expect(page.locator('#practice-panel')).toBeVisible();
 if(mode==='linux'){
  await page.evaluate(()=>globalThis.__s2ktuxTestSolve());await page.selectOption('#chal-select-class','1');
  await expect(page.locator('[data-practice-title]')).toHaveText('Redirecciones · I');await page.click('#chal-check');await expect(page.locator('#chal-result')).toContainText('TODAVÍA NO');
  await command(page,'echo Hola > /root/salida.txt');await page.click('#chal-check');await expect(page.locator('#chal-result')).toContainText('CONSEGUIDO');await expect(page.locator('#chal-select')).toHaveAttribute('data-progress','completed');await expect(page.locator('#chal-select option:checked')).toContainText('Resuelta · ');
  await command(page,'echo Distinto > /root/salida.txt');await page.click('#chal-check');await expect(page.locator('#chal-result')).toContainText('TODAVÍA NO');await expect(page.locator('#chal-result')).toContainText('El contenido de /root/salida.txt no coincide');await expect(page.locator('#chal-select')).toHaveAttribute('data-progress','attempted');await expect(page.locator('#chal-select option:checked')).toContainText('Intentada · ');
  const filter=page.locator('#chal-select option[data-source-id="grep-i"]');await page.selectOption('#chal-select',await filter.getAttribute('value'));await page.click('#chal-solution');await expect(page.locator('#chal-solution-body')).not.toContainText('printf');await expect(page.locator('#chal-solution-body')).toContainText('# Solución 1\n\n');
  await page.selectOption('#chal-select-class','exam');await expect(page.locator('#chal-select option').first()).toHaveAttribute('data-source-id','repaso-usuarios');
  await expect(page.locator('#chal-body')).toContainText('Cuentas de un equipo');
 }
 if(mode==='docker'){
  await expect(page.locator('#chal-select-class option[value="1"]')).toHaveText('01 — Fundamentos de Docker');
  await page.selectOption('#chal-select-class','2');const option=page.locator('#chal-select option[data-source-id="inicio-volumen"]').first();
  await expect(option).toHaveCount(1);await page.selectOption('#chal-select',await option.getAttribute('value'));
  await expect(page.locator('[data-practice-title]')).toHaveText('Volúmenes · I');await command(page,'docker volume create primer-dato');await page.click('#chal-check');await expect(page.locator('#chal-result')).toContainText('CONSEGUIDO');await expect(page.locator('#chal-select')).toHaveAttribute('data-progress','completed');
  await expect(page.locator('#chal-select-class option[value="exam"]')).toHaveCount(0);
 }
 if(mode==='kubernetes'){
  await expect(page.locator('#chal-select-class option[value="0"]')).toHaveCount(0);
  await page.selectOption('#chal-select-class','4');await expect(page.locator('[data-practice-title]')).toHaveText('Deployment · I');
  await command(page,'kubectl create deployment inicio-web --image=nginx');await page.click('#chal-check');await expect(page.locator('#chal-result')).toContainText('CONSEGUIDO');await expect(page.locator('#chal-select')).toHaveAttribute('data-progress','completed');
  await page.selectOption('#chal-select-class','exam');await expect(page.locator('#chal-body')).toContainText('Una utilidad disponible');
  await page.selectOption('#chal-select-class','2');
  const podOption=page.locator('#chal-select option').filter({hasText:'Pods · II'});await page.selectOption('#chal-select',await podOption.getAttribute('value'));
  await page.click('#chal-check');await expect(page.locator('#chal-result')).toContainText('TODAVÍA NO');
  await command(page,'kubectl run herramientas --image=nginx');await page.waitForTimeout(1100);
  await command(page,"kubectl exec herramientas -- sh -c 'echo Aprendiendo > /tmp/mensaje'");await command(page,'kubectl get pods');await command(page,'kubectl exec herramientas -- cat /tmp/mensaje');await expect(page.locator('#term-body')).toContainText('Aprendiendo');await page.click('#chal-check');await expect(page.locator('#chal-result')).toContainText('CONSEGUIDO');
  await command(page,"kubectl exec herramientas -- sh -c 'echo Distinto > /tmp/mensaje'");await page.click('#chal-check');await expect(page.locator('#chal-result')).toContainText('TODAVÍA NO');
  await page.selectOption('#chal-select-class','13');await page.click('#chal-solution');await expect(page.locator('#chal-solution-body')).toContainText('kubectl config current-context');
 }
 await page.selectOption('#chal-select-class','free');await expect(page.locator('#chal-select').locator('..')).toBeHidden();await expect(page.locator('#chal-body')).toBeEmpty();await expect(page.locator('#chal-check')).toBeHidden();expect(errors).toEqual([]);
});
test('Kubernetes simulado · las prácticas añadidas rechazan el inicio y aceptan su solución',async({page})=>{
 await page.goto('/terminal.html?mode=kubernetes&enter=1');
 await page.waitForFunction(()=>document.documentElement.dataset.terminalReady==='true');
 for(const [lesson,id] of [[3,'replicaset'],[8,'resourcequota'],[9,'readiness'],[16,'daemonset'],[17,'statefulset'],[18,'job'],[18,'cronjob'],[19,'node-selector'],[29,'hpa'],[30,'kustomize-resources']]){
  await test.step(id,async()=>{
   await page.selectOption('#chal-select-class',String(lesson));
   const entry=page.locator(`#chal-select option[data-source-id="sim-k8s-${id}"]`);
   await expect(entry).toHaveCount(1);
   await page.selectOption('#chal-select',await entry.getAttribute('value'));
   await page.click('#chal-check');await expect(page.locator('#chal-result')).toContainText('TODAVÍA NO');
   if(id==='resourcequota'){
    await command(page,'kubectl create quota dos-pods --hard=pods=2 --dry-run=client -o json');
    await expect(page.locator('#term-body')).toContainText('"kind": "ResourceQuota"');
    await page.click('#chal-check');await expect(page.locator('#chal-result')).toContainText('TODAVÍA NO');
    await command(page,'kubectl create quota dos-pods --hard=pods=3');
    await page.click('#chal-check');await expect(page.locator('#chal-result')).toContainText('TODAVÍA NO');
    await command(page,'kubectl delete quota dos-pods');
   }
   await page.click('#chal-solution');
   const solution=await page.locator('#chal-solution-body pre code').first().textContent();
   const source=solution.replace(/^# Solución \d+\n\n/,'').trim();
   const heredoc=source.match(/^cat > (\S+) <<'EOF'\n([\s\S]+?)\nEOF\n/m);
   const remaining=heredoc?source.slice(heredoc.index+heredoc[0].length):source;
   if(heredoc){
    for(const line of source.slice(0,heredoc.index).split('\n').filter(Boolean))await command(page,line);
    const yaml=heredoc[2].replaceAll('\\','\\\\').replaceAll('%','%%').replaceAll('\n','\\n');
    await command(page,`printf '${yaml}\\n' > ${heredoc[1]}`);
   }
   for(const line of remaining.split('\n'))await command(page,line);
   await expect(async()=>{await page.click('#chal-check');await expect(page.locator('#chal-result')).toContainText('CONSEGUIDO',{timeout:500});}).toPass({timeout:5000});
  });
 }
});
test('Linux · títulos del curso, parejas y referencia sin arrancar',async({page})=>{
 await exposePracticeLayout(page);
 const navigations=[];page.on('framenavigated',frame=>{if(frame===page.mainFrame())navigations.push(frame.url());});await page.goto('/laboratorios/linux-real/');
 await expect(page.locator('#start')).toBeEnabled();expect(navigations).toHaveLength(1);
 await expect(page.locator('#exercise-select-class option[value="3"]')).toHaveText('03 — Crear scripts de shell simples');
 await page.selectOption('#exercise-select-class','9');await expect(page.locator('[data-exercise-title]')).toHaveText('Cuentas locales · I');
 await page.selectOption('#exercise-select','caducidad-ii');await page.click('[data-exercise-solution]');await expect(page.locator('#exercise-solution')).not.toContainText('runuser');await expect(page.locator('#exercise-solution')).not.toContainText('umask');
 await page.selectOption('#exercise-select-class','10');await expect(page.locator('#exercise-select option')).toContainText(['Firewall · I']);
 const reference=page.locator('details').filter({has:page.getByText('Referencia breve de comandos',{exact:true})});
 await reference.locator('summary').click();await expect(reference).toContainText('su - USUARIO');expect(await page.evaluate(()=>!!globalThis.vm)).toBe(false);
 await expect(page.locator('#boot-details')).toBeHidden();
 await page.selectOption('#exercise-select-class','free');await expect(page.locator('#exercise-select').locator('..')).toBeHidden();await expect(page.locator('[data-exercise-card]')).toBeHidden();
});
test('Kubernetes · selección inmediata sin descargar el motor',async({page})=>{
 await exposePracticeLayout(page);
 const heavy=[];page.on('request',request=>{if(['multinodo.mjs','interfaz-niveles.mjs','red-local.mjs'].some(name=>new URL(request.url()).pathname.endsWith('/'+name)))heavy.push(request.url());});
 await page.goto('/laboratorios/kubernetes-real/');await expect(page.locator('#practice-configuration')).toBeVisible();await expect(page.locator('[data-choose-stage]')).toHaveCount(3);await expect(page.locator('#lab-loading')).toBeHidden();expect(heavy).toEqual([]);
 await page.click('#enter-lab');await expect(page.locator('#lab-workspace')).toBeVisible();await expect(page.locator('#exercise-class-select option[value="0"]')).toHaveCount(0);await page.click('#exercise-solution-toggle');await expect(page.locator('#exercise-solution')).not.toContainText('jsonpath');await expect(page.locator('#exercise-solution')).not.toContainText('jq');
 await page.selectOption('#exercise-class-select','exam');await expect(page.locator('#exercise-title')).toHaveText('Una utilidad disponible');await page.selectOption('#exercise-class-select','free');await expect(page.locator('#exercise-select').locator('..')).toBeHidden();await expect(page.locator('#exercise-check')).toBeHidden();await expect(page.locator('#nodes iframe')).toHaveCount(0);
});
test('Cursos · no hay seguimiento de páginas leídas',async({page})=>{
 await page.goto('/cursos/docker/clase-1-fundamentos-de-docker/');await expect(page.locator('[data-lesson-read],.lesson-read')).toHaveCount(0);await expect(page.locator('.lesson-navigation')).not.toContainText('leída');
});
