/**
 * Console lines tagged with the part of the app they come from, so a problem is easy to
 * find: filter the browser console by "[SimRig" for everything, or "[SimRig garage]" for
 * the 3D cars alone.
 */
type Area = 'garage' | 'scene' | 'moment'

export const log = {
  info(area: Area, message: string, ...detail: unknown[]) {
    console.info(`[SimRig ${area}] ${message}`, ...detail)
  },
  warn(area: Area, message: string, ...detail: unknown[]) {
    console.warn(`[SimRig ${area}] ${message}`, ...detail)
  },
}
