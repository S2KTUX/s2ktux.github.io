import assert from 'node:assert/strict';
import {guide,installGuide} from '../laboratorios/lab-command-welcome.mjs';
import {practiceWelcomeCommand} from '../laboratorios/linux-real/v86-guest-console.mjs';
import {realLinuxWelcome,simulatedLinuxWelcome} from '../laboratorios/linux-welcome.mjs';

for(const intro of [realLinuxWelcome,simulatedLinuxWelcome]){
 assert.equal(intro.length,2);
 assert.match(intro.join(' '),/Escribe bienvenida/);
}
for(const mode of ['linux','docker','kubernetes']){
 for(const simulated of [true,false]){
  const lines=guide(mode,{simulated});
  assert.match(lines[0],simulated?/Simulador/:/Entorno real/);
  assert.ok(lines.filter(x=>x.startsWith('  ')).length>=10);
  assert.ok(lines.filter(x=>!x.startsWith('  ')).length>=4);
 }
 const command=installGuide(mode);
 assert.match(command,/! command -v bienvenida/);
 assert.match(command,/test ! -L .*bienvenida/);
 assert.match(command,/set -C/);
 assert.ok(command.length<3100);
 const file=Buffer.from(command.split('printf %s ')[1].split(' ')[0],'base64').toString('utf8');
 assert.ok(file.startsWith('#!/bin/sh\n'));
 for(const text of guide(mode))assert.ok(file.includes(text));
}
assert.doesNotMatch(guide('kubernetes',{worker:true}).filter(x=>x.startsWith('  ')).join('\n'),/kubectl/);
assert.match(guide('kubernetes',{worker:true}).join('\n'),/crictl ps/);
assert.doesNotMatch(practiceWelcomeCommand(false),/chmod| > /);
console.log('Guías de práctica: saludos, ejemplos por entorno, nodo de trabajo y conservación de comandos propios.');

assert.ok(guide('linux',{simulated:true}).some(line=>line.includes('systemctl status crond ')));
