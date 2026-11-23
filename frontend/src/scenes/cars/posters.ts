/**
 * Stills shown in place of a model car's 3D view while its file loads, and for good when
 * there is no WebGL. Keyed by the model file's name; a car without an entry has no still,
 * and its bay stays dark until the model has loaded.
 */
const MODEL_POSTERS: Record<string, string> = {
  '2004_porsche_carrera_gt.glb': '/images/poster-porsche.webp',
  '2005_bmw_m3_e46_gtr_-_nfs_most_wanted.glb': '/images/poster-bmw.webp',
}

export function modelPoster(modelPath: string | null): string | null {
  if (!modelPath) return null
  const file = modelPath.split('#')[0].split('/').pop() ?? ''
  return MODEL_POSTERS[file] ?? null
}
