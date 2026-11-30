// Comprime imágenes en el navegador antes de subirlas: fotos de celular de
// 5 MB pasan a ~250 KB sin pérdida visible, y la app carga mucho más rápido.
function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('No se pudo leer la imagen')); };
    img.src = url;
  });
}

function draw(img, maxSide, { type = 'image/jpeg', quality = 0.82, background = '#ffffff' } = {}) {
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
  const w = Math.max(1, Math.round((img.naturalWidth || img.width) * scale));
  const h = Math.max(1, Math.round((img.naturalHeight || img.height) * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (type === 'image/jpeg') { ctx.fillStyle = background; ctx.fillRect(0, 0, w, h); }
  ctx.drawImage(img, 0, 0, w, h);
  return canvas.toDataURL(type, quality);
}

export async function compressPhoto(file, maxSide = 1600) {
  if (!file.type.startsWith('image/')) throw new Error(`"${file.name}" no es una imagen`);
  return draw(await loadImage(file), maxSide);
}

// Miniatura liviana (~20 KB) para los listados
export async function makeThumb(src, maxSide = 480) {
  const img = await new Promise((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = reject;
    i.src = src;
  });
  return draw(img, maxSide, { quality: 0.72 });
}

// Logo: conserva transparencia (PNG) y limita el tamaño
export async function prepareLogo(file) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) throw new Error('El logo tiene que ser PNG, JPG o WEBP');
  const img = await loadImage(file);
  const png = draw(img, 512, { type: 'image/png' });
  if (png.length * 0.75 < 450 * 1024) return png;
  return draw(img, 512, { type: 'image/webp', quality: 0.9 });
}

// Documento para la IA: imágenes reducidas; PDFs tal cual
export async function prepareDocument(file) {
  if (file.type === 'application/pdf') {
    if (file.size > 10 * 1024 * 1024) throw new Error('El PDF no puede superar 10 MB');
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = () => reject(new Error('No se pudo leer el archivo'));
      r.readAsDataURL(file);
    });
  }
  return draw(await loadImage(file), 2000, { quality: 0.88 });
}
