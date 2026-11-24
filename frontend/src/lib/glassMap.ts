/**
 * The displacement map behind the top bar's glass refraction.
 *
 * Apple's Liquid Glass bends the page only along its curved edge and leaves the middle clear.
 * An SVG feDisplacementMap does the same when its map is neutral (128, 128) in the middle and
 * leans hard at the rim: red moves a pixel sideways, green moves it up or down. This builds
 * that map for a rounded rectangle, one pixel per CSS pixel, as RGBA bytes. Inside the bezel
 * each pixel samples the page from further in (opposite the edge's outward normal), so the
 * rim reads as a magnifying lens; the pull is strongest at the edge and eases to zero at the
 * bezel's inner line. Alpha is always 255, because a see-through map would dim the effect.
 */
export interface RefractionOptions {
  width: number
  height: number
  /** corner radius in pixels; clamped to a capsule when it is larger than half the height */
  radius: number
  /** how far in from the edge the bending reaches, in pixels */
  bezel: number
}

export function refractionMap({ width, height, radius, bezel }: RefractionOptions): Uint8ClampedArray<ArrayBuffer> {
  const data = new Uint8ClampedArray(width * height * 4)
  const halfWidth = width / 2
  const halfHeight = height / 2
  const corner = Math.min(radius, halfWidth, halfHeight)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const px = x + 0.5 - halfWidth
      const py = y + 0.5 - halfHeight
      // Signed distance to the rounded rectangle (negative inside) and the edge's outward normal.
      const qx = Math.abs(px) - (halfWidth - corner)
      const qy = Math.abs(py) - (halfHeight - corner)
      const ox = Math.max(qx, 0)
      const oy = Math.max(qy, 0)
      const outside = Math.hypot(ox, oy)
      const distance = outside + Math.min(Math.max(qx, qy), 0) - corner
      let nx = 0
      let ny = 0
      if (outside > 0) {
        nx = (ox / outside) * Math.sign(px)
        ny = (oy / outside) * Math.sign(py)
      } else if (qx > qy) {
        nx = Math.sign(px)
      } else {
        ny = Math.sign(py)
      }
      const depth = -distance
      const t = Math.min(Math.max(depth / bezel, 0), 1)
      const pull = depth < 0 ? 0 : (1 - t) * (1 - t)
      const i = (y * width + x) * 4
      data[i] = 128 - nx * pull * 127
      data[i + 1] = 128 - ny * pull * 127
      data[i + 2] = 128
      data[i + 3] = 255
    }
  }
  return data
}
