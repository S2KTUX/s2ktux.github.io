import assert from 'node:assert/strict';
import { readFileSync, statSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
const root = new URL('../', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');
const deployment = JSON.parse(read('laboratorios/linux-real/deployment.json'));
// La entrada del menú conserva sus metadatos y la segunda habilita el examen incrustado.
// Ambas deben servir la misma interfaz y cargar las mismas revisiones de CSS y JS.
const practiceUI=name=>read('laboratorios/linux-real/'+name).split('<link rel="stylesheet" href="/fonts.css').at(1);
assert.ok(practiceUI('index.html'));
assert.equal(practiceUI('index.html'),practiceUI('v86-test.html'));
assert.equal(deployment.replacesCurrentTerminal, true);
assert.equal(deployment.imageSha256, '95d428c63c01967ef44e573955c3f05d25fb6fa7db363584551b3754851f7c97');
assert.deepEqual(deployment.modifications.map(item => item.path).sort(), ['CHULETA_LINUX_REAL.html', 'GUIA_CURSO_LABORATORIO.html', 'PRACTICAS_V86.html', 'index.html', 'licencias/LEEME.html', 'licencias/LEEME.md', 'v86-check-runner.mjs', 'v86-course-exercises.mjs', 'v86-exercise-panel.mjs', 'v86-exercises.mjs', 'v86-extra-exercises.mjs', 'v86-sessions.mjs', 'v86-test.html', 'v86-test.mjs']);
assert.deepEqual(deployment.removedDocumentation.map(item=>item.path).sort(),['CHULETA_LINUX_REAL.md','COMO_SE_PUBLICA.md','ENTREGA_LINUX_REAL.md','ESTADO_VALIDACION.md','GUIA_CURSO_LABORATORIO.md','PRACTICAS_V86.md']);
for(const item of deployment.removedDocumentation){assert.equal(existsSync(new URL('laboratorios/linux-real/'+item.path,root)),false);assert.match(item.before,/^[0-9a-f]{64}$/);}
assert.deepEqual(deployment.addedFiles.map(item => item.path).sort(), ['examen.html', 'linux-real.css', 'v86-boot-log.mjs', 'v86-clipboard.mjs', 'v86-ethernet-internet.mjs', 'v86-exam-console.mjs', 'v86-exam-data.mjs', 'v86-exam-fixtures.mjs', 'v86-exam-sessions.mjs', 'v86-exam-setup.mjs', 'v86-exam.mjs', 'v86-guest-console.mjs', 'v86-network.mjs', 'v86-restart.mjs']);
assert.deepEqual(deployment.inheritedAdjustments.map(item=>item.path).sort(),['licencias/softfloat-con-avisos.c','vendor/LICENSE-xterm.txt','vendor/xterm.css','vendor/xterm.mjs']);
for (const item of [...deployment.modifications, ...deployment.addedFiles,...deployment.inheritedAdjustments]) assert.equal(createHash('sha256').update(readFileSync(new URL('laboratorios/linux-real/' + item.path, root))).digest('hex'), item.sha256);
for (const path of ['index.html', 'v86-test.html', 'v86-test.mjs', 'GUIA_CURSO_LABORATORIO.html', 'CHULETA_LINUX_REAL.html', 'PRACTICAS_V86.html']) assert.ok(statSync(new URL('laboratorios/linux-real/' + path, root)).size > 0);
assert.match(read('terminal.html'), /<a\b[^>]*data-pick-mode="linux"[^>]*href="\/laboratorios\/linux-real\/"/);
assert.doesNotMatch(read('terminal.html'), /Probar Linux real/);
assert.match(read('sw.js'), /pathname\.startsWith\('\/laboratorios\/linux-real\/'\)\) return/);
assert.match(read('laboratorios/linux-real/licencias/LEEME.html'), /releases\/download\/linux-real-beta-2026-10-08/);
assert.doesNotMatch(read('laboratorios/linux-real/licencias/LEEME.html'), /Ese paso de publicación no se ha realizado/);
const licencePage=read('laboratorios/linux-real/licencias/LEEME.html').replaceAll('\r\n','\n');
assert.doesNotMatch(licencePage, /<style\b|rel=["']stylesheet|<script\b/i, 'Las licencias se muestran como un documento sencillo, sin el estilo del prototipo');
assert.equal(createHash('sha256').update(licencePage.match(/<body>([\s\S]*?)<\/body>/)[1]).digest('hex'),'762d4a4225fffd8a8d44991fd3dc70b774b8ee6f83c247ce93fa901d412775e6','El contenido y los enlaces de procedencia y licencias se conservan íntegros');
console.log('✓ Linux real: entrada principal, alternativa simulada conservada, paquete validado y sin caché del shell general.');
