import {createCheckRunner,atShellPrompt} from './v86-check-runner.mjs?v=20261009-intuitive';
import {shellQuote} from './v86-exercises.mjs?v=20261009-intuitive';

// Los avisos del arranque pueden llegar divididos entre bloques de salida.
// Detectar únicamente los marcadores nuevos, no repetir uno que siga en la cola.
export function createExamBootDetector(onBoot){
  let tail='';
  return text=>{const previous=tail.length,combined=tail+text;for(const match of combined.matchAll(/GNU\s+GRUB|reboot:\s*Restarting system/g))if(match.index+match[0].length>previous)onBoot();tail=combined.slice(-64);};
}

// Segunda TTY real, únicamente en las máquinas desechables del examen.
// No escribe en el editor, login o comando que esté usando el alumno.
export function createExamConsole(vm,{restored=false}={}){
  const cpu=vm.v86.cpu;
  if(restored){
    if(!cpu.devices.uart1)throw Error('No se ha recuperado la consola de comprobación.');
  }else{
    if(cpu.devices.uart1)throw Error('La consola de comprobación ya existe.');
    cpu.devices.uart1=new cpu.devices.uart0.constructor(cpu,0x2f8,vm.emulator_bus);
  }
  let transcript='',bootGeneration=0;
  const send=text=>{for(const byte of new TextEncoder().encode(text))vm.bus.send('serial1-input',byte);};
  const runner=createCheckRunner(send,()=>atShellPrompt(transcript),300000);
  vm.add_listener('serial1-output-byte',byte=>{
    const text=String.fromCharCode(byte);transcript=(transcript+text).slice(-12000);runner.receive(text);
  });
  const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const reconnect=async(timeout=5000)=>{
    if(!atShellPrompt(transcript)){send('\n');const deadline=Date.now()+timeout;while(!atShellPrompt(transcript)&&Date.now()<deadline)await delay(100);}
    return atShellPrompt(transcript);
  };
  const bootId=async()=>{
    const response=await runner.run({checks:[],observations:[['Arranque','cat /proc/sys/kernel/random/boot_id']]});
    const value=response.observations[0]?.text.trim();
    if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value||''))throw Error('No se pudo identificar el arranque de Linux.');
    return value;
  };
  const bootComplete=async()=>{
    const response=await runner.run({checks:[],observations:[['Estado de arranque',
      'systemctl is-system-running; systemctl is-active multi-user.target',
    ]]});
    const [state,target]=response.observations[0]?.text.trim().split('\n')||[];
    if(state==='maintenance')throw Error('Linux arrancó en modo de mantenimiento.');
    return ['running','degraded'].includes(state)&&target==='active';
  };
  return {
    run:exercise=>runner.run(exercise),
    ready:()=>atShellPrompt(transcript),
    invalidate:()=>{transcript='';bootGeneration++;},
    reconnect,
    restart:async()=>{
      if(!await reconnect())throw Error('Linux no está disponible para reiniciar desde la consola de comprobación.');
      const previous=await bootId(),generation=bootGeneration,deadline=Date.now()+900000;
      send('sync && systemctl --no-block reboot\n');
      while(bootGeneration===generation&&Date.now()<deadline)await delay(200);
      let confirmed=false;
      while(bootGeneration!==generation&&Date.now()<deadline){
        if(await reconnect()){
          confirmed||=await bootId()!==previous;
          // La consola independiente puede aparecer antes que los montajes,
          // la red y otros servicios. Un arranque degradado sí es evaluable.
          if(confirmed&&await bootComplete())return;
        }
        await delay(3000);
      }
      throw Error('Linux no completó el arranque antes de la corrección.');
    },
    wait:async(timeout=30000)=>{
      const start=Date.now();
      while(!atShellPrompt(transcript)){
        if(Date.now()-start>timeout)throw Error('La consola de comprobación no está disponible.');
        await new Promise(resolve=>setTimeout(resolve,100));
      }
    },
  };
}

export function examConsoleSetupCommand(){
  const typeSerial=`import os,fcntl,struct
fd=os.open('/dev/ttyS1',os.O_RDWR|os.O_NONBLOCK|os.O_NOCTTY)
s=bytearray(60)
fcntl.ioctl(fd,0x541e,s,True)
struct.pack_into('<i',s,0,4)
fcntl.ioctl(fd,0x541f,s)
os.close(fd)`;
  const unit=`[Unit]
Description=Consola de comprobacion del examen
[Service]
ExecStart=/usr/bin/runcon unconfined_u:unconfined_r:unconfined_t:s0-s0:c0.c1023 /bin/bash --noprofile --norc -i
Environment="PS1=V86TEST# "
Environment=TERM=dumb
StandardInput=tty
StandardOutput=tty
StandardError=tty
TTYPath=/dev/ttyS1
TTYReset=yes
Restart=always
KillSignal=SIGHUP
TimeoutStopSec=3
[Install]
WantedBy=multi-user.target
`;
  return '/bin/sh -c '+shellQuote([
    'set -e', 'python3 -c '+shellQuote(typeSerial),
    'printf %s '+shellQuote(unit)+' > /etc/systemd/system/lab-exam-console.service',
    'restorecon /etc/systemd/system/lab-exam-console.service',
    'systemctl daemon-reload','systemctl enable --now lab-exam-console.service',
  ].join('\n'));
}
