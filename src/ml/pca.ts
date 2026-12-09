/**
 * Lokale PCA (Top-2-Komponenten) per Power-Iteration mit Deflation.
 * Arbeitet über die Gram-Matrix-freie Variante: X^T X v wird als X^T (X v) berechnet,
 * damit 768 Dimensionen × ein paar hundert Punkte schnell bleiben.
 */
import { dot, mean, normalize, scale, sub } from './vec'

export interface PcaResult {
  mean: number[]
  components: [number[], number[]]
  project: (v: number[]) => [number, number]
}

function powerIteration(X: number[][], deflate: number[] | null, iters = 60): number[] {
  const d = X[0].length
  // deterministischer Start, damit die Galaxie nicht bei jedem Öffnen springt
  let v = normalize(Array.from({ length: d }, (_, i) => Math.sin(i * 12.9898 + 1) + 1.1))
  for (let k = 0; k < iters; k++) {
    if (deflate) v = sub(v, scale(deflate, dot(v, deflate)))
    const Xv = X.map((row) => dot(row, v))
    const next = new Array<number>(d).fill(0)
    for (let r = 0; r < X.length; r++) {
      const f = Xv[r]
      const row = X[r]
      for (let i = 0; i < d; i++) next[i] += row[i] * f
    }
    if (deflate) {
      const p = dot(next, deflate)
      for (let i = 0; i < d; i++) next[i] -= deflate[i] * p
    }
    v = normalize(next)
  }
  return v
}

export function pca2(vectors: number[][]): PcaResult | null {
  if (vectors.length < 3) return null
  const m = mean(vectors)
  const X = vectors.map((v) => sub(v, m))
  const c1 = powerIteration(X, null)
  const c2 = powerIteration(X, c1)
  return {
    mean: m,
    components: [c1, c2],
    project: (v) => {
      const c = sub(v, m)
      return [dot(c, c1), dot(c, c2)]
    },
  }
}
