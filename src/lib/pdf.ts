import * as pdfjs from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

/** Extrahiert den Text aller Seiten (digitaler eBon). Zeilen werden über die y-Position rekonstruiert. */
export async function extractPdfText(file: Blob): Promise<string> {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise
  const pages: string[] = []
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p)
    const content = await page.getTextContent()
    const rows = new Map<number, { x: number; s: string }[]>()
    for (const it of content.items) {
      if (!('str' in it)) continue
      const y = Math.round(it.transform[5])
      const row = rows.get(y) ?? []
      row.push({ x: it.transform[4], s: it.str })
      rows.set(y, row)
    }
    const lines = [...rows.entries()]
      .sort((a, b) => b[0] - a[0])
      .map(([, r]) => r.sort((a, b) => a.x - b.x).map((x) => x.s).join(' ').replace(/\s+/g, ' ').trim())
      .filter(Boolean)
    pages.push(lines.join('\n'))
  }
  return pages.join('\n\n')
}

/** Rendert PDF-Seiten als Bilder (z. B. Prospekte ohne Textlayer). */
export async function renderPdfPages(file: Blob, maxPages = 6, scale = 1.5): Promise<Blob[]> {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise
  const out: Blob[] = []
  for (let p = 1; p <= Math.min(doc.numPages, maxPages); p++) {
    const page = await doc.getPage(p)
    const vp = page.getViewport({ scale })
    const canvas = document.createElement('canvas')
    canvas.width = vp.width
    canvas.height = vp.height
    await page.render({ canvas, canvasContext: canvas.getContext('2d')!, viewport: vp }).promise
    out.push(await new Promise<Blob>((r) => canvas.toBlob((b) => r(b!), 'image/jpeg', 0.85)))
  }
  return out
}

/**
 * Öffnet ein PDF zum seitenweisen Rendern (Prospekte). Jede Seite wird einzeln als JPEG mit
 * ~1500 px langer Kante gerendert, damit kleine Grundpreise und Cent-Ziffern lesbar bleiben.
 */
export async function openPdfPages(file: Blob, maxEdge = 1500) {
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
  const doc = await task.promise
  return {
    numPages: doc.numPages,
    async render(pageNo: number): Promise<Blob> {
      const page = await doc.getPage(pageNo)
      const base = page.getViewport({ scale: 1 })
      // Doppelseiten (quer) dürfen breiter werden, damit die Schrift gleich groß bleibt
      const scale = Math.min(3, maxEdge / base.height, (maxEdge * 1.6) / base.width)
      const vp = page.getViewport({ scale })
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(vp.width)
      canvas.height = Math.round(vp.height)
      await page.render({ canvas, canvasContext: canvas.getContext('2d')!, viewport: vp }).promise
      const blob = await new Promise<Blob>((r) => canvas.toBlob((b) => r(b!), 'image/jpeg', 0.85))
      canvas.width = canvas.height = 0
      page.cleanup()
      return blob
    },
    destroy: () => task.destroy(),
  }
}
