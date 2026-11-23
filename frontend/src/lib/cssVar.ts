/** Read a design token from tokens.css, so the 3D scene uses the same colours as the pages. */
export function cssVar(name: string, fallback = '#000000'): string {
  if (typeof document === 'undefined') return fallback
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  return value || fallback
}
