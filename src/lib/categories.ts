import type { PantryCategory } from '../types'
import { normalizeName } from './nutrition'

/** Grobe Kategorie aus dem Zutatennamen (für Einkaufsliste/Filter, wenn keine KI-Kategorie da ist). */
const RULES: [PantryCategory, RegExp][] = [
  ['tiefkuehl', /\b(tk|tiefkühl|gefroren)|pommes|fischstäbchen/],
  ['fleisch_fisch', /hähnchen|huhn|hühner|pute|rind|schwein|hack|speck|schinken|salami|wurst|bratwurst|lachs|thunfisch|fisch|garnele|shrimp|filet|steak|gyros|kassler/],
  ['kuehlregal', /milch|joghurt|quark|käse|butter|sahne|schmand|crème|creme|ei(er)?\b|mozzarella|feta|parmesan|frischkäse|skyr|tofu|teig\b|blätterteig|flammkuchenteig/],
  ['obst', /apfel|äpfel|banane|birne|zitrone|limette|orange|mandarine|clementine|beere|traube|kiwi|mango|ananas|avocado/],
  ['gemuese', /tomate|gurke|paprika|zwiebel|knoblauch|kartoffel|möhre|karotte|salat|spinat|brokkoli|blumenkohl|zucchini|aubergine|pilz|champignon|lauch|porree|kohl|kürbis|sellerie|ingwer|chili|bohne|erbse|mais|petersilie|basilikum|koriander|schnittlauch/],
  ['konserven', /dose|passiert|gehackte tomaten|tomatenmark|kokosmilch|kichererbsen|kidney|oliven/],
  ['backen', /mehl|zucker|hefe|backpulver|vanille|stärke|kakao|schokolade/],
  ['trocken', /nudel|pasta|spaghetti|penne|reis|linsen|couscous|bulgur|haferflocken|müsli|brot|toast|tortilla|wraps|cracker|nüsse|mandel/],
  ['getraenke', /saft|wasser|limo|cola|bier|wein/],
]

export function guessCategory(name: string): PantryCategory {
  const n = normalizeName(name)
  for (const [cat, re] of RULES) if (re.test(n)) return cat
  return 'sonstiges'
}
