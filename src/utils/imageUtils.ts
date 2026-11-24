/**
 * Convertit et compresse un fichier image local importé par l'utilisateur en DataURL JPEG
 * afin qu'il soit léger et exploitable en référence multimodale.
 */
export function compressImageFileToDataUrl(
  file: File,
  maxSize = 640,
  quality = 0.85
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Impossible de lire le fichier image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format d’image non pris en charge.'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let { width, height } = img;
        if (width > height) {
          if (width > maxSize) {
            height = Math.round((height * maxSize) / width);
            width = maxSize;
          }
        } else {
          if (height > maxSize) {
            width = Math.round((width * maxSize) / height);
            height = maxSize;
          }
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(reader.result as string);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (!src.startsWith('data:') && !src.startsWith('/')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Impossible de charger l’image de référence.'));
    img.src = src;
  });
}

/**
 * Recadre automatiquement un portrait sur le haut du buste et le visage (carré 512x512 JPEG),
 * identique au pipeline AuraAI :
 * - élimine les décors d'arrière-plan qui biaisent les modèles Vision/img2img (Qwen, Kontext, Gemini)
 * - maintient la payload ultra-légère tout en maximisant la ressemblance faciale.
 */
export async function cropFaceAndShouldersForVision(
  sourceUrl: string,
  outputSize = 512,
  quality = 0.9
): Promise<string> {
  const img = await loadImageElement(sourceUrl);
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  if (!w || !h) {
    throw new Error('Dimensions d’image invalides.');
  }

  // Zoom serré haut-centre (tête + haut des épaules) pour que le visage domine le 512x512 envoyé à Qwen/Gemini
  let side: number;
  if (h >= w) {
    side = Math.min(w, h, Math.round(w * 0.62), Math.round(h * 0.48));
  } else {
    side = Math.min(w, h, Math.round(h * 0.65));
  }
  side = Math.max(Math.min(w, h, 160), side);
  const sx = Math.max(0, Math.round((w - side) / 2));
  const sy = Math.max(0, Math.min(h - side, Math.round(h * 0.02)));

  const canvas = document.createElement('canvas');
  canvas.width = outputSize;
  canvas.height = outputSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Contexte Canvas 2D indisponible.');
  }
  ctx.drawImage(img, sx, sy, side, side, 0, 0, outputSize, outputSize);
  return canvas.toDataURL('image/jpeg', quality);
}

/**
 * Prépare un portrait (personnage ou persona) avant envoi vers /api/generate-image.
 * En cas d'échec CORS sur une URL externe, renvoie l'URL originale pour résolution côté serveur.
 */
export async function preparePortraitReferenceForImg2Img(sourceUrl: string): Promise<string> {
  if (!sourceUrl) return sourceUrl;
  try {
    return await cropFaceAndShouldersForVision(sourceUrl, 512, 0.9);
  } catch {
    return sourceUrl;
  }
}
