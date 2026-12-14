import {createLabStartup} from '../../lab-startup.mjs?v=20261214';

const status = document.getElementById('cluster-status');
const nodes = document.getElementById('nodes');
const error = document.getElementById('exam-error');
const exam = document.documentElement.dataset.ckaExam === 'true';
const english = exam && new URLSearchParams(location.search).get('lang') === 'en';
const say = (es, en) => english ? en : es;

if (status && nodes) {
  const view = createLabStartup(status.parentElement);
  const {phase,actions} = view;
  const examSave = document.getElementById('save-exam');
  const examFallback = document.getElementById('simulated-exam-link');
  const fallback = examFallback || document.createElement('a');
  const fallbackSlot = examFallback?.parentElement;
  if (!examFallback) {
    fallback.href = '/terminal.html?mode=kubernetes&perfil=ligero';
    fallback.textContent = 'Usar el simulador';
    actions.append(fallback);
  }
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.hidden = true;
  retry.textContent = say('Volver a intentar', 'Retry');
  retry.onclick = () => location.reload();
  actions.append(retry);

  let interval;
  let done = false;
  const originalLive = status.getAttribute('aria-live');

  function setPhase(text) {
    if (phase.textContent !== text) phase.textContent = text;
  }

  function end(failed) {
    clearInterval(interval);
    interval = undefined;
    done = true;
    if (originalLive === null) status.removeAttribute('aria-live');
    else status.setAttribute('aria-live',originalLive);
    status.hidden = failed;
    view.stop({keep:failed,failed});
    retry.hidden = !failed;
    if (failed) setPhase(say('El arranque se ha detenido. Tus guardados se conservan.', 'Startup stopped. Your saved sessions are kept.'));
    else if (fallbackSlot) {
      fallbackSlot.append(fallback);
      fallbackSlot.hidden = false;
    }
  }

  function update() {
    const message = status.textContent.trim();
    if (!interval && !done && /^(Recuperando (?:cka-cp1|tu intento)|Restoring your attempt|Abriendo el simulacro|Opening the mock exam)/.test(message)) {
      status.hidden = true;
      status.setAttribute('aria-live','off');
      if (fallbackSlot) {
        actions.prepend(fallback);
        fallbackSlot.hidden = true;
      }
      interval = setInterval(update, 350);
    }
    if (!interval) return;
    const machineWindows = [...(globalThis.kubeDebianClusterNodes?.values() || [])].map(node => node.window);
    const consolesOpen = machineWindows.length > 0 && machineWindows.every(node => {
      const state = node.kubeDebianSnapshot;
      return state?.terminalOpened && state.idle;
    });
    if (error?.textContent.trim() || globalThis.kubeDebianClusterErrors?.length || /^La entrada rápida no ha superado/.test(message)) {
      end(true);
      return;
    }
    const manual = globalThis.kubeDebianClusterProfile?.scenarioId === 'montaje-cluster';
    if (consolesOpen && (globalThis.kubeDebianClusterReady || manual) && (!exam || globalThis.ckaExam?.attempt && !examSave.disabled)) {
      end(false);
      return;
    }

    const downloading = /^Descargando (?:la |el )?(?:base|examen).*?(\d+)\s*%$/.exec(message);
    if (downloading && Number(downloading[1]) < 100) {
      view.show(say('Descargando los archivos del laboratorio', 'Downloading lab files'),Number(downloading[1]));
    } else {
      view.show();
      if (/^(Descargando |Verificando )/.test(message)) setPhase(say('Verificando y preparando los archivos', 'Verifying and preparing the files'));
      else if (/^(cka-[\w-]+)\s*·/.test(message)) setPhase(say('Arrancando ', 'Starting ') + message.split('·')[0].trim());
      else if (/^(Esperar|Comprobar|Consultar).*?(API|nodos|clúster)/.test(message)) setPhase(say('Comprobando la disponibilidad del clúster', 'Checking cluster availability'));
      else if (exam && globalThis.ckaExam?.attempt && examSave.disabled) setPhase(say('Guardando el primer estado del intento', 'Saving the initial exam state'));
      else setPhase(exam ? say('Preparando el simulacro', 'Preparing the mock exam') : 'Preparando el laboratorio');
    }
  }

  const observer = new MutationObserver(update);
  observer.observe(status,{childList:true,characterData:true,subtree:true});
  if (error) observer.observe(error,{childList:true,characterData:true,subtree:true});
  addEventListener('pagehide',() => clearInterval(interval));
  addEventListener('pageshow',event => {
    if (event.persisted && interval) {
      interval = setInterval(update,350);
      update();
    }
  });
  update();
}
