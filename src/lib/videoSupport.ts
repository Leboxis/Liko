export interface VideoSupportResult {
  supported: boolean;
  ext: string;
  reason?: string;
}

const UNSUPPORTED_APPLE_CONTAINERS: Record<string, string> = {
  mkv: 'Le conteneur Matroska (.mkv) n’est pas pris en charge nativement par le lecteur Apple (AVFoundation).',
  avi: 'Le conteneur AVI (.avi) n’est pas pris en charge nativement par iOS.',
  flv: 'Le format Flash Video (.flv) n’est pas pris en charge par iOS.',
  wmv: 'Le format Windows Media (.wmv) n’est pas pris en charge par iOS.',
  asf: 'Le conteneur ASF (.asf) n’est pas pris en charge par iOS.',
  ogv: 'Le format Ogg Theora (.ogv) n’est pas pris en charge par iOS.',
  ogg: 'Le conteneur Ogg (.ogg) n’est pas pris en charge nativement par iOS.',
  ts: 'Le flux MPEG-2 TS (.ts) n’est pas pris en charge nativement par iOS.',
  m2ts: 'Le flux Blu-ray M2TS (.m2ts) n’est pas pris en charge nativement par iOS.',
  vob: 'Le format DVD VOB (.vob) n’est pas pris en charge par iOS.',
  mpeg: 'Le format MPEG-2 (.mpeg) n’est pas pris en charge par iOS.',
  mpg: 'Le format MPEG-2 (.mpg) n’est pas pris en charge par iOS.',
  rm: 'Le format RealMedia (.rm) n’est pas pris en charge par iOS.',
  rmvb: 'Le format RealMedia (.rmvb) n’est pas pris en charge par iOS.',
};

export function isAppleNativeVideoSupported(
  filename: string,
  mimeType?: string | null,
): VideoSupportResult {
  const dotIdx = filename.lastIndexOf('.');
  const ext = dotIdx >= 0 ? filename.slice(dotIdx + 1).toLowerCase() : '';

  if (ext && UNSUPPORTED_APPLE_CONTAINERS[ext]) {
    return {
      supported: false,
      ext,
      reason: UNSUPPORTED_APPLE_CONTAINERS[ext],
    };
  }

  const mime = (mimeType || '').toLowerCase();
  if (
    mime.includes('matroska') ||
    mime.includes('x-msvideo') ||
    mime.includes('x-flv') ||
    mime.includes('x-ms-wmv') ||
    mime.includes('mp2t')
  ) {
    return {
      supported: false,
      ext: ext || mime,
      reason: 'Ce conteneur vidéo n’est pas pris en charge nativement par le lecteur Apple (AVFoundation).',
    };
  }

  return { supported: true, ext };
}
