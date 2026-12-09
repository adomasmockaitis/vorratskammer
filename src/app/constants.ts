/** Auswahl-Listen für Onboarding & Profil. */

export const APPLIANCES = [
  { id: 'herd', label: 'Herdplatten' },
  { id: 'ofen', label: 'Backofen' },
  { id: 'airfryer', label: 'Airfryer' },
  { id: 'mikrowelle', label: 'Mikrowelle' },
  { id: 'reiskocher', label: 'Reiskocher' },
  { id: 'mixer', label: 'Standmixer' },
  { id: 'puerierstab', label: 'Pürierstab' },
  { id: 'wasserkocher', label: 'Wasserkocher' },
  { id: 'schnellkochtopf', label: 'Schnellkochtopf' },
  { id: 'kuechenmaschine', label: 'Küchenmaschine' },
  { id: 'wok', label: 'Wok' },
  { id: 'sandwichmaker', label: 'Sandwichmaker' },
] as const

export const MEASURING_TOOLS = [
  { id: 'waage', label: 'Küchenwaage' },
  { id: 'messbecher', label: 'Messbecher' },
  { id: 'messloeffel', label: 'Messlöffel' },
] as const

export const SHELF_DEFAULTS: { name: string; group: 'basis' | 'gewuerz' | 'sauce' | 'oel_essig' }[] = [
  { name: 'Salz', group: 'basis' },
  { name: 'Pfeffer', group: 'basis' },
  { name: 'Zucker', group: 'basis' },
  { name: 'Mehl', group: 'basis' },
  { name: 'Gemüsebrühe', group: 'basis' },
  { name: 'Olivenöl', group: 'oel_essig' },
  { name: 'Rapsöl', group: 'oel_essig' },
  { name: 'Sesamöl', group: 'oel_essig' },
  { name: 'Balsamico', group: 'oel_essig' },
  { name: 'Weißweinessig', group: 'oel_essig' },
  { name: 'Paprika edelsüß', group: 'gewuerz' },
  { name: 'Paprika geräuchert', group: 'gewuerz' },
  { name: 'Kreuzkümmel', group: 'gewuerz' },
  { name: 'Currypulver', group: 'gewuerz' },
  { name: 'Chiliflocken', group: 'gewuerz' },
  { name: 'Oregano', group: 'gewuerz' },
  { name: 'Thymian', group: 'gewuerz' },
  { name: 'Zimt', group: 'gewuerz' },
  { name: 'Muskat', group: 'gewuerz' },
  { name: 'Knoblauchpulver', group: 'gewuerz' },
  { name: 'Garam Masala', group: 'gewuerz' },
  { name: 'Sojasauce', group: 'sauce' },
  { name: 'Senf', group: 'sauce' },
  { name: 'Ketchup', group: 'sauce' },
  { name: 'Tomatenmark', group: 'sauce' },
  { name: 'Sriracha', group: 'sauce' },
  { name: 'Honig', group: 'sauce' },
  { name: 'Fischsauce', group: 'sauce' },
]

export const SHELF_GROUP_LABELS = { basis: 'Basics', oel_essig: 'Öle & Essig', gewuerz: 'Gewürze', sauce: 'Saucen & Pasten' } as const

export const DIETS = ['vegetarisch', 'vegan', 'pescetarisch', 'laktosefrei', 'glutenfrei', 'ohne Schwein'] as const

export const CRAVING_CHIPS = ['Scharf', 'Cremig', 'Knusprig', 'Frisch', 'Herzhaft', 'Comfort Food', 'High-Protein', 'Leicht', 'Süß'] as const

export const PANTRY_CATEGORY_LABELS = {
  gemuese: 'Gemüse',
  obst: 'Obst',
  kuehlregal: 'Kühlregal',
  fleisch_fisch: 'Fleisch & Fisch',
  trocken: 'Trockenware',
  konserven: 'Konserven',
  tiefkuehl: 'Tiefkühl',
  backen: 'Backen',
  getraenke: 'Getränke',
  reste: 'Reste',
  sonstiges: 'Sonstiges',
} as const

export const LEVEL_LABELS = { viel: 'Viel', wenig: 'Wenig', fast_leer: 'Fast leer' } as const

const APPLIANCE_LABEL_BY_ID: Record<string, string> = Object.fromEntries(APPLIANCES.map((a) => [a.id, a.label]))

/** Bekannte Geräte-ID → Label; eigene Geräte werden direkt als Name gespeichert. */
export function applianceLabel(idOrName: string): string {
  return APPLIANCE_LABEL_BY_ID[idOrName] ?? idOrName
}

export const isCustomAppliance = (idOrName: string) => !(idOrName in APPLIANCE_LABEL_BY_ID)
