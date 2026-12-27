import {rootCronCheck} from './linux-cron-check.mjs';
import {linuxExamPractice} from './linux-exam-practice.mjs?v=20261020';
// Solo contenido del curso RHCSA 9. Las comprobaciones consultan el resultado.
// Las tareas de examen se conservan aparte; no son las 22 del modo examen.
const q=s=>"'"+s.replaceAll("'","'\\''")+"'";
const text=(path,value)=>'test -f '+path+' && test "$(cat '+path+')" = '+q(value);
const item=(id,goal,solution,check)=>({id,goal,solution,checks:typeof check==='string'?[[goal,check]]:check});
const file=(id,path,value,goal,solution)=>({...item(id,goal,solution||'echo '+q(value)+' > '+path,text(path,value)),fileExpectation:{path,value},
 checks:[['Existe el archivo '+path,'test -f '+path],['Contenido de '+path,text(path,value)]],
 checkFeedback:[{failed:'No existe el archivo '+path+'.'},{failed:'El archivo '+path+' debe contener '+(value.includes('\n')?'estas líneas, en este orden: '+value.split('\n').map(line=>'«'+line+'»').join(', '):'«'+value+'»')+'.',dependsOn:0}]});
const newTasks=[
 file('salida-i','/root/salida.txt','Hola','Guarda Hola en /root/salida.txt y comprueba su contenido.'),
 file('salida-ii','/root/salida-dos.txt','Primera\nSegunda','Guarda Primera y Segunda en dos líneas de /root/salida-dos.txt, sin perder la primera al añadir la segunda.',"echo Primera > /root/salida-dos.txt\necho Segunda >> /root/salida-dos.txt\ncat /root/salida-dos.txt"),
 file('grep-i','/root/errores.txt','ERROR disco','Crea /root/eventos.txt con INFO inicio y ERROR disco en dos líneas. Guarda solo la línea de error en /root/errores.txt.',"printf 'INFO inicio\\nERROR disco\\n' > /root/eventos.txt\ngrep ERROR /root/eventos.txt > /root/errores.txt"),
 file('grep-ii','/root/errores-filtrados.txt','ERROR 12','Crea /root/eventos-filtro.txt con ERROR 12, ERROR abc y INFO 12, en ese orden y en líneas separadas. Guarda solo ERROR seguido de un número en /root/errores-filtrados.txt.',"printf 'ERROR 12\\nERROR abc\\nINFO 12\\n' > /root/eventos-filtro.txt\ngrep -E '^ERROR [0-9]+$' /root/eventos-filtro.txt > /root/errores-filtrados.txt"),
 item('clave-i','Crea una clave SSH Ed25519 en /root/.ssh/aprendizaje, sin contraseña. No compartas la clave privada.',"mkdir -p /root/.ssh\nssh-keygen -t ed25519 -f /root/.ssh/aprendizaje -N ''",'test -f /root/.ssh/aprendizaje && ssh-keygen -y -f /root/.ssh/aprendizaje | cut -d " " -f1,2 > /tmp/rhcsa-clave-publica && cut -d " " -f1,2 /root/.ssh/aprendizaje.pub | cmp -s - /tmp/rhcsa-clave-publica'),
 item('su-i','Crea practica-su con directorio personal. Entra en su sesión de login, guarda su nombre de usuario en /home/practica-su/quien.txt y vuelve a root.',"useradd -m -s /bin/bash practica-su\nsu - practica-su\nwhoami > ~/quien.txt\nexit",text('/home/practica-su/quien.txt','practica-su')+' && test "$(stat -c %U /home/practica-su/quien.txt)" = practica-su'),
 item('su-ii','Crea sesion con Bash y directorio personal. Inicia su sesión de login, guarda su directorio actual en /home/sesion/directorio.txt y vuelve a root.',"useradd -m -s /bin/bash sesion\nsu - sesion\npwd > ~/directorio.txt\nexit",text('/home/sesion/directorio.txt','/home/sesion')+' && test "$(stat -c %U /home/sesion/directorio.txt)" = sesion'),
 item('tar-i','Crea /root/dato-tar.txt con Copia. Agrúpalo en /root/copia.tar, conservando ese nombre dentro del archivo.',"echo Copia > /root/dato-tar.txt\ntar -cf /root/copia.tar -C /root dato-tar.txt\ntar -tf /root/copia.tar",'test "$(tar -xOf /root/copia.tar dato-tar.txt)" = Copia'),
 item('tar-ii','Crea /root/caja con uno.txt (Uno) y dos.txt (Dos). Guarda el directorio completo en /root/caja.tar.gz con compresión gzip.',"mkdir -p /root/caja\necho Uno > /root/caja/uno.txt\necho Dos > /root/caja/dos.txt\ntar -czf /root/caja.tar.gz -C /root caja",'gzip -t /root/caja.tar.gz && test "$(tar -xOzf /root/caja.tar.gz caja/uno.txt)" = Uno && test "$(tar -xOzf /root/caja.tar.gz caja/dos.txt)" = Dos'),
 file('vi-i','/root/nota-vi.txt','Mi primera nota','Crea /root/nota-vi.txt con el texto Mi primera nota usando el editor de texto.',"vi /root/nota-vi.txt\n# Pulsa i y escribe: Mi primera nota\n# Pulsa Esc, escribe :wq y pulsa Enter."),
 file('vi-ii','/root/nota-editada.txt','Servidor\nEstado: activo','Crea /root/nota-editada.txt con Servidor y Estado: pendiente en dos líneas. Edita solo la segunda línea para que diga Estado: activo.',"printf 'Servidor\\nEstado: pendiente\\n' > /root/nota-editada.txt\nvi /root/nota-editada.txt\n# Cambia pendiente por activo, conserva la primera línea y guarda con :wq."),
 item('archivos-ii','Crea /root/organizar/borrador.txt con Pendiente. Cópialo como copia.txt, mueve el original a final.txt y elimina solo la copia.',"mkdir -p /root/organizar\necho Pendiente > /root/organizar/borrador.txt\ncp /root/organizar/borrador.txt /root/organizar/copia.txt\nmv /root/organizar/borrador.txt /root/organizar/final.txt\nrm /root/organizar/copia.txt",text('/root/organizar/final.txt','Pendiente')+' && test ! -e /root/organizar/copia.txt && test ! -e /root/organizar/borrador.txt'),
 item('enlaces-i','Crea /root/origen.txt con Original y un enlace simbólico /root/acceso.txt que apunte a él.',"echo Original > /root/origen.txt\nln -s /root/origen.txt /root/acceso.txt\nls -l /root/acceso.txt",'test -L /root/acceso.txt && test "$(readlink -f /root/acceso.txt)" = /root/origen.txt && '+text('/root/origen.txt','Original')),
 item('enlaces-ii','Crea /root/base-enlace.txt con Compartido y un enlace físico /root/copia-enlace.txt. Cambia el contenido desde el segundo nombre a Actualizado; ambos nombres deben seguir mostrando el mismo archivo.',"echo Compartido > /root/base-enlace.txt\nln /root/base-enlace.txt /root/copia-enlace.txt\necho Actualizado > /root/copia-enlace.txt\nls -li /root/base-enlace.txt /root/copia-enlace.txt",'test ! -L /root/copia-enlace.txt && test "$(stat -c %i /root/base-enlace.txt)" = "$(stat -c %i /root/copia-enlace.txt)" && '+text('/root/base-enlace.txt','Actualizado')),
 item('rpm-i','Instala lab-base desde el repositorio local. Guarda la versión mostrada por RPM en /root/base-rpm.txt.', 'dnf install lab-base\nrpm -q lab-base > /root/base-rpm.txt\ncat /root/base-rpm.txt','rpm -q lab-base > /tmp/rhcsa-rpm-esperado && cmp -s /root/base-rpm.txt /tmp/rhcsa-rpm-esperado'),
 item('rpm-ii','Instala lab-base. Guarda su lista de archivos en /root/lab-base-archivos.txt y verifica el paquete instalado.', 'dnf install lab-base\nrpm -ql lab-base > /root/lab-base-archivos.txt\nrpm -V lab-base','rpm -q lab-base >/dev/null && rpm -ql lab-base > /tmp/rhcsa-rpm-esperado && cmp -s /root/lab-base-archivos.txt /tmp/rhcsa-rpm-esperado && rpm -V lab-base'),
 item('repos-ii','Configura un repositorio lab-otra-copia en /etc/yum.repos.d/otra-copia.repo con file:///srv/repos/lab-base, inicialmente deshabilitado y con verificación de firma. Usa la clave file:///srv/repos/RPM-GPG-KEY-lab.',"vi /etc/yum.repos.d/otra-copia.repo\n# Guarda este contenido:\n# [lab-otra-copia]\n# name=Copia local\n# baseurl=file:///srv/repos/lab-base\n# enabled=0\n# gpgcheck=1\n# gpgkey=file:///srv/repos/RPM-GPG-KEY-lab\nrpm --import /srv/repos/RPM-GPG-KEY-lab\ndnf --disablerepo='*' --enablerepo=lab-otra-copia repolist",'python3 -c '+q('import configparser; c=configparser.ConfigParser(); c.read("/etc/yum.repos.d/otra-copia.repo"); s=c["lab-otra-copia"]; assert s["baseurl"]=="file:///srv/repos/lab-base" and not s.getboolean("enabled") and s.getboolean("gpgcheck") and s["gpgkey"]=="file:///srv/repos/RPM-GPG-KEY-lab"')),
 item('procesos-i','Inicia sleep 600 en segundo plano y guarda su PID en /root/proceso.txt. El proceso debe seguir activo.', 'sleep 600 &\necho $! > /root/proceso.txt\nps -p "$(cat /root/proceso.txt)"','pid=$(cat /root/proceso.txt) && test "$(ps -p "$pid" -o comm= | xargs)" = sleep'),
 item('prioridad-i','Inicia sleep 600 con prioridad nice 10 y guarda su PID en /root/nice.txt.', 'nice -n 10 sleep 600 &\necho $! > /root/nice.txt\nps -p "$(cat /root/nice.txt)" -o pid,ni,comm','pid=$(cat /root/nice.txt) && test "$(ps -p "$pid" -o ni= | xargs)" = 10 && test "$(ps -p "$pid" -o comm= | xargs)" = sleep'),
 item('target-i','Consulta el objetivo de arranque predeterminado y guarda su nombre en /root/target.txt.', 'systemctl get-default > /root/target.txt\ncat /root/target.txt','test "$(cat /root/target.txt)" = "$(systemctl get-default)"'),
 item('journal-i','Guarda los últimos diez registros de cron en /root/cron-journal.txt. En RHEL el servicio se llama crond.', 'journalctl -u cron -n 10 --no-pager > /root/cron-journal.txt\ncat /root/cron-journal.txt','test -s /root/cron-journal.txt && grep -Eq "cron|No entries" /root/cron-journal.txt'),
 item('servicio-i','Deja cron activo. En Debian el servicio se llama cron; en RHEL, crond.', 'systemctl start cron\nsystemctl is-active cron',[
  ['El servicio cron no está activo.', 'systemctl is-active --quiet cron'],
 ]),
 item('servicio-ii','Deja cron activo y habilitado. Deja apache2 detenido, sin cambiar su configuración.', 'systemctl enable --now cron\nsystemctl stop apache2\nsystemctl is-enabled cron',[
  ['El servicio cron no está activo.', 'systemctl is-active --quiet cron'],
  ['Cron no está habilitado para el próximo arranque.', 'systemctl is-enabled --quiet cron'],
  ['Apache2 sigue activo.', '! systemctl is-active --quiet apache2'],
 ]),
 item('grub-i','Consulta la configuración de arranque: guarda las líneas activas GRUB_TIMEOUT y GRUB_CMDLINE_LINUX de /etc/default/grub en /root/grub-opciones.txt.',"grep -E '^GRUB_(TIMEOUT|CMDLINE_LINUX)=' /etc/default/grub > /root/grub-opciones.txt\ncat /root/grub-opciones.txt",'test -s /root/grub-opciones.txt && grep -E "^GRUB_(TIMEOUT|CMDLINE_LINUX)=" /etc/default/grub | cmp -s - /root/grub-opciones.txt'),
 item('grub-ii','Configura el tiempo de espera de GRUB a 5 segundos en /etc/default/grub y regenera su configuración, sin cambiar otros parámetros.',"vi /etc/default/grub\n# Cambia la línea a GRUB_TIMEOUT=5.\nupdate-grub\n# En RHEL se usa grub2-mkconfig -o /boot/grub2/grub.cfg.",'grep -Fxq GRUB_TIMEOUT=5 /etc/default/grub && grep -Eq "set timeout=5|timeout=5" /boot/grub/grub.cfg'),
 item('dns-i','Añade una resolución local para web-practica.lab a 192.0.2.10. No cambies el DNS de la red.',"echo '192.0.2.10 web-practica.lab' >> /etc/hosts\ngetent hosts web-practica.lab",'getent hosts web-practica.lab | awk \'$1 == "192.0.2.10" {ok=1} END {exit !ok}\''),
 item('dns-ii','Añade 192.0.2.20 con nombre servidor-practica.lab y alias archivos-practica. Ambos nombres deben resolverse a esa dirección.',"echo '192.0.2.20 servidor-practica.lab archivos-practica' >> /etc/hosts\ngetent hosts servidor-practica.lab archivos-practica",'getent hosts servidor-practica.lab | awk \'$1 == "192.0.2.20" {ok=1} END {exit !ok}\' && getent hosts archivos-practica | awk \'$1 == "192.0.2.20" {ok=1} END {exit !ok}\''),
 item('grupo-i','Crea el grupo alumnos y comprueba que existe.', 'groupadd alumnos\ngetent group alumnos','getent group alumnos >/dev/null'),
 item('grupo-ii','Crea el grupo soporte y la cuenta tecnico con directorio personal. Añade soporte como grupo secundario de tecnico, sin cambiar su grupo principal.', 'groupadd soporte\nuseradd -m tecnico\nusermod -aG soporte tecnico\nid tecnico','id -nG tecnico | tr " " "\\n" | grep -Fxq soporte && test "$(id -gn tecnico)" != soporte && test -d /home/tecnico'),
 item('caducidad-i','Crea clave-practica con directorio personal. Configura un máximo de 90 días para su contraseña.', 'useradd -m clave-practica\nchage -M 90 clave-practica\nchage -l clave-practica','test "$(getent shadow clave-practica | cut -d: -f5)" = 90'),
 item('sudo-i','Crea operador con directorio personal. Permítele ejecutar /usr/bin/id como root mediante sudo sin contraseña, pero no le concedas todos los comandos.',"useradd -m operador\nvisudo -f /etc/sudoers.d/operador\n# Añade: operador ALL=(root) NOPASSWD: /usr/bin/id\nchmod 440 /etc/sudoers.d/operador\nsudo -l -U operador",'visudo -cf /etc/sudoers && sudo -l -U operador | grep -Eq "NOPASSWD: /usr/bin/id([[:space:]]|$)" && ! sudo -l -U operador | grep -Eq "NOPASSWD: ALL"'),
 {...item('modo-selinux-i','Solo consulta. Comprueba el modo actual de SELinux y guarda la salida en /root/selinux-modo.txt.', 'getenforce > /root/selinux-modo.txt\ncat /root/selinux-modo.txt','test -s /root/selinux-modo.txt && getenforce | cmp -s - /root/selinux-modo.txt'),observational:true},
 {...item('modo-selinux-ii','Solo consulta. Guarda las líneas de modo actual y modo configurado de sestatus en /root/selinux-arranque.txt.',"LC_ALL=C sestatus | grep -E '^(Current mode|Mode from config file):' > /root/selinux-arranque.txt\ncat /root/selinux-arranque.txt",'test -s /root/selinux-arranque.txt && LC_ALL=C sestatus | grep -E "^(Current mode|Mode from config file):" | cmp -s - /root/selinux-arranque.txt'),observational:true},
 item('contexto-i','Crea /var/www/html/practica-contexto.txt con Web. Aplica su contexto SELinux predeterminado.', 'echo Web > /var/www/html/practica-contexto.txt\nrestorecon -v /var/www/html/practica-contexto.txt\nls -Z /var/www/html/practica-contexto.txt',text('/var/www/html/practica-contexto.txt','Web')+' && matchpathcon -V /var/www/html/practica-contexto.txt'),
 item('puerto-i','Autoriza el puerto TCP 8091 como http_port_t en SELinux. Mantén Enforcing. No hace falta levantar una web.', 'semanage port -a -t http_port_t -p tcp 8091\nsemanage port -l | grep http_port_t','test "$(getenforce)" = Enforcing && semanage port -l | grep "^http_port_t" | grep -Eq "(^|[ ,])8091([ ,]|$)"'),
 item('booleano-i','Consulta httpd_can_network_connect y guarda su estado en /root/booleano.txt.', 'getsebool httpd_can_network_connect > /root/booleano.txt\ncat /root/booleano.txt','getsebool httpd_can_network_connect | cmp -s - /root/booleano.txt'),
 item('firewall-i','Permite HTTP de forma permanente en firewalld y aplícalo al estado actual.', 'systemctl enable --now firewalld\nfirewall-cmd --permanent --add-service=http\nfirewall-cmd --reload\nfirewall-cmd --query-service=http','firewall-cmd --query-service=http && firewall-cmd --permanent --query-service=http'),
 item('firewall-ii','Permite el puerto TCP 8083 de forma permanente y activa esa regla, sin eliminar las reglas existentes.', 'firewall-cmd --permanent --add-port=8083/tcp\nfirewall-cmd --reload\nfirewall-cmd --query-port=8083/tcp','firewall-cmd --query-port=8083/tcp && firewall-cmd --permanent --query-port=8083/tcp'),
 item('umask-ii','En una sesión de root con umask 027, crea /root/directorio-mascara y, dentro, dato.txt con Privado. Deben quedar con permisos 750 y 640 respectivamente.', 'umask 027\nmkdir /root/directorio-mascara\necho Privado > /root/directorio-mascara/dato.txt\nls -ld /root/directorio-mascara\nls -l /root/directorio-mascara/dato.txt\numask 022',text('/root/directorio-mascara/dato.txt','Privado')+' && test "$(stat -c %a /root/directorio-mascara)" = 750 && test "$(stat -c %a /root/directorio-mascara/dato.txt)" = 640'),
];

const diskNote='Usa solo /dev/sdb, el disco de prácticas. Empieza esta secuencia con el disco vacío; Reset permite volver a empezar. Nunca uses /dev/sda.';
const storage=[
 ['particion-i','En /dev/sdb vacío crea una tabla GPT y una partición desde 1 MiB hasta 257 MiB.', 'parted -s /dev/sdb mklabel gpt\nparted -s /dev/sdb mkpart practica1 1MiB 257MiB\npartprobe /dev/sdb\nlsblk /dev/sdb','test -b /dev/sdb1 && test "$(blkid -p -s PTTYPE -o value /dev/sdb)" = gpt && test "$(cat /sys/class/block/sdb1/start)" = 2048 && test "$(cat /sys/class/block/sdb1/size)" = 524288'],
 ['particion-ii','Conserva /dev/sdb1. Crea una segunda partición desde 257 MiB hasta 769 MiB. Elimínala y vuelve a crearla con esos mismos límites; al terminar deben existir ambas.', 'parted -s /dev/sdb mkpart practica2 257MiB 769MiB\nparted -s /dev/sdb rm 2\nparted -s /dev/sdb mkpart practica2 257MiB 769MiB\npartprobe /dev/sdb\nlsblk /dev/sdb','test -b /dev/sdb1 && test -b /dev/sdb2 && test "$(cat /sys/class/block/sdb1/start)" = 2048 && test "$(cat /sys/class/block/sdb1/size)" = 524288 && test "$(cat /sys/class/block/sdb2/start)" = 526336 && test "$(cat /sys/class/block/sdb2/size)" = 1048576'],
 ['pv-i','Después de crear las particiones, inicializa /dev/sdb1 como volumen físico para LVM.', 'pvcreate /dev/sdb1\npvs /dev/sdb1','pvs /dev/sdb1 >/dev/null'],
 ['pv-ii','Inicializa también /dev/sdb2 como PV. Conserva el PV existente en /dev/sdb1.', 'pvcreate /dev/sdb2\npvs','pvs /dev/sdb1 >/dev/null && pvs /dev/sdb2 >/dev/null'],
 ['vg-i','Con el PV /dev/sdb1 preparado, crea el grupo de volúmenes aprendizaje.', 'vgcreate aprendizaje /dev/sdb1\nvgs aprendizaje','test "$(pvs --noheadings -o vg_name /dev/sdb1 | xargs)" = aprendizaje'],
 ['vg-ii','Amplía aprendizaje con el PV /dev/sdb2, conservando /dev/sdb1.', 'vgextend aprendizaje /dev/sdb2\npvs\nvgs aprendizaje','test "$(pvs --noheadings -o vg_name /dev/sdb1 | xargs)" = aprendizaje && test "$(pvs --noheadings -o vg_name /dev/sdb2 | xargs)" = aprendizaje'],
 ['lv-i','En el VG aprendizaje crea el LV documentos de 64 MiB. No lo formatees todavía.', 'lvcreate -L 64M -n documentos aprendizaje\nlvs aprendizaje','test "$(blockdev --getsize64 /dev/aprendizaje/documentos)" = 67108864'],
 ['lv-ii','En aprendizaje crea temporal de 128 MiB y después elimínalo. documentos debe conservar sus 64 MiB.', 'lvcreate -L 128M -n temporal aprendizaje\nlvs aprendizaje\nlvremove /dev/aprendizaje/temporal\n# Confirma la eliminación de temporal.\nlvs aprendizaje','test "$(blockdev --getsize64 /dev/aprendizaje/documentos)" = 67108864 && ! lvs aprendizaje/temporal >/dev/null 2>&1'],
 ['fs-i','Formatea aprendizaje/documentos como ext4 y móntalo en /mnt/documentos. Escribe Conservado en /mnt/documentos/dato.', 'mkfs.ext4 /dev/aprendizaje/documentos\nmkdir -p /mnt/documentos\nmount /dev/aprendizaje/documentos /mnt/documentos\necho Conservado > /mnt/documentos/dato\nfindmnt /mnt/documentos',text('/mnt/documentos/dato','Conservado')+' && test "$(blkid -s TYPE -o value /dev/aprendizaje/documentos)" = ext4 && mountpoint -q /mnt/documentos'],
 ['fs-ii','Desmonta documentos y vuelve a montarlo en /mnt/documentos utilizando su UUID. El archivo dato debe conservarse.', 'umount /mnt/documentos\nblkid /dev/aprendizaje/documentos\nmount UUID="$(blkid -s UUID -o value /dev/aprendizaje/documentos)" /mnt/documentos\ncat /mnt/documentos/dato',text('/mnt/documentos/dato','Conservado')+' && mountpoint -q /mnt/documentos'],
 ['fstab-i','Añade a /etc/fstab el montaje de documentos en /mnt/documentos con su UUID y ext4. Debe quedar montado.', 'blkid /dev/aprendizaje/documentos\nvi /etc/fstab\n# Añade: UUID=<el UUID mostrado> /mnt/documentos ext4 defaults 0 2\nsystemctl daemon-reload\nmount -a\nfindmnt /mnt/documentos','uuid=$(blkid -s UUID -o value /dev/aprendizaje/documentos) && test -n "$uuid" && awk -v u="UUID=$uuid" \'$1==u && $2=="/mnt/documentos" && $3=="ext4" && $4 !~ /noauto/ {ok=1} END {exit !ok}\' /etc/fstab && mountpoint -q /mnt/documentos'],
 ['fstab-ii','Asigna al ext4 documentos la etiqueta DOCUMENTOS. Configura su montaje persistente por LABEL=DOCUMENTOS en lugar de UUID. No dupliques la entrada.', 'e2label /dev/aprendizaje/documentos DOCUMENTOS\nvi /etc/fstab\n# Sustituye la entrada anterior por:\n# LABEL=DOCUMENTOS /mnt/documentos ext4 defaults 0 2\nsystemctl daemon-reload\nmount -a\nfindmnt --verify','test "$(blkid -p -s LABEL -o value /dev/aprendizaje/documentos)" = DOCUMENTOS && awk \'$0 !~ /^#/ && $2=="/mnt/documentos" {n++; if($1=="LABEL=DOCUMENTOS" && $3=="ext4")ok=1} END {exit !(n==1 && ok)}\' /etc/fstab && mountpoint -q /mnt/documentos'],
 ['swap-i','Sin tocar las dos particiones anteriores, crea /dev/sdb3 desde 769 MiB hasta 897 MiB. Prepárala como swap y actívala.', 'parted -s /dev/sdb mkpart swap linux-swap 769MiB 897MiB\npartprobe /dev/sdb\nmkswap /dev/sdb3\nswapon /dev/sdb3\nswapon --show','test "$(blkid -s TYPE -o value /dev/sdb3)" = swap && swapon --noheadings --show=NAME | grep -Fxq /dev/sdb3'],
 ['swap-ii','Haz permanente la swap /dev/sdb3 mediante su UUID, conservando las entradas que ya tenga fstab.', 'blkid /dev/sdb3\nvi /etc/fstab\n# Añade: UUID=<UUID de sdb3> none swap defaults 0 0\nswapon -a\nswapon --show','uuid=$(blkid -s UUID -o value /dev/sdb3) && test -n "$uuid" && awk -v u="UUID=$uuid" \'$1==u && $3=="swap" && $4 !~ /noauto/ {ok=1} END {exit !ok}\' /etc/fstab && swapon --noheadings --show=NAME | grep -Fxq /dev/sdb3'],
 ['ampliar-i','Con documentos montado y su archivo dato intacto, amplía el LV y ext4 de 64 a 96 MiB sin perder datos.', 'lvextend -r -L 96M /dev/aprendizaje/documentos\ncat /mnt/documentos/dato\ndf -h /mnt/documentos','test "$(blockdev --getsize64 /dev/aprendizaje/documentos)" = 100663296 && '+text('/mnt/documentos/dato','Conservado')+' && test "$(df -B1 --output=size /mnt/documentos | tail -1 | xargs)" -gt 67108864'],
 ['ampliar-ii','Amplía documentos a 128 MiB y su ext4 sin desmontarlo. Debe conservar dato y el montaje persistente.', 'lvextend -L 128M /dev/aprendizaje/documentos\nresize2fs /dev/aprendizaje/documentos\ncat /mnt/documentos/dato\nfindmnt /mnt/documentos','test "$(blockdev --getsize64 /dev/aprendizaje/documentos)" = 134217728 && '+text('/mnt/documentos/dato','Conservado')+' && test "$(df -B1 --output=size /mnt/documentos | tail -1 | xargs)" -gt 100663296'],
];
for(const [id,goal,solution,check] of storage){
 const task={...item(id,goal,solution,check),note:diskNote};
 if(id.startsWith('fs-')||id.startsWith('ampliar-')){
  task.goal=task.goal.replaceAll('documentos','ficheros').replace('el montaje persistente','el montaje');
  task.solution=task.solution.replaceAll('documentos','ficheros');
  if(id==='fs-i'){task.goal='En aprendizaje crea el LV ficheros de 64 MiB. '+task.goal;task.solution='lvcreate -L 64M -n ficheros aprendizaje\n'+task.solution;}
  task.checks=task.checks.map(([,code])=>[task.goal,code.replaceAll('documentos','ficheros')]);
 }
 if(id.startsWith('fstab-')){
  task.note=diskNote+' Usa el LV documentos creado en Volúmenes lógicos · I. No necesita preparación automática.';
  if(id==='fstab-i'){
   task.goal='Sobre el LV documentos creado en el ejercicio de volúmenes lógicos, crea ext4 y configura su montaje en /mnt/documentos mediante UUID en /etc/fstab. Debe quedar montado.';
   task.solution='mkfs.ext4 /dev/aprendizaje/documentos\nmkdir -p /mnt/documentos\n'+task.solution;
  }
 }
 newTasks.push(task);
}

function script(id,goal,body,cases){
 const path='/usr/local/bin/'+id;
 // El corrector lee el script como root, pero lo prueba sin privilegios y con
 // límite de tiempo. No ejecuta código del alumno como administrador.
 const code='import subprocess; body=open('+JSON.stringify(path)+').read(); tests='+JSON.stringify(cases)+'; '+
 'results=[subprocess.run(["/bin/bash","-s","--",*args],input=body,text=True,capture_output=True,user="nobody",group="nogroup",cwd="/tmp",env={"PATH":"/usr/bin:/bin"},timeout=3) for args,out,rc in tests]; '+
 'assert all(r.stdout.strip()==out and r.returncode==rc for r,(_,out,rc) in zip(results,tests))';
 newTasks.push(item(id,goal+ ' Guarda el script en '+path+' y hazlo ejecutable.',"cat > "+path+" <<'EOF'\n#!/bin/bash\n"+body+"\nEOF\nchmod 755 "+path,'test -x '+path+' && bash -n '+path+' && python3 -c '+q(code)));
}
script('condicion-i','Si el primer argumento es listo, muestra OK; para otro valor, muestra NO.', 'if [ "$1" = listo ]; then\n  echo OK\nelse\n  echo NO\nfi',[[['listo'],'OK',0],[['otro'],'NO',0]]);
script('condicion-ii','Si el primer argumento es un número mayor que cero, muestra positivo. Para cero, muestra cero y termina con código 2.', 'if [ "$1" -gt 0 ]; then\n  echo positivo\nelse\n  echo cero\n  exit 2\nfi',[[['4'],'positivo',0],[['0'],'cero',2]]);
script('bucle-i','Muestra 1, 2 y 3 en líneas separadas mediante un bucle.', 'for n in 1 2 3; do\n  echo "$n"\ndone',[[[],'1\n2\n3',0]]);
script('bucle-ii','Recorre los argumentos recibidos y muestra cada uno en una línea. Debe funcionar también con tres argumentos.', 'for palabra in "$@"; do\n  echo "$palabra"\ndone',[[['uno','dos'],'uno\ndos',0],[['a','b','c'],'a\nb\nc',0]]);
script('entrada-i','Muestra Hola seguido del primer argumento recibido.', 'echo "Hola $1"',[[['Ana'],'Hola Ana',0],[['Luis'],'Hola Luis',0]]);
script('entrada-ii','Recibe dos argumentos e imprime primero el segundo y después el primero, en líneas separadas.', 'echo "$2"\necho "$1"',[[['uno','dos'],'dos\nuno',0],[['a','b'],'b\na',0]]);
script('salida-script-i','Consulta el nombre del sistema y muéstralo precedido de Sistema: .', 'nombre=$(uname -s)\necho "Sistema: $nombre"',[[[],'Sistema: Linux',0]]);
script('salida-script-ii','Recibe una ruta, cuenta las líneas del archivo y muestra solo el número. No escribas ni cambies el archivo.', 'wc -l < "$1"',[[['/etc/debian_version'],'1',0]]);

const nfsPreparation='set -eu; mkdir -p /srv/rhcsa-nfs /etc/exports.d; chmod 755 /srv/rhcsa-nfs; printf "DATOS_NFS\\n" > /srv/rhcsa-nfs/dato; chmod 644 /srv/rhcsa-nfs/dato; printf "/srv/rhcsa-nfs 127.0.0.1(ro,sync,no_subtree_check)\\n" > /etc/exports.d/rhcsa.exports; systemctl start nfs-kernel-server; exportfs -ra';
const nfsTasks=[
 ['nfs-i','Monta el recurso NFS 127.0.0.1:/srv/rhcsa-nfs en /mnt/nfs-practica como solo lectura. Dentro debe leerse DATOS_NFS del archivo dato.', 'mkdir -p /mnt/nfs-practica\nmount -t nfs -o ro 127.0.0.1:/srv/rhcsa-nfs /mnt/nfs-practica\ncat /mnt/nfs-practica/dato', 'findmnt -rn -M /mnt/nfs-practica -o FSTYPE | grep -Eq "^nfs4?$" && findmnt -rn -M /mnt/nfs-practica -o OPTIONS | grep -Eq "(^|,)ro(,|$)" && '+text('/mnt/nfs-practica/dato','DATOS_NFS')],
 ['nfs-ii','Configura el montaje persistente de 127.0.0.1:/srv/rhcsa-nfs en /mnt/nfs-practica, de solo lectura. Conserva las demás entradas de fstab.', 'vi /etc/fstab\n# Añade: 127.0.0.1:/srv/rhcsa-nfs /mnt/nfs-practica nfs ro,_netdev 0 0\nmkdir -p /mnt/nfs-practica\nsystemctl daemon-reload\nmount -a\ncat /mnt/nfs-practica/dato', 'awk \'$1=="127.0.0.1:/srv/rhcsa-nfs" && $2=="/mnt/nfs-practica" && $3 ~ /^nfs4?$/ && $4 ~ /(^|,)ro(,|$)/ {ok=1} END {exit !ok}\' /etc/fstab && mountpoint -q /mnt/nfs-practica && '+text('/mnt/nfs-practica/dato','DATOS_NFS')],
['autofs-i','Configura autofs para que /mnt/auto-practica/datos monte bajo demanda 127.0.0.1:/srv/rhcsa-nfs. Debe estar activo y habilitado.', 'vi /etc/auto.master.d/practica.autofs\n# Añade: /mnt/auto-practica /etc/auto.practica\nvi /etc/auto.practica\n# Añade: datos -fstype=nfs,ro 127.0.0.1:/srv/rhcsa-nfs\nsystemctl enable --now autofs\nsystemctl restart autofs\ncat /mnt/auto-practica/datos/dato','systemctl is-active --quiet autofs && systemctl is-enabled --quiet autofs && '+text('/mnt/auto-practica/datos/dato','DATOS_NFS')+' && ( findmnt -rn -M /mnt/auto-practica/datos -o FSTYPE | grep -Eq "^nfs4?$" || { findmnt -rn -M /mnt/auto-practica -o FSTYPE | grep -qx autofs && mountpoint -q /mnt/auto-practica/datos && test /srv/rhcsa-nfs/dato -ef /mnt/auto-practica/datos/dato; } )'],
 ['autofs-ii','Conserva el acceso datos de autofs y añade copia dentro de /mnt/auto-practica. Ambos deben montar 127.0.0.1:/srv/rhcsa-nfs bajo demanda y permitir leer dato.', 'vi /etc/auto.practica\n# Conserva datos y añade:\n# copia -fstype=nfs,ro 127.0.0.1:/srv/rhcsa-nfs\nsystemctl restart autofs\ncat /mnt/auto-practica/datos/dato\ncat /mnt/auto-practica/copia/dato','systemctl is-enabled --quiet autofs && '+text('/mnt/auto-practica/datos/dato','DATOS_NFS')+' && '+text('/mnt/auto-practica/copia/dato','DATOS_NFS')+' && ( findmnt -rn -M /mnt/auto-practica/copia -o FSTYPE | grep -Eq "^nfs4?$" || { findmnt -rn -M /mnt/auto-practica -o FSTYPE | grep -qx autofs && mountpoint -q /mnt/auto-practica/copia && test /srv/rhcsa-nfs/dato -ef /mnt/auto-practica/copia/dato; } )'],
];
for(const [id,goal,solution,check] of nfsTasks)newTasks.push({...item(id,goal,solution,check),prepare:nfsPreparation,note:'Pulsa Preparar ejercicio para disponer del servidor NFS local. La tarea consiste en configurar el cliente; no hace falta otra máquina.'});

// Cada entrada es un objetivo práctico. Los conceptos solo teóricos no generan
// tareas artificiales. Una pareja puede servir para objetivos repetidos del curso.
const pairs=[
 [1,'Redirecciones','salida-i','salida-ii'],[1,'Filtros y expresiones regulares','grep-i','grep-ii'],
 [1,'Acceso SSH','ssh-i','ssh-ii'],[1,'Cambiar de usuario','su-i','su-ii'],[1,'Archivar y comprimir','tar-i','tar-ii'],
 [1,'Editar texto','vi-i','vi-ii'],[1,'Archivos y directorios','inicio-archivos','archivos-ii'],[1,'Enlaces','enlaces-i','enlaces-ii'],[1,'Permisos','inicio-permisos','archivo'],
 [2,'Repositorios RPM','sim-03','repos-ii'],[2,'Instalar y actualizar','inicio-paquetes','dnf'],[2,'Consultar paquetes RPM','rpm-i','rpm-ii'],
 [3,'Condiciones','condicion-i','condicion-ii'],[3,'Bucles','bucle-i','bucle-ii'],[3,'Argumentos de un script','entrada-i','entrada-ii'],[3,'Salida de comandos','salida-script-i','salida-script-ii'],
 [4,'Procesos','procesos-i','curso-procesos'],[4,'Prioridades','prioridad-i','curso-procesos'],[4,'Objetivo de arranque','target-i','curso-target'],
 [4,'Recuperar root','sim-01','sim-01'],[4,'Perfiles tuned','tuned-i','tuned'],[4,'Registros del sistema','journal-i','curso-journal'],[4,'Servicios','servicio-i','servicio-ii'],[4,'Transferencia segura','scp-i','scp-ii'],
 [5,'Particiones GPT','particion-i','particion-ii'],[5,'Volúmenes físicos','pv-i','pv-ii'],[5,'Grupos de volúmenes','vg-i','vg-ii'],[5,'Volúmenes lógicos','lv-i','lv-ii'],[5,'Montaje por UUID y LABEL','fstab-i','fstab-ii'],[5,'Swap','swap-i','swap-ii'],
 [6,'Sistemas de archivos locales','fs-i','fs-ii'],[6,'Cliente NFS','nfs-i','nfs-ii'],[6,'Autofs','autofs-i','autofs-ii'],[6,'Ampliar un sistema de archivos','ampliar-i','ampliar-ii'],[6,'Permisos especiales','sticky-i','sgid'],[6,'ACL','acl-i','acl-ii'],
 [7,'Tareas cron','inicio-cron','cron-ii'],[7,'Timers systemd','timer-i','timer-ii'],[7,'Servicios','servicio-i','servicio-ii'],[7,'Objetivo de arranque','target-i','curso-target'],[7,'Cliente de tiempo','chrony-i','chrony-ii'],[7,'Paquetes','inicio-paquetes','dnf'],[7,'Configuración de GRUB','grub-i','grub-ii'],
 [8,'Direcciones IPv4','ipv4-i','ipv4-ii'],[8,'Hostname','inicio-hostname','hostname-ii'],[8,'Resolución de nombres','dns-i','dns-ii'],[8,'IPv6','ipv6-i','curso-ipv6'],[8,'Firewall','firewall-i','firewall-ii'],
 [9,'Cuentas locales','inicio-usuario','usuarios'],[9,'Caducidad de contraseñas','caducidad-i','caducidad-ii'],[9,'Grupos','grupo-i','grupo-ii'],[9,'Acceso con sudo','sudo-i','sudo-ii'],
 [10,'Firewall','firewall-i','firewall-ii'],[10,'Permisos predeterminados','inicio-umask','umask-ii'],[10,'Claves SSH','clave-i','curso-ssh'],[10,'Modos SELinux','modo-selinux-i','modo-selinux-ii'],[10,'Contextos SELinux','contexto-i','selinux'],[10,'Puertos SELinux','puerto-i','sim-04'],[10,'Booleanos SELinux','booleano-i','curso-selinux'],
 [11,'Búsquedas de archivos','inicio-find','find-ii'],[11,'Recuperar root','sim-01','sim-01'],[11,'Imágenes Podman','podman-imagen-i','podman-imagen-ii'],[11,'Contenedores Podman','podman-i','podman-ii'],[11,'Servicio rootless','linger-i','sim-21'],
];

newTasks.push(
 item('ssh-i','Con la cuenta ssh-estudio preparada y contraseña practica, entra por SSH en localhost. Guarda tu nombre de usuario en /home/ssh-estudio/quien-ssh.txt y vuelve a la sesión anterior.', 'ssh ssh-estudio@localhost\n# Acepta la clave del servidor local y escribe la contraseña practica.\nwhoami > ~/quien-ssh.txt\nexit',text('/home/ssh-estudio/quien-ssh.txt','ssh-estudio')+' && test "$(stat -c %U /home/ssh-estudio/quien-ssh.txt)" = ssh-estudio'),
 item('ssh-ii','Con ssh-estudio y contraseña practica, ejecuta pwd mediante SSH a localhost y guarda el resultado en /home/ssh-estudio/directorio-ssh.txt, dentro de la cuenta remota.', "ssh ssh-estudio@localhost 'pwd > ~/directorio-ssh.txt'\n# Escribe la contraseña practica.",text('/home/ssh-estudio/directorio-ssh.txt','/home/ssh-estudio')+' && test "$(stat -c %U /home/ssh-estudio/directorio-ssh.txt)" = ssh-estudio'),
 item('scp-i','Con ssh-estudio preparado y contraseña practica, copia /etc/hosts a /home/ssh-estudio/hosts-copia mediante SCP a localhost.', 'scp /etc/hosts ssh-estudio@localhost:hosts-copia\n# Escribe la contraseña practica.','cmp -s /etc/hosts /home/ssh-estudio/hosts-copia && test "$(stat -c %U /home/ssh-estudio/hosts-copia)" = ssh-estudio'),
 item('scp-ii','Crea /root/envio con uno.txt (Uno) y dos.txt (Dos). Copia el directorio completo con SCP a ssh-estudio en localhost, conservando ambos archivos. Su contraseña es practica.', "mkdir -p /root/envio\necho Uno > /root/envio/uno.txt\necho Dos > /root/envio/dos.txt\nscp -r /root/envio ssh-estudio@localhost:\n# Escribe la contraseña practica.",text('/home/ssh-estudio/envio/uno.txt','Uno')+' && '+text('/home/ssh-estudio/envio/dos.txt','Dos')+' && test "$(stat -c %U /home/ssh-estudio/envio/uno.txt)" = ssh-estudio'),
 item('tuned-i','Activa el perfil balanced de tuned y consulta el resultado.', 'tuned-adm profile balanced\ntuned-adm active','test "$(cat /etc/tuned/active_profile)" = balanced && systemctl is-active --quiet tuned'),
 item('sticky-i','Crea /var/tmp/compartido-practica para que todos puedan crear archivos, pero solo su propietario o root puedan borrar cada archivo.', 'mkdir -p /var/tmp/compartido-practica\nchmod 1777 /var/tmp/compartido-practica\nls -ld /var/tmp/compartido-practica','test -d /var/tmp/compartido-practica && test "$(stat -c %a /var/tmp/compartido-practica)" = 1777'),
 item('acl-i','Crea lector y /var/tmp/acl-practica.txt con Dato. El archivo será root:root con permisos base 600. Concede lectura adicional solo a lector mediante ACL.', 'useradd -m lector\necho Dato > /var/tmp/acl-practica.txt\nchmod 600 /var/tmp/acl-practica.txt\nsetfacl -m u:lector:r-- /var/tmp/acl-practica.txt\ngetfacl /var/tmp/acl-practica.txt',text('/var/tmp/acl-practica.txt','Dato')+' && test "$(stat -c %U:%G /var/tmp/acl-practica.txt)" = root:root && runuser -u lector -- test -r /var/tmp/acl-practica.txt && ! runuser -u lector -- test -w /var/tmp/acl-practica.txt && getfacl -cp /var/tmp/acl-practica.txt | grep -Fxq user:lector:r--'),
 item('acl-ii','Sobre el archivo del ejercicio anterior, permite a lector leer y escribir. Crea sin-acceso y deniégale todo acceso mediante ACL; conserva root como propietario.', 'setfacl -m u:lector:rw- /var/tmp/acl-practica.txt\nuseradd -m sin-acceso\nsetfacl -m u:sin-acceso:--- /var/tmp/acl-practica.txt\ngetfacl /var/tmp/acl-practica.txt','test "$(stat -c %U /var/tmp/acl-practica.txt)" = root && runuser -u lector -- test -r /var/tmp/acl-practica.txt && runuser -u lector -- test -w /var/tmp/acl-practica.txt && ! runuser -u sin-acceso -- test -r /var/tmp/acl-practica.txt && ! runuser -u sin-acceso -- test -w /var/tmp/acl-practica.txt && getfacl -cp /var/tmp/acl-practica.txt | grep -Fxq user:sin-acceso:---'),
 item('cron-ii','Programa para root una tarea diaria a las 23:15 que ejecute logger "Copia diaria". Conserva otras tareas existentes.', 'crontab -e\n# Añade: 15 23 * * * logger "Copia diaria"\ncrontab -l',rootCronCheck("15 23 * * *","Copia diaria")),
 item('chrony-i','Configura el cliente chrony para usar pool 2.debian.pool.ntp.org con iburst. Deja el servicio activo y habilitado. La selección de una fuente requiere haber configurado Internet.', 'vi /etc/chrony/chrony.conf\n# Configura: pool 2.debian.pool.ntp.org iburst\nsystemctl enable --now chrony\nsystemctl restart chrony\nchronyc sources','grep -Eq "^[[:space:]]*pool[[:space:]]+2[.]debian[.]pool[.]ntp[.]org[[:space:]]+.*iburst" /etc/chrony/chrony.conf && systemctl is-active --quiet chrony && systemctl is-enabled --quiet chrony'),
 item('chrony-ii','Sustituye los pools anteriores por time.cloudflare.com y time.google.com como servidores con iburst. Marca el primero como preferido y mantén chrony activo y habilitado. La tarea comprueba la configuración, no afirma sincronización sin conectividad.', 'vi /etc/chrony/chrony.conf\n# Comenta las líneas pool/server anteriores y configura:\n# server time.cloudflare.com iburst prefer\n# server time.google.com iburst\nsystemctl restart chrony\nchronyc sources',"awk '$1==\"pool\" {pool=1} $1==\"server\" {burst=0; prefer=0; for(i=3;i<=NF && $i !~ /^#/;i++){if($i==\"iburst\")burst=1; if($i==\"prefer\")prefer=1} if($2==\"time.cloudflare.com\" && burst && prefer)cloud=1; if($2==\"time.google.com\" && burst)google=1} END {exit !(cloud && google && !pool)}' /etc/chrony/chrony.conf && systemctl is-active --quiet chrony && systemctl is-enabled --quiet chrony"),
 item('ipv4-i','Crea el perfil ipv4-practica para eth0 con dirección manual 10.42.0.20/24 y autoconexión. Actívalo.', 'nmcli con add type ethernet ifname eth0 con-name ipv4-practica ipv4.method manual ipv4.addresses 10.42.0.20/24 connection.autoconnect yes\nnmcli con up ipv4-practica\nip -4 addr show eth0','ip -4 addr show eth0 | grep -q "10.42.0.20/24" && test "$(nmcli -g ipv4.method con show ipv4-practica)" = manual && test "$(nmcli -g connection.autoconnect con show ipv4-practica)" = yes'),
 item('ipv4-ii','En ipv4-practica conserva 10.42.0.20/24. Añade gateway 10.42.0.1 y DNS 1.1.1.1. Aplica el perfil y conserva la autoconexión.', 'nmcli con mod ipv4-practica ipv4.gateway 10.42.0.1 ipv4.dns 1.1.1.1 connection.autoconnect yes\nnmcli con up ipv4-practica\nip route\nnmcli con show ipv4-practica','ip -4 addr show eth0 | grep -q "10.42.0.20/24" && ip route show default | grep -q "via 10.42.0.1" && test "$(nmcli -g ipv4.dns con show ipv4-practica)" = 1.1.1.1 && test "$(nmcli -g connection.autoconnect con show ipv4-practica)" = yes'),
 item('hostname-ii','Cambia el hostname a servidor.lab.local y añade su resolución local a 127.0.1.1, conservando las entradas existentes.', "hostnamectl set-hostname servidor.lab.local\necho '127.0.1.1 servidor.lab.local servidor' >> /etc/hosts\ngetent hosts servidor.lab.local",'test "$(hostname)" = servidor.lab.local && test "$(cat /etc/hostname)" = servidor.lab.local && getent hosts servidor.lab.local | grep -q "^127.0.1.1"'),
 item('ipv6-i','Añade a ipv4-practica la dirección IPv6 manual 2001:db8:42::20/64. Conserva su IPv4 y autoconexión. Es una dirección de documentación: no proporciona Internet IPv6.', 'nmcli con mod ipv4-practica ipv6.method manual ipv6.addresses 2001:db8:42::20/64\nnmcli con up ipv4-practica\nip -6 addr show eth0','ip -6 addr show eth0 | grep -q "2001:db8:42::20/64" && ip -4 addr show eth0 | grep -q "10.42.0.20/24"'),
 item('caducidad-ii','Sobre clave-practica conserva el máximo de 90 días, añade un mínimo de 1 día y aviso de 7 días antes de caducar.', 'chage -M 90 -m 1 -W 7 clave-practica\nchage -l clave-practica','test "$(getent shadow clave-practica | cut -d: -f4-6)" = 1:90:7'),
 item('sudo-ii','Crea el grupo auditores y auditor con ese grupo secundario. Concede a los miembros de auditores ejecutar /usr/bin/id como root sin contraseña, sin darles todos los comandos.', 'groupadd auditores\nuseradd -m -G auditores auditor\nvisudo -f /etc/sudoers.d/auditores\n# Añade: %auditores ALL=(root) NOPASSWD: /usr/bin/id\nchmod 440 /etc/sudoers.d/auditores\nsudo -l -U auditor','visudo -cf /etc/sudoers && id -nG auditor | tr " " "\\n" | grep -Fxq auditores && sudo -l -U auditor | grep -Eq "NOPASSWD: /usr/bin/id([[:space:]]|$)" && ! sudo -l -U auditor | grep -Eq "NOPASSWD: ALL"'),
 item('find-ii','Crea /var/tmp/busqueda/nuevo.txt y antiguo.txt con Dato. Solo antiguo.txt tendrá fecha de hace dos días. Guarda en /root/recientes.txt las rutas de los archivos modificados en los últimos 60 minutos dentro de ese directorio.', "mkdir -p /var/tmp/busqueda\necho Dato > /var/tmp/busqueda/nuevo.txt\necho Dato > /var/tmp/busqueda/antiguo.txt\ntouch -d '2 days ago' /var/tmp/busqueda/antiguo.txt\nfind /var/tmp/busqueda -type f -mmin -60 > /root/recientes.txt",text('/var/tmp/busqueda/nuevo.txt','Dato')+' && '+text('/var/tmp/busqueda/antiguo.txt','Dato')+' && '+text('/root/recientes.txt','/var/tmp/busqueda/nuevo.txt')),
 item('podman-imagen-i','Importa el archivo local /srv/curso-contenedor/imagen.tar como localhost/busybox-practica:1. Comprueba que la imagen existe.', 'podman import /srv/curso-contenedor/imagen.tar localhost/busybox-practica:1\npodman images','podman image exists localhost/busybox-practica:1'),
 item('podman-imagen-ii','Añade la etiqueta localhost/busybox-copia:1 a la imagen anterior y guárdala en /root/busybox-copia.tar sin eliminar la original.', 'podman tag localhost/busybox-practica:1 localhost/busybox-copia:1\npodman save -o /root/busybox-copia.tar localhost/busybox-copia:1','test -s /root/busybox-copia.tar && podman image exists localhost/busybox-practica:1 && test "$(podman image inspect -f \'{{.Id}}\' localhost/busybox-practica:1)" = "$(podman image inspect -f \'{{.Id}}\' localhost/busybox-copia:1)"'),
 item('podman-i','Desde la imagen importada, deja activo un contenedor llamado podman-practica con el comando /bin/busybox sleep 3600.', 'podman run -d --name podman-practica localhost/busybox-practica:1 /bin/busybox sleep 3600\npodman ps','test "$(podman inspect -f \'{{.State.Running}}\' podman-practica)" = true'),
 item('podman-ii','Crea /opt/datos-podman con Persistente en dato. Déjalo montado en /datos dentro de un contenedor activo podman-datos, basado en la imagen importada. Ajusta el montaje para SELinux.', 'mkdir -p /opt/datos-podman\necho Persistente > /opt/datos-podman/dato\nsemanage fcontext -a -t container_file_t \'/opt/datos-podman(/.*)?\'\nrestorecon -RF /opt/datos-podman\npodman run -d --name podman-datos -v /opt/datos-podman:/datos:Z localhost/busybox-practica:1 /bin/busybox sleep 3600\npodman exec podman-datos /bin/busybox cat /datos/dato','test "$(podman inspect -f \'{{.State.Running}}\' podman-datos)" = true && test "$(podman exec podman-datos /bin/busybox cat /datos/dato)" = Persistente && podman inspect -f \'{{range .Mounts}}{{.Source}} {{.Destination}}{{println}}{{end}}\' podman-datos | grep -Fxq "/opt/datos-podman /datos"'),
 item('linger-i','Crea hermes con Bash y directorio personal. Permite que su gestor de servicios de usuario se mantenga sin una sesión abierta.', 'useradd -m -U -s /bin/bash hermes\nloginctl enable-linger hermes\nloginctl show-user hermes -p Linger','getent passwd hermes >/dev/null && test "$(loginctl show-user hermes -p Linger --value)" = yes')
);
for(const [id,schedule] of [['timer-i','OnActiveSec=10s'],['timer-ii','OnCalendar=*-*-* 14:30:00']]){
 const second=id==='timer-ii',stem=second?'diario':'marca';
 newTasks.push(item(id,second?'Programa la unidad oneshot practica-diario.service para crear /var/tmp/timer-diario cada día a las 14:30 mediante practica-diario.timer habilitado.':'Crea la unidad oneshot practica-marca.service para crear /var/tmp/timer-marca. Programa practica-marca.timer y habilítalo para que ejecute la unidad diez segundos después de activarlo.',
  "cat > /etc/systemd/system/practica-"+stem+".service <<'EOF'\n[Unit]\nDescription=Practica de timer\n[Service]\nType=oneshot\nExecStart=/usr/bin/touch /var/tmp/timer-"+stem+"\nEOF\ncat > /etc/systemd/system/practica-"+stem+".timer <<'EOF'\n[Unit]\nDescription=Timer de practica\n[Timer]\n"+schedule+"\nAccuracySec=1s\n[Install]\nWantedBy=timers.target\nEOF\nsystemctl daemon-reload\nsystemctl enable --now practica-"+stem+".timer\nsystemctl list-timers --all",
  'systemctl is-enabled --quiet practica-'+stem+'.timer && systemd-analyze verify /etc/systemd/system/practica-'+stem+'.service /etc/systemd/system/practica-'+stem+'.timer && '+(second?'systemctl show -p TimersCalendar --value practica-diario.timer | grep -Fq "OnCalendar=*-*-* 14:30:00 ;" && systemctl is-active --quiet practica-diario.timer':'systemctl show -p TimersMonotonic --value practica-marca.timer | grep -Fq "OnActiveUSec=10s ;" && test -f /var/tmp/timer-marca')));
}
// Las cuentas iniciales se suministran al entrar en práctica, no al pulsar
// Preparar. Solo el servidor de apoyo NFS necesita ese botón.
for(const task of newTasks){
 if(['ssh-i','ssh-ii','scp-i','scp-ii'].includes(task.id)){
  task.note='La máquina de prácticas proporciona ssh-estudio (contraseña practica) y el servidor SSH local.';
 }
 if(['su-i','su-ii'].includes(task.id)){
  const user=task.id==='su-i'?'practica-su':'sesion';task.note='La cuenta '+user+' ya está disponible en la máquina de prácticas.';
  task.goal=task.goal.replace('Crea practica-su con directorio personal.','Con la cuenta practica-su preparada,').replace('Crea sesion con Bash y directorio personal.','Con la cuenta sesion preparada,');task.solution=task.solution.split('\n').slice(1).join('\n');
 }
 if(['acl-i','acl-ii'].includes(task.id)){
  task.note='Las cuentas lector y sin-acceso ya están disponibles en la máquina de prácticas.';
  task.goal=task.goal.replace('Crea lector y ','Crea ').replace('Crea sin-acceso y ','Para sin-acceso, ');
  task.solution=task.solution.split('\n').filter(line=>!line.startsWith('useradd ')).join('\n');
 }
}
// Usar el UUID activo evita confundir perfiles homónimos.
const activeIpv4Profile=`uuid=$(nmcli -t -f UUID,DEVICE con show --active | awk -F: '$2 == "eth0" {print $1; exit}') && test -n "$uuid" && test "$(nmcli -g connection.id con show uuid "$uuid")" = ipv4-practica`;
// Separar requisitos permite explicar qué falta sin mostrar los comandos.
const diagnostics={
 'ipv4-i':[
  ['Dirección 10.42.0.20/24 activa en eth0','ip -4 addr show eth0 | grep -q "10.42.0.20/24"','eth0 todavía no tiene activa la dirección 10.42.0.20/24.'],
  ['Método IPv4 manual',activeIpv4Profile+' && test "$(nmcli -g ipv4.method con show uuid "$uuid")" = manual','El perfil activo ipv4-practica debe usar una dirección IPv4 manual.'],
  ['Autoconexión del perfil',activeIpv4Profile+' && test "$(nmcli -g connection.autoconnect con show uuid "$uuid")" = yes','Falta activar la autoconexión del perfil activo ipv4-practica.']
 ],
 'ipv4-ii':[
  ['Dirección IPv4 conservada','ip -4 addr show eth0 | grep -q "10.42.0.20/24"','No está activa la dirección 10.42.0.20/24 en eth0.'],
  ['Ruta predeterminada','ip route show default | grep -q "via 10.42.0.1"','La puerta de enlace activa debe ser 10.42.0.1.'],
  ['DNS del perfil','test "$(nmcli -g ipv4.dns con show ipv4-practica)" = 1.1.1.1','El DNS guardado en ipv4-practica debe ser 1.1.1.1.'],
  ['Autoconexión','test "$(nmcli -g connection.autoconnect con show ipv4-practica)" = yes','El perfil ipv4-practica no tiene activada la autoconexión.']
 ],
 'chrony-i':[
  ['Pool con iburst','grep -Eq "^[[:space:]]*pool[[:space:]]+2[.]debian[.]pool[.]ntp[.]org[[:space:]]+.*iburst" /etc/chrony/chrony.conf','Falta configurar el pool 2.debian.pool.ntp.org con iburst.'],
  ['Servicio activo','systemctl is-active --quiet chrony','El servicio chrony no está activo.'],
  ['Servicio habilitado','systemctl is-enabled --quiet chrony','chrony debe quedar habilitado para el próximo arranque.']
 ],
 'hostname-ii':[
  ['Nombre actual','test "$(hostname)" = servidor.lab.local','El hostname actual no es servidor.lab.local.'],
  ['Nombre guardado','test "$(cat /etc/hostname)" = servidor.lab.local','Falta conservar servidor.lab.local en /etc/hostname.'],
  ['Resolución local','getent hosts servidor.lab.local | grep -q "^127.0.1.1"','servidor.lab.local todavía no se resuelve como 127.0.1.1.']
 ],
 'particion-i':[
  ['Primera partición','test -b /dev/sdb1','No aparece /dev/sdb1. Comprueba que se haya creado la partición de prácticas.'],
  ['Tabla GPT','test "$(blkid -p -s PTTYPE -o value /dev/sdb)" = gpt','El disco /dev/sdb no tiene una tabla GPT.'],
  ['Límites de la partición','test "$(cat /sys/class/block/sdb1/start)" = 2048 && test "$(cat /sys/class/block/sdb1/size)" = 524288','La primera partición debe empezar en 1 MiB y terminar en 257 MiB.',0],
 ],
 'fstab-ii':[
  ['Etiqueta del volumen','test "$(blkid -p -s LABEL -o value /dev/aprendizaje/documentos)" = DOCUMENTOS','El volumen documentos no tiene la etiqueta DOCUMENTOS.'],
  ['Entrada persistente','awk \'$0 !~ /^#/ && $2=="/mnt/documentos" {n++; if($1=="LABEL=DOCUMENTOS" && $3=="ext4")ok=1} END {exit !(n==1 && ok)}\' /etc/fstab','/etc/fstab debe tener una sola entrada para /mnt/documentos, con LABEL=DOCUMENTOS y ext4.'],
  ['Montaje actual','mountpoint -q /mnt/documentos','/mnt/documentos todavía no está montado.'],
 ]
};
export function buildRhcsaBank(base){
 const all=new Map([...base,...newTasks].map(task=>[task.id,task]));
 const result=[];let order=0;
 for(const [number,topic,first,second] of pairs)for(const [level,id] of [['I',first],['II',second]]){
  const source=all.get(id);if(!source)throw Error('Falta la práctica '+id);
  // La recuperación no necesita dos enunciados idénticos. Se conserva una
  // tarea con las dos vías válidas, en lugar de inventar una dificultad.
  if(first===second&&level==='II')continue;
  const occurrence=result.filter(task=>task.sourceId===id).length;
  const task={...source,id:occurrence||id.startsWith('sim-')?'rhcsa-'+number+'-'+id+'-'+level:id,sourceId:id,classes:[number],topic,stage:level,title:topic+' · '+level,group:'Prácticas',order:order++};
  if(id==='sgid'){
   task.goal=task.goal.replaceAll('root:equipo','root:equipo-sgid').replace('hereden el grupo equipo','hereden el grupo equipo-sgid');
   task.solution=task.solution.split('\n').slice(1).join('\n').replaceAll('root:equipo','root:equipo-sgid');
   task.checks=task.checks.map(([label,command,...rest])=>[label,command.replace('= equipo','= equipo-sgid'),...rest]);
   task.note='El grupo equipo-sgid ya está disponible en la máquina de prácticas.';
  }
  if(diagnostics[id]){task.checks=diagnostics[id].map(([label,command])=>[label,command]);task.checkFeedback=diagnostics[id].map(([, ,failed,dependsOn])=>({failed,dependsOn}));}
  result.push(task);
 }
 result.push(...linuxExamPractice);
 // Compatibilidad de identificadores para las herramientas de revisión. No
 // se ofrecen como preguntas nuevas ni se repite el simulacro en EXAMEN.
 for(const source of base.filter(task=>/^sim-\d+$/.test(task.id)))result.push({...source,legacyOnly:true,group:'Archivo de prácticas',order:order++});
 return result;
}
export const RHCSA_OBJECTIVE_PAIRS=Object.freeze(pairs);
