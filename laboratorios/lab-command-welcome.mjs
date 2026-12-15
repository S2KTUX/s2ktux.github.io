export const dockerCommands=[
 '  docker images        · Lista las imágenes disponibles.',
 '  docker ps -a         · Muestra los contenedores, incluso los parados.',
 '  docker run --rm alpine echo hola · Ejecuta un contenedor de prueba.',
 '  docker logs NOMBRE   · Consulta la salida de un contenedor.',
 '  docker compose ps    · Lista los servicios del proyecto actual.',
];

export const kubernetesCommands=[
 '  kubectl get nodes    · Lista los nodos y su estado.',
 '  kubectl get pods     · Lista los Pods del espacio de nombres actual.',
 '  kubectl get services · Lista los servicios.',
 '  kubectl get ns       · Lista los espacios de nombres.',
 '  kubectl describe pod NOMBRE · Muestra el detalle de un Pod.',
];
