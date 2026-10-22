// Turns a photo the owner picks into a small square JPEG (centre-cropped), stored with the
// dish. Kept around 10-25 KB so menus stay quick to open on cheap phones.
export async function squarePhoto(file, size = 320) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = url;
    });
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const sx = (img.naturalWidth - side) / 2;
    const sy = (img.naturalHeight - side) / 2;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
    // Lower the quality until it is small enough (well under Firestore's 1 MB per dish).
    for (const q of [0.75, 0.65, 0.55, 0.45]) {
      const data = canvas.toDataURL('image/jpeg', q);
      if (data.length < 40000 || q === 0.45) return data;
    }
  } finally {
    URL.revokeObjectURL(url);
  }
  return '';
}
