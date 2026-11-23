/**
 * Test data for the garage picker and plate, for development only. Open the home page with
 * ?cars=worst (or one, empty) on the dev server and flip between them with the toggle at the
 * bottom. The worst case mixes what a team really types in for its own models: a long
 * accented name, a three-letter one, one letter, a class the app does not know, no palette,
 * one colour, five colours in capitals, and the same colour twice.
 */
import type { Car } from '../api'

const SEED_RED = ['#e10600', '#15151e', '#f2f2f2']

export const GARAGE_FIXTURES: Record<string, Car[]> = {
  worst: [
    { id: 1, name: 'LP5000 Quattrovalvole Coupé', class: 'Road', model_path: null, palette: SEED_RED },
    { id: 2, name: 'GTR', class: 'GT', model_path: null, palette: [] },
    { id: 3, name: 'Speedster 2004 Anniversary Edition', class: 'Hypercar', model_path: null, palette: ['#0090ff'] },
    { id: 4, name: 'X', class: 'Grand Touring Endurance', model_path: null, palette: ['#F5A623', '#101418', '#E8E8E8', '#d50000', '#c9c6bd'] },
    { id: 5, name: 'Cinque Roadster', class: 'Road', model_path: null, palette: ['#ffffff', '#ffffff', '#3a3c40'] },
    { id: 6, name: 'Formula Hybrid', class: 'Formula', model_path: null, palette: SEED_RED },
  ],
  one: [{ id: 1, name: 'Formula Hybrid', class: 'Formula', model_path: null, palette: SEED_RED }],
  empty: [],
}
