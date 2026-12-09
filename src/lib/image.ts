/** Verkleinert ein Bild auf max. 1024 px Kantenlänge und gibt WebP (Fallback JPEG) zurück. */
export async function compressImage(file: Blob, maxEdge = 1024, quality = 0.82): Promise<Blob> {
  const bitmap = await createImageBitmap(file).catch(() => null)
  let w: number, h: number, src: CanvasImageSource
  if (bitmap) {
    w = bitmap.width
    h = bitmap.height
    src = bitmap
  } else {
    const img = await loadImg(file)
    w = img.naturalWidth
    h = img.naturalHeight
    src = img
  }
  const scale = Math.min(1, maxEdge / Math.max(w, h))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(w * scale)
  canvas.height = Math.round(h * scale)
  canvas.getContext('2d')!.drawImage(src, 0, 0, canvas.width, canvas.height)
  bitmap?.close()
  const webp = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/webp', quality))
  if (webp && webp.type === 'image/webp') return webp
  return new Promise<Blob>((r, j) => canvas.toBlob((b) => (b ? r(b) : j(new Error('Bild konnte nicht komprimiert werden'))), 'image/jpeg', quality))
}

function loadImg(file: Blob) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = URL.createObjectURL(file)
  })
}

export async function blobToBase64(blob: Blob): Promise<string> {
  const buf = new Uint8Array(await blob.arrayBuffer())
  let bin = ''
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000))
  return btoa(bin)
}

/** Inline-Part für Gemini aus einem Blob. Bilder werden vorher komprimiert. */
export async function toInlinePart(blob: Blob): Promise<{ inlineData: { mimeType: string; data: string } }> {
  const b = blob.type.startsWith('image/') ? await compressImage(blob) : blob
  return { inlineData: { mimeType: b.type || 'application/octet-stream', data: await blobToBase64(b) } }
}
