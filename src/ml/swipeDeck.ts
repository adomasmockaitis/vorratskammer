import type { RecipeCategory } from '../types'

/** Cold-Start-Karten: bewusst breit gestreut über Küchen, Aufwand und Geschmacksachsen. */
export interface SwipeDish {
  title: string
  description: string
  category: RecipeCategory
  cuisine: string
  axes: RadarAxis[]
}

export type RadarAxis = 'schnell' | 'protein' | 'herzhaft' | 'scharf' | 'cremig' | 'onepot' | 'frisch'

export const RADAR_AXES: { id: RadarAxis; label: string }[] = [
  { id: 'schnell', label: 'Schnell' },
  { id: 'protein', label: 'High-Protein' },
  { id: 'herzhaft', label: 'Herzhaft/Umami' },
  { id: 'scharf', label: 'Scharf' },
  { id: 'cremig', label: 'Cremig' },
  { id: 'onepot', label: 'One-Pot' },
  { id: 'frisch', label: 'Frisch & Leicht' },
]

export const SWIPE_DECK: SwipeDish[] = [
  { title: 'Spaghetti Carbonara', description: 'Ei, Pecorino, Guanciale, viel Pfeffer', category: 'pasta', cuisine: 'Italienisch', axes: ['herzhaft', 'cremig', 'schnell'] },
  { title: 'Chicken Tikka Masala', description: 'Hähnchen in würziger Tomaten-Sahne-Sauce', category: 'curry', cuisine: 'Indisch', axes: ['protein', 'cremig', 'scharf'] },
  { title: 'Rote-Linsen-Dal', description: 'Linsen, Kokosmilch, Kreuzkümmel, Koriander', category: 'onepot', cuisine: 'Indisch', axes: ['onepot', 'cremig'] },
  { title: 'Tacos al Pastor', description: 'Mariniertes Schwein, Ananas, Zwiebel, Koriander', category: 'mexikanisch', cuisine: 'Mexikanisch', axes: ['herzhaft', 'scharf'] },
  { title: 'Poke Bowl mit Lachs', description: 'Reis, roher Lachs, Avocado, Edamame, Sesam', category: 'bowl', cuisine: 'Hawaiianisch', axes: ['frisch', 'protein'] },
  { title: 'Ofengemüse mit Feta', description: 'Paprika, Zucchini, Zwiebeln, Feta vom Blech', category: 'ofen', cuisine: 'Mediterran', axes: ['frisch', 'onepot'] },
  { title: 'Ramen mit Ei', description: 'Kräftige Brühe, Nudeln, mariniertes Ei, Lauchzwiebel', category: 'suppe', cuisine: 'Japanisch', axes: ['herzhaft'] },
  { title: 'Shakshuka', description: 'Eier in würziger Tomaten-Paprika-Sauce', category: 'onepot', cuisine: 'Nahöstlich', axes: ['onepot', 'scharf', 'schnell'] },
  { title: 'Griechischer Salat', description: 'Tomate, Gurke, Oliven, Feta, Oregano', category: 'salat', cuisine: 'Griechisch', axes: ['frisch', 'schnell'] },
  { title: 'Chili con Carne', description: 'Hack, Bohnen, Mais, Chili, Kreuzkümmel', category: 'onepot', cuisine: 'Tex-Mex', axes: ['onepot', 'scharf', 'protein', 'herzhaft'] },
  { title: 'Pilzrisotto', description: 'Cremiger Reis mit Champignons und Parmesan', category: 'sonstiges', cuisine: 'Italienisch', axes: ['cremig', 'herzhaft'] },
  { title: 'Pad Thai', description: 'Reisnudeln, Tofu oder Garnelen, Erdnüsse, Limette', category: 'asiatisch', cuisine: 'Thailändisch', axes: ['schnell', 'herzhaft'] },
  { title: 'Overnight Oats', description: 'Haferflocken, Joghurt, Beeren, Nüsse', category: 'fruehstueck', cuisine: 'Frühstück', axes: ['frisch', 'schnell'] },
  { title: 'Hähnchen-Bowl mit Quinoa', description: 'Gegrilltes Hähnchen, Quinoa, Gemüse, Joghurt-Dip', category: 'bowl', cuisine: 'Fitness', axes: ['protein', 'frisch'] },
  { title: 'Käsespätzle', description: 'Spätzle, Bergkäse, Röstzwiebeln', category: 'sonstiges', cuisine: 'Schwäbisch', axes: ['cremig', 'herzhaft'] },
]
