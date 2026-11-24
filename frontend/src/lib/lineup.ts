/** The race order as a stack: the car at index 0 leads, the rest follow in their places. */

export function startingOrder(count: number): number[] {
  return Array.from({ length: count }, (_, index) => index)
}

/** `car` takes the lead; the old leader drops to second and everyone it passed moves back one. */
export function leadWith(order: readonly number[], car: number): number[] {
  if (!order.includes(car)) return order.slice()
  return [car, ...order.filter((other) => other !== car)]
}
