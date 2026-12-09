/** Kleine Vektor-Mathematik ohne Abhängigkeiten. */

export const zeros = (n: number) => new Array<number>(n).fill(0)

export function dot(a: number[], b: number[]) {
  let s = 0
  const n = Math.min(a.length, b.length)
  for (let i = 0; i < n; i++) s += a[i] * b[i]
  return s
}

export const norm = (a: number[]) => Math.sqrt(dot(a, a))

export function normalize(a: number[]) {
  const n = norm(a) || 1
  return a.map((x) => x / n)
}

export function cosine(a: number[], b: number[]) {
  const d = norm(a) * norm(b)
  return d ? dot(a, b) / d : 0
}

export const add = (a: number[], b: number[]) => a.map((x, i) => x + (b[i] ?? 0))
export const sub = (a: number[], b: number[]) => a.map((x, i) => x - (b[i] ?? 0))
export const scale = (a: number[], f: number) => a.map((x) => x * f)

export function mean(vs: number[][]) {
  if (!vs.length) return []
  let acc = zeros(vs[0].length)
  for (const v of vs) acc = add(acc, v)
  return scale(acc, 1 / vs.length)
}
