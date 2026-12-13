import {test,expect} from '@playwright/test';

const terminal='/terminal.html?mode=kubernetes&perfil=ligero';
const lab='/laboratorios/kubernetes-real/';
const result=page=>page.locator('#chal-result');
const output=page=>page.locator('#term-body');

async function ready(page){
  await expect(page.locator('html')).toHaveAttribute('data-terminal-ready','true');
}

async function command(page,text){
  await page.locator('#term-input').evaluate((input,value)=>{
    input.focus();
    input.value=value;
    input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',code:'Enter',bubbles:true,cancelable:true}));
  },text);
  await page.waitForFunction(()=>{
    const input=document.querySelector('#term-input');
    return input&&!input.readOnly&&!input.disabled&&input.value==='';
  });
}

async function exercise(page,lesson,id){
  await page.selectOption('#chal-select-class',String(lesson));
  const option=page.locator(`#chal-select option[data-exercise-id="ligero-${id}"]`);
  await expect(option).toHaveCount(1);
  await page.selectOption('#chal-select',await option.getAttribute('value'));
}

async function check(page,passed){
  await expect(async()=>{
    await page.click('#chal-check');
    await expect(result(page)).toHaveAttribute('data-result',passed?'passed':'failed',{timeout:600});
  }).toPass({timeout:8000});
}

async function solve(page,transform=source=>source){
  const solution=page.locator('#chal-solution-body');
  if(!(await solution.isVisible()))await page.click('#chal-solution');
  await expect(solution.getByRole('button',{name:'Copiar solución'})).toBeVisible();
  const source=await solution.locator('pre code').textContent();
  const prepared=transform(source).replace(/^cat > (\S+) <<'EOF'\n([\s\S]+?)\nEOF\n/m,(_statement,path,manifest)=>{
    const literal=manifest.replaceAll('%','%%').replaceAll('\n','\\n');
    return `printf '${literal}\\n' > ${path}\n`;
  });
  for(const line of prepared.split('\n'))await command(page,line);
}

test('Kubernetes ligero corrige las ocho prácticas y conserva estados al recargar',async({page})=>{
  const errors=[],vmRequests=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('request',request=>{
    if(/\.wasm(?:\?|$)|\/(?:checkpoint|disk|bases)\//.test(request.url()))vmRequests.push(request.url());
  });
  await page.goto(lab);
  await page.getByRole('link',{name:'Abrir práctica simulada ligera'}).click();
  await ready(page);
  await command(page,'kubectl get nodes');
  await expect(output(page)).toContainText('control-plane');
  await expect(output(page)).toContainText('worker-1');
  await expect(output(page)).not.toContainText('worker-2');
  await page.selectOption('#chal-select-class','1');
  const wide=page.locator('#chal-select option[data-exercise-id="inicio-k8s-4"]');
  await expect(wide).toHaveCount(1);
  await page.selectOption('#chal-select',await wide.getAttribute('value'));
  await command(page,'kubectl get nodes > /root/nodos-ampliados.txt');
  await check(page,false);
  await solve(page);
  await expect(output(page)).toContainText('10.10.0.10');
  await expect(output(page)).toContainText('10.10.0.11');
  await check(page,true);
  await command(page,'kubeadm join 10.10.0.10:6443');
  await expect(output(page)).toContainText('Usa el laboratorio real');
  for(const [lesson,id] of [[5,'servicio'],[7,'recursos'],[12,'pvc'],[14,'cuenta'],[13,'rol'],[15,'ingress'],[32,'recuperar'],[20,'taint']]){
    await test.step(id,async()=>{
      await exercise(page,lesson,id);
      await check(page,false);
      if(id==='recursos'){
        await command(page,'kubectl create deployment recursos --image=nginx');
        await command(page,'kubectl set resources deploy/recursos --requests=cpu=0.1,memory=65536Ki --limits=cpu=200m,memory=128Mi --dry-run=client -o yaml');
        await expect(output(page)).toContainText('65536Ki');
        await check(page,false);
        await command(page,'kubectl set resources deploy/recursos --requests=cpu=0.1,memory=65536Ki --limits=cpu=200m,memory=256Mi');
        await check(page,false);
        await command(page,'kubectl set resources deploy/recursos --limits=memory=128Mi');
      }else if(id==='rol'){
        await command(page,'kubectl create serviceaccount lectora');
        await command(page,'kubectl create role solo-consulta --verb=get,list,delete --resource=pods');
        await command(page,'kubectl create rolebinding lectura --role=solo-consulta --serviceaccount=default:lectora');
        await check(page,false);
        await command(page,'kubectl delete role solo-consulta');
        await command(page,'kubectl delete rolebinding lectura');
        await command(page,'kubectl delete serviceaccount lectora');
        await solve(page);
        await command(page,'kubectl auth can-i delete pods --as=system:serviceaccount:default:lectora');
        await expect(output(page).getByText('yes',{exact:true})).toHaveCount(1);
        await expect(output(page).getByText('no',{exact:true})).toHaveCount(1);
      }else if(id==='pvc'){
        await solve(page,source=>source.replace('ReadWriteOnce','ReadWriteMany'));
        await check(page,false);
        await command(page,'kubectl delete pvc datos-ligeros');
        await solve(page,source=>source.replace('[ReadWriteOnce]','\n  - ReadWriteOnce'));
      }else if(id==='ingress'){
        await command(page,'kubectl create ingress entrada --rule=otro.curso.test/*=web:80');
        await check(page,false);
        await command(page,'kubectl delete ingress entrada');
        await solve(page);
      }else await solve(page);
      await check(page,true);
    });
  }
  await page.reload();
  await ready(page);
  await exercise(page,20,'taint');
  await check(page,true);
  await expect(page.locator('#chal-select option:checked')).toContainText('Resuelta');
  await command(page,'kubectl taint nodes worker-1 reservado-');
  await check(page,false);
  expect(vmRequests).toEqual([]);
  expect(errors).toEqual([]);
});

test('El repaso mantiene reloj, tareas y resultado separados de la simulación anterior',async({page})=>{
  const clock=page.locator('#exam-clock');
  page.on('dialog',dialog=>dialog.accept());
  await page.goto(lab);
  await page.getByRole('button',{name:'Modo examen'}).click();
  await expect(page.getByText('Simulacro CKA real avanzado.',{exact:false})).toBeVisible();
  await page.getByRole('link',{name:'Repaso cronometrado simulado'}).click();
  await ready(page);
  await expect(page.locator('#chal-select option')).toHaveCount(6);
  await expect(page.locator('#chal-check')).toBeHidden();
  await expect(page.locator('#chal-solution')).toBeHidden();
  await page.locator('#exam-finish').click();
  await expect(clock).toHaveText('Resultado: 0%');
  await page.locator('#exam-start').click();
  await ready(page);
  await command(page,'kubectl create namespace herramientas');
  await command(page,'kubectl -n herramientas create serviceaccount inventario');
  await page.selectOption('#chal-select','2');
  const initial=await clock.textContent();
  await expect(clock).not.toHaveText(initial);
  await page.reload();
  await ready(page);
  await expect(clock).not.toHaveText(initial);
  await expect(page.locator('#chal-select')).toHaveValue('2');
  await page.locator('#exam-finish').click();
  await expect(clock).toHaveText('Resultado: 17%');
  await page.reload();
  await ready(page);
  await expect(clock).toHaveText('Último resultado · 17%');
  await page.getByRole('link',{name:'Modo práctica'}).click();
  await ready(page);
  await command(page,'kubectl get namespaces');
  await expect(output(page)).not.toContainText('herramientas');
  await page.goto('/terminal.html?mode=kubernetes&exam=1&enter=1');
  await ready(page);
  await expect(page.locator('#chal-select option')).toHaveCount(18);
  await expect(page.locator('#exam-finish')).toBeVisible();
});

test('Kubernetes ligero en móvil permite entrar, practicar y volver al entorno real @mobile',async({page})=>{
  await page.goto(lab);
  await page.getByRole('link',{name:'Abrir práctica simulada ligera'}).click();
  await ready(page);
  await expect(page.locator('#term-heading')).toHaveText('Kubernetes · Simulado ligero');
  await exercise(page,14,'cuenta');
  await check(page,false);
  await solve(page);
  await check(page,true);
  const fits=await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);
  expect(fits).toBe(true);
  await page.getByRole('link',{name:'Usar el laboratorio real'}).click();
  await expect(page.locator('#enter-lab')).toBeVisible();
});
