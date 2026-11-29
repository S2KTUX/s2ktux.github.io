// Captura limpia de los tres miembros, antes de abrir las consolas.
const sourceRevision = '36ef32c026b2798b12f974f63bf82a151f02f29d7c28892d8ea1c1a61e31e4c2';
const sha256 = '9ffab7f169dba97a27b8d27d5c8b9b0af77433aa77aaf17df53d42a7d806883a';
const compactSha256 = '412da2a6f0675c1e719d5db46544f97dc73d0d4be4c6410275520d5187192bbe';
export const BASE_HA_PUBLICADA = Object.freeze({
  revision: sourceRevision,
  sourceRevision,
  sha256,
  bytes: 508941378,
  url: 'https://s2ktux-recursos.pages.dev/kubernetes/ha/' + sha256 + '/cluster.json',
  compacta: Object.freeze({
    sha256: compactSha256,
    url: 'https://s2ktux-recursos.pages.dev/kubernetes/ha-compacta/' + compactSha256 + '/cluster.json'
  })
});
