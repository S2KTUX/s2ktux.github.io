import { test, expect } from '@playwright/test';

async function openExam(page) {
  await page.route('**/laboratorios/linux-real/v86-test.html?*', route => route.fulfill({
    contentType: 'text/html',
    body: `<!doctype html><button>Trabajar en la máquina</button><script type="module">
      import {LinuxExamSessions,packExamMachine} from './v86-exam-sessions.mjs';
      import {examQuestions} from './v86-exam-data.mjs';
      const params=new URLSearchParams(location.search),attempt=params.get('exam'),id=params.get('node');
      const identity=id.repeat(64),sessions=new LinuxExamSessions();
      const post=(kind,values={})=>parent.postMessage({kind:'s2ktux-exam-'+kind,attempt,...values},location.origin);
      let dirty=0,frozen=false,booted=false,sealed=params.get('sealed')==='1';
      const button=document.querySelector('button');
      button.onclick=()=>{if(!sealed&&!frozen){dirty++;post('activity');}};
      if(params.has('resume')){
        const record=await sessions.machine(attempt,params.get('resume'),id);
        dirty=new Uint8Array(await sessions.unpack(record,identity))[0];
        button.textContent='Recuperados '+dirty+' cambios';
      }
      window.actions=[];
      window.addEventListener('message',async ({source,data})=>{
        if(source!==parent||data.attempt!==attempt)return;
        window.actions.push(data.action);
        let result={},error;
        try{
          switch(data.action){
            case 'freeze':frozen=true;break;
            case 'snapshot':
              if(!frozen||window.failSnapshot)throw Error('Captura interrumpida');
              result=await packExamMachine(identity,new Uint8Array([dirty]).buffer,'');
              break;
            case 'thaw':sealed||=data.sealed;frozen=false;break;
            case 'lock':sealed=true;result={available:true};break;
            case 'reboot':
              if(window.failBoot)throw Error('La máquina no volvió después de reiniciar.');
              booted=true;result={rebooted:true};break;
            case 'check':
              if(!booted)throw Error('Se intentó puntuar antes de reiniciar.');
              result={results:examQuestions.find(q=>q.id===data.id).checks.map(([label])=>({label,ok:true}))};
              break;
          }
        }catch(e){error=e.message;}
        post('result',{requestId:data.requestId,result,error});
      });
      post('ready');
    </script>`,
  }));
  page.on('dialog', dialog => dialog.accept());
  await page.goto('/laboratorios/linux-real/examen.html');
  await page.locator('#exam-start').click();
  await expect(page.locator('#exam-save')).toBeEnabled();
}

const node = (page, id) => page.frame({url: new RegExp('node=' + id + '&')});
const work = page => page.frameLocator('iframe:not([hidden])').getByRole('button');
const settings = page => page.evaluate(async () => {
  const {LinuxExamSessions} = await import('/laboratorios/linux-real/v86-exam-sessions.mjs');
  const record = await new LinuxExamSessions().read();
  if (!record) return null;
  const {attempt,revision,selected,indices,mode,remainingMs,nodes} = record;
  return {attempt,revision,selected,indices,mode,remainingMs,nodes:nodes.map(({id,touched})=>({id,touched}))};
});

test('Linux · el intento conserva las dos máquinas, la pregunta y el tiempo', async ({page}) => {
  await openExam(page);
  await work(page).click();
  await page.locator('[data-exam-node="2"]').click();
  await page.locator('#exam-machine-start').click();
  await expect(page.locator('#exam-save')).toBeEnabled();
  await work(page).click();
  await page.locator('#question-next').click();
  const room = new URL(node(page,'1').url()).searchParams.get('room');
  await page.locator('#exam-save').click();
  await expect(page.locator('#exam-status')).toContainText('Intento guardado');
  const saved = await settings(page);
  expect(saved.nodes).toEqual([{id:'1',touched:true},{id:'2',touched:true}]);
  expect(saved.indices['2']).toBe(1);
  expect(saved.remainingMs).toBeGreaterThan(10790000);
  expect(saved.remainingMs).toBeLessThanOrEqual(10800000);
  await node(page,'2').evaluate(() => { window.failSnapshot=true; });
  await page.locator('#exam-save').click();
  await expect(page.locator('#exam-status')).toContainText('Se conserva el guardado anterior');
  expect((await settings(page)).revision).toBe(saved.revision);
  await page.reload();
  await page.locator('#exam-resume').click();
  await expect(page.locator('#exam-status')).toContainText('Intento recuperado');
  await expect(page.locator('#question-select')).toHaveValue('1');
  await expect(work(page)).toHaveText('Recuperados 1 cambios');
  expect(new URL(node(page,'1').url()).searchParams.get('room')).not.toBe(room);
  expect(await settings(page)).toEqual(saved);
  await page.locator('[data-exam-node="1"]').click();
  await expect(work(page)).toHaveText('Recuperados 1 cambios');
  await page.locator('#exam-finish').click();
  await expect(page.locator('#exam-score')).toContainText('300/300');
  expect(await settings(page)).toBeNull();
});

test('Linux · un reinicio fallido deja la corrección pendiente y conserva el respaldo', async ({page}) => {
  await openExam(page);
  await work(page).click();
  await node(page,'1').evaluate(() => { window.failBoot=true; });
  await page.locator('#exam-finish').click();
  await expect(page.locator('#exam-verdict')).toHaveAttribute('data-result','unverified');
  const calls = await node(page,'1').evaluate(() => window.actions);
  expect(calls).toEqual(['freeze','snapshot','thaw','lock','reboot']);
  expect((await settings(page)).mode).toBe('grading');
  await page.reload();
  await page.locator('#exam-return').click();
  await expect(page.locator('#exam-status')).toContainText('Intento recuperado');
  expect(new URL(node(page,'1').url()).searchParams.has('sealed')).toBe(false);
  await page.reload();
  await expect(page.locator('#exam-resume')).toHaveText('Reanudar corrección');
  await page.locator('#exam-resume').click();
  await expect(page.locator('#exam-verdict')).toHaveAttribute('data-result','failed');
  await expect(page.locator('#exam-report [data-result="correct"]')).toHaveCount(13);
  expect(await settings(page)).toBeNull();
});
