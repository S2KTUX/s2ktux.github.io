const MiB = 1024 ** 2;
const pageSize = 4096;
const pagesPerFrame = MiB / pageSize;
const memberIds = ['controlplane', 'worker1', 'worker2'];
const isHash = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const size = (value, maximum) => Number.isSafeInteger(value) && value > 0 && value <= maximum;
const require = (condition, message) => { if (!condition) throw Error(message); };

async function sha256(data) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
  return Array.from(hash, byte => byte.toString(16).padStart(2, '0')).join('');
}

function validate(manifest) {
  const { format, originalSha256, shards, frames, pages, pageFrames, nodes } = manifest;
  require(format === 'qa-kubernetes-ha-compacta-v1' && isHash(originalSha256), 'Formato de base HA no admitido');
  require(Array.isArray(shards) && size(shards.length, 192) &&
    shards.every(item => isHash(item?.sha256) && size(item.bytes, 8 * MiB)) &&
    new Set(shards.map(item => item.sha256)).size === shards.length, 'Fragmentos HA inválidos');
  require(Array.isArray(frames) && size(frames.length, 10000), 'Índice de fragmentos HA inválido');
  let shard = 0;
  let offset = 0;
  for (const frame of frames) {
    require(Array.isArray(frame) && frame.length === 4, 'Registro de fragmento HA inválido');
    const [index, start, packed, raw] = frame;
    require(index === shard && start === offset && size(raw, 2 * MiB) &&
      size(packed, raw + 65536) && offset + packed <= shards[shard]?.bytes, 'Rango de fragmento HA inválido');
    offset += packed;
    if (offset === shards[shard].bytes) {
      shard++;
      offset = 0;
    }
  }
  require(shard === shards.length, 'Fragmentos HA incompletos');
  const frameExists = index => Number.isSafeInteger(index) && index >= 0 && index < frames.length;
  require(size(pages, 3 * 2048 * MiB / pageSize) && Array.isArray(pageFrames) &&
    pageFrames.length === Math.ceil(pages / pagesPerFrame) && new Set(pageFrames).size === pageFrames.length &&
    pageFrames.every((index, i) => frameExists(index) &&
      frames[index][3] === Math.min(pagesPerFrame, pages - i * pagesPerFrame) * pageSize), 'Diccionario HA inválido');
  require(Array.isArray(nodes) && nodes.length === memberIds.length && nodes.every((node, i) => {
    if (node?.id !== memberIds[i] || !isHash(node.identity) || !isHash(node.rawSha256) ||
      !size(node.bytes, 2048 * MiB) || !Array.isArray(node.pieces) || !size(node.pieces.length, 4096)) return false;
    let length = 0;
    for (const [type, index] of node.pieces) {
      if (!frameExists(index) || !['p', 'b'].includes(type)) return false;
      const bytes = frames[index][3];
      if (type === 'p' && bytes % 4 !== 0) return false;
      length += type === 'p' ? bytes / 4 * pageSize : bytes;
    }
    return length === node.bytes;
  }), 'Miembros HA incompatibles');
}

async function unpack(data, bytes) {
  const output = new Uint8Array(bytes);
  const reader = new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
  let offset = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      require(value.length <= bytes - offset, 'Fragmento HA mayor de lo declarado');
      output.set(value, offset);
      offset += value.length;
    }
    require(offset === bytes, 'Fragmento HA incompleto');
    return output;
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

export async function abrirBaseCompacta(url, { expectedHash, originalHash, fetcher = fetch, download, notify = () => {} }) {
  const index = await fetcher(url, { signal: AbortSignal.timeout(30000) });
  require(index.ok, 'Manifiesto HA no disponible');
  const meta = await index.arrayBuffer();
  require(meta.byteLength <= MiB && isHash(expectedHash) && await sha256(meta) === expectedHash, 'Manifiesto HA alterado');
  const manifest = JSON.parse(new TextDecoder().decode(meta));
  validate(manifest);
  require(manifest.originalSha256 === originalHash, 'No coincide la base HA publicada');
  const { nodes, frames, shards, pageFrames, pages } = manifest;
  const total = shards.reduce((sum, item) => sum + item.bytes, 0);
  const cache = new Map();
  let downloaded = 0;
  function shard(index) {
    if (!cache.has(index)) cache.set(index, (async () => {
      const item = shards[index];
      const data = await download(new URL(item.sha256 + '.part', url), {
        hash: item.sha256, bytes: item.bytes, cacheGroup: 'kubernetes-base',
      });
      downloaded += item.bytes;
      notify(downloaded, total);
      return new Blob([data]);
    })().catch(error => { cache.delete(index); throw error; }));
    return cache.get(index);
  }
  async function prefetch() {
    const queue = shards.keys();
    let failure;
    const read = async () => {
      try { for (const index of queue) { if (failure) return; await shard(index); } }
      catch (error) { failure ??= error; }
    };
    await Promise.all([read(), read(), read(), read()]);
    if (failure) throw failure;
  }
  async function readFrame(index, source) {
    const [shardIndex, offset, packed, raw] = frames[index];
    const data = source ? source.subarray(offset, offset + packed) : await (await shard(shardIndex)).slice(offset, offset + packed).arrayBuffer();
    return unpack(data, raw);
  }
  async function restore(id, verify) {
    const node = nodes.find(item => item.id === id);
    require(node, 'Miembro HA ausente');
    const jobs = new Map();
    const copyPages = new Map();
    const add = (frame, job) => {
      const index = frames[frame][0];
      if (!jobs.has(index)) jobs.set(index, []);
      jobs.get(index).push({ frame, ...job });
    };
    let offset = 0;
    for (const [type, frame] of node.pieces) {
      if (type === 'b') {
        add(frame, { offset });
        offset += frames[frame][3];
      } else {
        const order = await readFrame(frame);
        const view = new DataView(order.buffer);
        for (let i = 0; i < order.length; i += 4) {
          const index = view.getUint32(i, true);
          require(index < pages, 'Página HA fuera del diccionario');
          const pageFrame = pageFrames[Math.floor(index / pagesPerFrame)];
          if (!copyPages.has(pageFrame)) copyPages.set(pageFrame, []);
          copyPages.get(pageFrame).push(index % pagesPerFrame * pageSize, offset);
          offset += pageSize;
        }
      }
    }
    for (const [frame, copies] of copyPages) add(frame, { copies });
    require(offset === node.bytes, 'El estado HA reconstruido no tiene el tamaño declarado');
    const output = new Uint8Array(node.bytes);
    const queue = jobs.entries();
    let failure;
    const worker = async () => {
      try {
        for (const [index, tasks] of queue) {
          if (failure) return;
          const compressed = new Uint8Array(await (await shard(index)).arrayBuffer());
          for (const job of tasks) {
            const data = await readFrame(job.frame, compressed);
            if (!job.copies) output.set(data, job.offset);
            else for (let i = 0; i < job.copies.length; i += 2) {
              const start = job.copies[i];
              output.set(data.subarray(start, start + pageSize), job.copies[i + 1]);
            }
          }
        }
      } catch (error) { failure ??= error; }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    if (failure) throw failure;
    if (verify) await verify(output, node.rawSha256);
    return output.buffer;
  }
  return { nodes, prefetch, restore, clear: () => cache.clear() };
}
