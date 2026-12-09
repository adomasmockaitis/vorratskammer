import type { Nutrition100 } from '../types'

export interface FoodEntry {
  key: string            // canonical German name, lowercase, e.g. 'zwiebel'
  aliases: string[]      // lowercase alternative names/plurals/variants, e.g. ['zwiebeln','gemüsezwiebel','rote zwiebel']
  per100: Nutrition100   // { kcal, protein, carbs, fat, fiber } per 100 g (or 100 ml for liquids), realistic BLS/USDA values
  densityGPerMl?: number // grams per ml for liquids/powders/grains (water 1.0, oil 0.92, flour 0.55, rice raw 0.85, sugar 0.85, honey 1.4)
  pieceGrams?: number    // typical weight of 1 piece (egg 60, onion 100, knoblauch 4 = one clove, tomate 120, kartoffel 150, karotte 80, paprika 160, zitrone 100, banane 120, apfel 150, tortilla 40)
  shelfLifeDays?: number // typical shelf life after purchase (fresh herbs 5, minced meat 2, milk 7, eggs 21, dry pasta 365, canned 730)
  staple?: boolean       // true for spice-rack basics (salt, pepper, oils, vinegars, soy sauce, spices, broth powder, mustard, ketchup, honey, sugar, flour)
}

export const FOOD_TABLE: FoodEntry[] = [
  // Gemüse
  { key: 'zwiebel', aliases: ['zwiebeln', 'gemüsezwiebel', 'rote zwiebel', 'speisezwiebel'], per100: { kcal: 40, protein: 1.1, carbs: 9.3, fat: 0.1, fiber: 1.7 }, pieceGrams: 100, shelfLifeDays: 30 },
  { key: 'schalotte', aliases: ['schalotten'], per100: { kcal: 72, protein: 2.5, carbs: 16.8, fat: 0.1, fiber: 3.2 }, pieceGrams: 35, shelfLifeDays: 30 },
  { key: 'frühlingszwiebel', aliases: ['frühlingszwiebeln', 'lauchzwiebel', 'lauchzwiebeln', 'jungzwiebel'], per100: { kcal: 32, protein: 1.8, carbs: 7.3, fat: 0.2, fiber: 2.6 }, pieceGrams: 15, shelfLifeDays: 7 },
  { key: 'knoblauch', aliases: ['knoblauchzehe', 'knoblauchzehen', 'knobi'], per100: { kcal: 149, protein: 6.4, carbs: 33.1, fat: 0.5, fiber: 2.1 }, pieceGrams: 4, shelfLifeDays: 45 },
  { key: 'tomate', aliases: ['tomaten', 'rispentomate', 'rispentomaten', 'strauchtomate'], per100: { kcal: 18, protein: 0.9, carbs: 3.9, fat: 0.2, fiber: 1.2 }, pieceGrams: 120, shelfLifeDays: 7 },
  { key: 'cherrytomate', aliases: ['cherrytomaten', 'kirschtomate', 'kirschtomaten', 'cocktailtomaten'], per100: { kcal: 18, protein: 0.9, carbs: 3.9, fat: 0.2, fiber: 1.2 }, pieceGrams: 15, shelfLifeDays: 7 },
  { key: 'kartoffel', aliases: ['kartoffeln', 'festkochende kartoffeln', 'mehligkochende kartoffeln'], per100: { kcal: 77, protein: 2.0, carbs: 17.5, fat: 0.1, fiber: 2.2 }, pieceGrams: 150, shelfLifeDays: 30 },
  { key: 'süßkartoffel', aliases: ['süßkartoffeln', 'batate'], per100: { kcal: 86, protein: 1.6, carbs: 20.1, fat: 0.1, fiber: 3.0 }, pieceGrams: 250, shelfLifeDays: 21 },
  { key: 'karotte', aliases: ['karotten', 'möhre', 'möhren', 'gelbe rübe'], per100: { kcal: 41, protein: 0.9, carbs: 9.6, fat: 0.2, fiber: 2.8 }, pieceGrams: 80, shelfLifeDays: 14 },
  { key: 'paprika', aliases: ['paprikaschote', 'paprikaschoten', 'rote paprika', 'gelbe paprika', 'grüne paprika'], per100: { kcal: 31, protein: 1.0, carbs: 6.0, fat: 0.3, fiber: 2.1 }, pieceGrams: 160, shelfLifeDays: 7 },
  { key: 'gurke', aliases: ['gurken', 'salatgurke', 'schlangengurke'], per100: { kcal: 15, protein: 0.7, carbs: 3.6, fat: 0.1, fiber: 0.5 }, pieceGrams: 400, shelfLifeDays: 7 },
  { key: 'zucchini', aliases: ['zucchinis'], per100: { kcal: 17, protein: 1.2, carbs: 3.1, fat: 0.3, fiber: 1.0 }, pieceGrams: 220, shelfLifeDays: 7 },
  { key: 'aubergine', aliases: ['auberginen', 'eierfrucht'], per100: { kcal: 25, protein: 1.0, carbs: 5.9, fat: 0.2, fiber: 3.0 }, pieceGrams: 300, shelfLifeDays: 7 },
  { key: 'brokkoli', aliases: ['broccoli'], per100: { kcal: 34, protein: 2.8, carbs: 6.6, fat: 0.4, fiber: 2.6 }, pieceGrams: 400, shelfLifeDays: 5 },
  { key: 'blumenkohl', aliases: ['blumenkohlröschen'], per100: { kcal: 25, protein: 1.9, carbs: 5.0, fat: 0.3, fiber: 2.0 }, pieceGrams: 600, shelfLifeDays: 7 },
  { key: 'spinat', aliases: ['blattspinat', 'babyspinat'], per100: { kcal: 23, protein: 2.9, carbs: 3.6, fat: 0.4, fiber: 2.2 }, shelfLifeDays: 4 },
  { key: 'champignons', aliases: ['champignon', 'braune champignons', 'weiße champignons', 'pilze'], per100: { kcal: 22, protein: 3.1, carbs: 3.3, fat: 0.3, fiber: 1.0 }, pieceGrams: 20, shelfLifeDays: 5 },
  { key: 'lauch', aliases: ['porree', 'stangenlauch'], per100: { kcal: 61, protein: 1.5, carbs: 14.2, fat: 0.3, fiber: 1.8 }, pieceGrams: 200, shelfLifeDays: 10 },
  { key: 'staudensellerie', aliases: ['stangensellerie', 'bleichsellerie', 'selleriestange'], per100: { kcal: 16, protein: 0.7, carbs: 3.0, fat: 0.2, fiber: 1.6 }, pieceGrams: 40, shelfLifeDays: 10 },
  { key: 'knollensellerie', aliases: ['sellerie', 'sellerieknolle'], per100: { kcal: 42, protein: 1.5, carbs: 9.2, fat: 0.3, fiber: 1.8 }, pieceGrams: 500, shelfLifeDays: 21 },
  { key: 'weißkohl', aliases: ['weißkraut', 'kohl'], per100: { kcal: 25, protein: 1.3, carbs: 5.8, fat: 0.1, fiber: 2.5 }, pieceGrams: 1000, shelfLifeDays: 21 },
  { key: 'rotkohl', aliases: ['rotkraut', 'blaukraut'], per100: { kcal: 31, protein: 1.4, carbs: 7.4, fat: 0.2, fiber: 2.1 }, pieceGrams: 1000, shelfLifeDays: 21 },
  { key: 'grünkohl', aliases: ['kale'], per100: { kcal: 49, protein: 4.3, carbs: 8.8, fat: 0.9, fiber: 3.6 }, shelfLifeDays: 5 },
  { key: 'rosenkohl', aliases: ['kohlsprossen'], per100: { kcal: 43, protein: 3.4, carbs: 9.0, fat: 0.3, fiber: 3.8 }, pieceGrams: 15, shelfLifeDays: 7 },
  { key: 'kürbis', aliases: ['hokkaido', 'hokkaidokürbis', 'butternut', 'butternutkürbis'], per100: { kcal: 26, protein: 1.0, carbs: 6.5, fat: 0.1, fiber: 0.5 }, pieceGrams: 1000, shelfLifeDays: 30 },
  { key: 'erbsen', aliases: ['gartenerbsen', 'tiefkühlerbsen', 'tk-erbsen'], per100: { kcal: 81, protein: 5.4, carbs: 14.5, fat: 0.4, fiber: 5.7 }, shelfLifeDays: 180 },
  { key: 'grüne bohnen', aliases: ['buschbohnen', 'stangenbohnen', 'brechbohnen'], per100: { kcal: 31, protein: 1.8, carbs: 7.0, fat: 0.2, fiber: 2.7 }, shelfLifeDays: 5 },
  { key: 'spargel', aliases: ['grüner spargel', 'weißer spargel'], per100: { kcal: 20, protein: 2.2, carbs: 3.9, fat: 0.1, fiber: 2.1 }, pieceGrams: 25, shelfLifeDays: 4 },
  { key: 'radieschen', aliases: ['radies'], per100: { kcal: 16, protein: 0.7, carbs: 3.4, fat: 0.1, fiber: 1.6 }, pieceGrams: 10, shelfLifeDays: 7 },
  { key: 'rote bete', aliases: ['rote beete', 'rahnen'], per100: { kcal: 43, protein: 1.6, carbs: 9.6, fat: 0.2, fiber: 2.8 }, pieceGrams: 150, shelfLifeDays: 21 },
  { key: 'fenchel', aliases: ['fenchelknolle'], per100: { kcal: 31, protein: 1.2, carbs: 7.3, fat: 0.2, fiber: 3.1 }, pieceGrams: 250, shelfLifeDays: 7 },
  { key: 'rucola', aliases: ['rauke'], per100: { kcal: 25, protein: 2.6, carbs: 3.7, fat: 0.7, fiber: 1.6 }, shelfLifeDays: 4 },
  { key: 'eisbergsalat', aliases: ['kopfsalat', 'blattsalat', 'salat', 'römersalat'], per100: { kcal: 14, protein: 0.9, carbs: 3.0, fat: 0.1, fiber: 1.2 }, pieceGrams: 400, shelfLifeDays: 5 },
  { key: 'feldsalat', aliases: ['rapunzel', 'vogerlsalat', 'nüsslisalat'], per100: { kcal: 21, protein: 2.0, carbs: 3.6, fat: 0.4, fiber: 1.5 }, shelfLifeDays: 4 },
  { key: 'avocado', aliases: ['avocados'], per100: { kcal: 160, protein: 2.0, carbs: 8.5, fat: 14.7, fiber: 6.7 }, pieceGrams: 150, shelfLifeDays: 5 },
  { key: 'ingwer', aliases: ['ingwerwurzel', 'frischer ingwer'], per100: { kcal: 80, protein: 1.8, carbs: 17.8, fat: 0.8, fiber: 2.0 }, shelfLifeDays: 21 },
  { key: 'chilischote', aliases: ['chili', 'peperoni', 'jalapeño', 'chilischoten'], per100: { kcal: 40, protein: 1.9, carbs: 8.8, fat: 0.4, fiber: 1.5 }, pieceGrams: 15, shelfLifeDays: 10 },
  { key: 'oliven', aliases: ['schwarze oliven', 'grüne oliven', 'olive'], per100: { kcal: 115, protein: 0.8, carbs: 6.3, fat: 10.7, fiber: 3.2 }, pieceGrams: 4, shelfLifeDays: 30 },

  // Obst
  { key: 'apfel', aliases: ['äpfel', 'elstar', 'braeburn'], per100: { kcal: 52, protein: 0.3, carbs: 13.8, fat: 0.2, fiber: 2.4 }, pieceGrams: 150, shelfLifeDays: 21 },
  { key: 'banane', aliases: ['bananen'], per100: { kcal: 89, protein: 1.1, carbs: 22.8, fat: 0.3, fiber: 2.6 }, pieceGrams: 120, shelfLifeDays: 6 },
  { key: 'zitrone', aliases: ['zitronen', 'zitronensaft', 'bio-zitrone'], per100: { kcal: 29, protein: 1.1, carbs: 9.3, fat: 0.3, fiber: 2.8 }, densityGPerMl: 1.0, pieceGrams: 100, shelfLifeDays: 14 },
  { key: 'limette', aliases: ['limetten', 'limettensaft'], per100: { kcal: 30, protein: 0.7, carbs: 10.5, fat: 0.2, fiber: 2.8 }, densityGPerMl: 1.0, pieceGrams: 60, shelfLifeDays: 14 },
  { key: 'orange', aliases: ['orangen', 'apfelsine'], per100: { kcal: 47, protein: 0.9, carbs: 11.8, fat: 0.1, fiber: 2.4 }, pieceGrams: 180, shelfLifeDays: 14 },
  { key: 'birne', aliases: ['birnen'], per100: { kcal: 57, protein: 0.4, carbs: 15.2, fat: 0.1, fiber: 3.1 }, pieceGrams: 160, shelfLifeDays: 7 },
  { key: 'erdbeeren', aliases: ['erdbeere'], per100: { kcal: 32, protein: 0.7, carbs: 7.7, fat: 0.3, fiber: 2.0 }, pieceGrams: 15, shelfLifeDays: 3 },
  { key: 'heidelbeeren', aliases: ['blaubeeren', 'heidelbeere', 'blaubeere'], per100: { kcal: 57, protein: 0.7, carbs: 14.5, fat: 0.3, fiber: 2.4 }, shelfLifeDays: 5 },
  { key: 'himbeeren', aliases: ['himbeere'], per100: { kcal: 52, protein: 1.2, carbs: 11.9, fat: 0.7, fiber: 6.5 }, shelfLifeDays: 3 },
  { key: 'mango', aliases: ['mangos'], per100: { kcal: 60, protein: 0.8, carbs: 15.0, fat: 0.4, fiber: 1.6 }, pieceGrams: 300, shelfLifeDays: 6 },
  { key: 'ananas', aliases: ['ananasscheiben'], per100: { kcal: 50, protein: 0.5, carbs: 13.1, fat: 0.1, fiber: 1.4 }, pieceGrams: 900, shelfLifeDays: 7 },
  { key: 'weintrauben', aliases: ['trauben', 'rote trauben', 'grüne trauben'], per100: { kcal: 69, protein: 0.7, carbs: 18.1, fat: 0.2, fiber: 0.9 }, shelfLifeDays: 7 },
  { key: 'datteln', aliases: ['dattel', 'medjool datteln', 'getrocknete datteln'], per100: { kcal: 277, protein: 1.8, carbs: 75.0, fat: 0.2, fiber: 6.7 }, pieceGrams: 10, shelfLifeDays: 180 },
  { key: 'rosinen', aliases: ['sultaninen', 'weinbeeren'], per100: { kcal: 299, protein: 3.1, carbs: 79.2, fat: 0.5, fiber: 3.7 }, shelfLifeDays: 365 },

  // Frische Kräuter
  { key: 'petersilie', aliases: ['glatte petersilie', 'krause petersilie'], per100: { kcal: 36, protein: 3.0, carbs: 6.3, fat: 0.8, fiber: 3.3 }, shelfLifeDays: 5 },
  { key: 'basilikum', aliases: ['frischer basilikum'], per100: { kcal: 23, protein: 3.2, carbs: 2.7, fat: 0.6, fiber: 1.6 }, shelfLifeDays: 5 },
  { key: 'koriander', aliases: ['frischer koriander', 'koriandergrün'], per100: { kcal: 23, protein: 2.1, carbs: 3.7, fat: 0.5, fiber: 2.8 }, shelfLifeDays: 5 },
  { key: 'schnittlauch', aliases: ['schnittlauchröllchen'], per100: { kcal: 30, protein: 3.3, carbs: 4.4, fat: 0.7, fiber: 2.5 }, shelfLifeDays: 5 },
  { key: 'dill', aliases: ['frischer dill'], per100: { kcal: 43, protein: 3.5, carbs: 7.0, fat: 1.1, fiber: 2.1 }, shelfLifeDays: 5 },
  { key: 'rosmarin', aliases: ['frischer rosmarin', 'rosmarinzweig'], per100: { kcal: 131, protein: 3.3, carbs: 20.7, fat: 5.9, fiber: 14.1 }, shelfLifeDays: 10 },
  { key: 'thymian', aliases: ['frischer thymian', 'thymianzweig'], per100: { kcal: 101, protein: 5.6, carbs: 24.5, fat: 1.7, fiber: 14.0 }, shelfLifeDays: 10 },
  { key: 'minze', aliases: ['pfefferminze', 'frische minze'], per100: { kcal: 44, protein: 3.3, carbs: 8.4, fat: 0.7, fiber: 6.8 }, shelfLifeDays: 5 },

  // Milchprodukte & Eier
  { key: 'milch', aliases: ['vollmilch', 'fettarme milch', 'h-milch', 'kuhmilch'], per100: { kcal: 64, protein: 3.3, carbs: 4.8, fat: 3.5, fiber: 0.0 }, densityGPerMl: 1.03, shelfLifeDays: 7 },
  { key: 'hafermilch', aliases: ['haferdrink'], per100: { kcal: 45, protein: 0.8, carbs: 6.7, fat: 1.5, fiber: 0.8 }, densityGPerMl: 1.02, shelfLifeDays: 7 },
  { key: 'sojamilch', aliases: ['sojadrink'], per100: { kcal: 39, protein: 3.3, carbs: 2.0, fat: 1.8, fiber: 0.5 }, densityGPerMl: 1.02, shelfLifeDays: 7 },
  { key: 'joghurt', aliases: ['naturjoghurt', 'griechischer joghurt'], per100: { kcal: 61, protein: 3.5, carbs: 4.7, fat: 3.3, fiber: 0.0 }, densityGPerMl: 1.03, shelfLifeDays: 14 },
  { key: 'skyr', aliases: ['skyr natur'], per100: { kcal: 63, protein: 11.0, carbs: 4.0, fat: 0.2, fiber: 0.0 }, densityGPerMl: 1.03, shelfLifeDays: 14 },
  { key: 'quark', aliases: ['magerquark', 'speisequark'], per100: { kcal: 67, protein: 12.0, carbs: 4.0, fat: 0.3, fiber: 0.0 }, shelfLifeDays: 14 },
  { key: 'feta', aliases: ['schafskäse', 'hirtenkäse'], per100: { kcal: 264, protein: 14.2, carbs: 4.1, fat: 21.3, fiber: 0.0 }, shelfLifeDays: 21 },
  { key: 'mozzarella', aliases: ['mozzarellakugel', 'büffelmozzarella'], per100: { kcal: 280, protein: 22.0, carbs: 2.2, fat: 20.0, fiber: 0.0 }, pieceGrams: 125, shelfLifeDays: 14 },
  { key: 'gouda', aliases: ['schnittkäse', 'käse', 'reibekäse', 'emmental', 'cheddar'], per100: { kcal: 356, protein: 25.0, carbs: 2.2, fat: 27.4, fiber: 0.0 }, shelfLifeDays: 30 },
  { key: 'parmesan', aliases: ['parmigiano', 'grana padano', 'hartkäse'], per100: { kcal: 431, protein: 38.5, carbs: 4.1, fat: 28.6, fiber: 0.0 }, shelfLifeDays: 60 },
  { key: 'ricotta', aliases: ['ricottakäse'], per100: { kcal: 174, protein: 11.3, carbs: 3.0, fat: 13.0, fiber: 0.0 }, shelfLifeDays: 10 },
  { key: 'mascarpone', aliases: ['mascarponekäse'], per100: { kcal: 429, protein: 4.8, carbs: 3.6, fat: 44.0, fiber: 0.0 }, shelfLifeDays: 10 },
  { key: 'sahne', aliases: ['schlagsahne', 'kochsahne', 'rahm'], per100: { kcal: 292, protein: 2.4, carbs: 3.2, fat: 30.0, fiber: 0.0 }, densityGPerMl: 1.0, shelfLifeDays: 10 },
  { key: 'schmand', aliases: ['sauerrahm'], per100: { kcal: 240, protein: 2.5, carbs: 3.5, fat: 24.0, fiber: 0.0 }, shelfLifeDays: 14 },
  { key: 'crème fraîche', aliases: ['creme fraiche'], per100: { kcal: 292, protein: 2.3, carbs: 2.9, fat: 30.0, fiber: 0.0 }, shelfLifeDays: 14 },
  { key: 'butter', aliases: ['süßrahmbutter', 'gesalzene butter'], per100: { kcal: 717, protein: 0.9, carbs: 0.1, fat: 81.1, fiber: 0.0 }, shelfLifeDays: 30 },
  { key: 'frischkäse', aliases: ['doppelrahmfrischkäse', 'philadelphia'], per100: { kcal: 245, protein: 5.5, carbs: 3.4, fat: 23.5, fiber: 0.0 }, shelfLifeDays: 14 },
  { key: 'ei', aliases: ['eier', 'hühnerei', 'eigelb', 'eiweiß'], per100: { kcal: 143, protein: 12.6, carbs: 0.7, fat: 9.5, fiber: 0.0 }, pieceGrams: 60, shelfLifeDays: 21 },

  // Fleisch & Fisch
  { key: 'hähnchenbrust', aliases: ['hähnchenbrustfilet', 'hühnerbrust', 'hähnchen', 'hähnchenfilet'], per100: { kcal: 110, protein: 23.1, carbs: 0.0, fat: 1.2, fiber: 0.0 }, pieceGrams: 180, shelfLifeDays: 3 },
  { key: 'putenbrust', aliases: ['putenschnitzel', 'pute'], per100: { kcal: 104, protein: 24.0, carbs: 0.0, fat: 1.0, fiber: 0.0 }, pieceGrams: 180, shelfLifeDays: 3 },
  { key: 'hackfleisch gemischt', aliases: ['gemischtes hackfleisch', 'hackfleisch', 'hack'], per100: { kcal: 240, protein: 18.0, carbs: 0.0, fat: 18.5, fiber: 0.0 }, shelfLifeDays: 2 },
  { key: 'rinderhack', aliases: ['rinderhackfleisch', 'tatar'], per100: { kcal: 215, protein: 20.0, carbs: 0.0, fat: 15.0, fiber: 0.0 }, shelfLifeDays: 2 },
  { key: 'rindfleisch', aliases: ['rindersteak', 'rinderfilet', 'gulasch'], per100: { kcal: 143, protein: 21.5, carbs: 0.0, fat: 6.0, fiber: 0.0 }, shelfLifeDays: 3 },
  { key: 'schweinefilet', aliases: ['schweineschnitzel', 'schweinefleisch'], per100: { kcal: 120, protein: 21.0, carbs: 0.0, fat: 3.5, fiber: 0.0 }, shelfLifeDays: 3 },
  { key: 'speck', aliases: ['bauchspeck', 'bacon', 'schinkenspeck', 'speckwürfel'], per100: { kcal: 417, protein: 13.0, carbs: 1.0, fat: 40.0, fiber: 0.0 }, shelfLifeDays: 21 },
  { key: 'kochschinken', aliases: ['schinken', 'hinterschinken'], per100: { kcal: 108, protein: 19.0, carbs: 1.0, fat: 3.0, fiber: 0.0 }, shelfLifeDays: 7 },
  { key: 'chorizo', aliases: ['salami', 'paprikawurst'], per100: { kcal: 455, protein: 24.1, carbs: 1.9, fat: 38.3, fiber: 0.0 }, shelfLifeDays: 30 },
  { key: 'lachs', aliases: ['lachsfilet', 'räucherlachs'], per100: { kcal: 208, protein: 20.4, carbs: 0.0, fat: 13.4, fiber: 0.0 }, pieceGrams: 150, shelfLifeDays: 2 },
  { key: 'thunfisch dose', aliases: ['thunfisch', 'thunfisch im eigenen saft'], per100: { kcal: 116, protein: 25.5, carbs: 0.0, fat: 1.0, fiber: 0.0 }, shelfLifeDays: 730 },
  { key: 'kabeljau', aliases: ['seelachs', 'weißfisch', 'fischfilet'], per100: { kcal: 82, protein: 17.8, carbs: 0.0, fat: 0.7, fiber: 0.0 }, pieceGrams: 150, shelfLifeDays: 2 },
  { key: 'garnelen', aliases: ['shrimps', 'scampi', 'riesengarnelen'], per100: { kcal: 85, protein: 20.1, carbs: 0.0, fat: 0.5, fiber: 0.0 }, shelfLifeDays: 2 },

  // Pflanzliche Proteine
  { key: 'tofu', aliases: ['naturtofu', 'räuchertofu', 'seidentofu'], per100: { kcal: 76, protein: 8.1, carbs: 1.9, fat: 4.8, fiber: 0.3 }, shelfLifeDays: 21 },
  { key: 'tempeh', aliases: ['sojatempeh'], per100: { kcal: 193, protein: 20.3, carbs: 7.6, fat: 10.8, fiber: 5.0 }, shelfLifeDays: 14 },

  // Hülsenfrüchte (trocken & Dose)
  { key: 'kichererbsen', aliases: ['kichererbsen dose', 'kichererbsen gekocht'], per100: { kcal: 164, protein: 8.9, carbs: 27.4, fat: 2.6, fiber: 7.6 }, shelfLifeDays: 730 },
  { key: 'kichererbsen trocken', aliases: ['getrocknete kichererbsen'], per100: { kcal: 364, protein: 19.3, carbs: 60.7, fat: 6.0, fiber: 17.4 }, shelfLifeDays: 365 },
  { key: 'kidneybohnen', aliases: ['rote bohnen', 'kidneybohnen dose'], per100: { kcal: 127, protein: 8.7, carbs: 22.8, fat: 0.5, fiber: 6.4 }, shelfLifeDays: 730 },
  { key: 'schwarze bohnen', aliases: ['black beans', 'schwarze bohnen dose'], per100: { kcal: 132, protein: 8.9, carbs: 23.7, fat: 0.5, fiber: 8.7 }, shelfLifeDays: 730 },
  { key: 'weiße bohnen', aliases: ['cannellini bohnen', 'weiße bohnen dose'], per100: { kcal: 139, protein: 9.7, carbs: 25.1, fat: 0.4, fiber: 6.3 }, shelfLifeDays: 730 },
  { key: 'linsen rot', aliases: ['rote linsen', 'rote linsen trocken'], per100: { kcal: 353, protein: 24.6, carbs: 63.4, fat: 1.1, fiber: 10.7 }, densityGPerMl: 0.85, shelfLifeDays: 365 },
  { key: 'linsen braun', aliases: ['braune linsen', 'tellerlinsen', 'belugalinsen', 'berg-linsen'], per100: { kcal: 352, protein: 24.6, carbs: 63.4, fat: 1.1, fiber: 10.7 }, densityGPerMl: 0.85, shelfLifeDays: 365 },

  // Getreide, Pasta & Backwaren
  { key: 'nudeln', aliases: ['pasta', 'spaghetti', 'penne', 'fusilli', 'tagliatelle', 'macaroni'], per100: { kcal: 371, protein: 13.0, carbs: 74.7, fat: 1.5, fiber: 3.2 }, shelfLifeDays: 365 },
  { key: 'vollkornnudeln', aliases: ['vollkornspaghetti', 'vollkornpenne'], per100: { kcal: 348, protein: 13.4, carbs: 66.2, fat: 2.5, fiber: 9.0 }, shelfLifeDays: 365 },
  { key: 'reis', aliases: ['langkornreis', 'jasminreis', 'parboiled reis'], per100: { kcal: 365, protein: 7.1, carbs: 80.0, fat: 0.7, fiber: 1.3 }, densityGPerMl: 0.85, shelfLifeDays: 365 },
  { key: 'basmati-reis', aliases: ['basmatireis', 'basmati'], per100: { kcal: 356, protein: 8.5, carbs: 77.8, fat: 0.9, fiber: 1.0 }, densityGPerMl: 0.85, shelfLifeDays: 365 },
  { key: 'risottoreis', aliases: ['arborio', 'carnaroli'], per100: { kcal: 358, protein: 6.5, carbs: 79.0, fat: 0.6, fiber: 1.0 }, densityGPerMl: 0.85, shelfLifeDays: 365 },
  { key: 'couscous', aliases: ['kuskus'], per100: { kcal: 376, protein: 12.8, carbs: 77.4, fat: 0.6, fiber: 5.0 }, densityGPerMl: 0.65, shelfLifeDays: 365 },
  { key: 'bulgur', aliases: ['weizenbulgur'], per100: { kcal: 342, protein: 12.3, carbs: 75.9, fat: 1.3, fiber: 12.5 }, densityGPerMl: 0.75, shelfLifeDays: 365 },
  { key: 'haferflocken', aliases: ['zarte haferflocken', 'kernige haferflocken', 'hafer'], per100: { kcal: 372, protein: 13.5, carbs: 58.7, fat: 7.0, fiber: 10.0 }, densityGPerMl: 0.42, shelfLifeDays: 365 },
  { key: 'quinoa', aliases: ['quinoasamen'], per100: { kcal: 368, protein: 14.1, carbs: 64.2, fat: 6.1, fiber: 7.0 }, densityGPerMl: 0.85, shelfLifeDays: 365 },
  { key: 'gnocchi', aliases: ['kartoffelgnocchi'], per100: { kcal: 162, protein: 3.5, carbs: 34.0, fat: 0.8, fiber: 1.8 }, shelfLifeDays: 60 },
  { key: 'tortilla', aliases: ['tortillas', 'wrap', 'wraps', 'weizentortilla'], per100: { kcal: 312, protein: 8.2, carbs: 51.4, fat: 7.7, fiber: 3.1 }, pieceGrams: 40, shelfLifeDays: 30 },
  { key: 'brot', aliases: ['vollkornbrot', 'mischbrot', 'bauernbrot', 'baguette'], per100: { kcal: 247, protein: 8.5, carbs: 45.0, fat: 2.0, fiber: 5.5 }, pieceGrams: 45, shelfLifeDays: 5 },
  { key: 'toast', aliases: ['toastbrot', 'sandwichtoast'], per100: { kcal: 265, protein: 8.5, carbs: 49.0, fat: 3.5, fiber: 2.5 }, pieceGrams: 25, shelfLifeDays: 7 },
  { key: 'paniermehl', aliases: ['semmelbrösel'], per100: { kcal: 395, protein: 13.3, carbs: 72.0, fat: 5.3, fiber: 4.5 }, densityGPerMl: 0.5, shelfLifeDays: 180 },
  { key: 'mehl', aliases: ['weizenmehl', 'type 405', 'dinkelmehl', 'vollkornmehl'], per100: { kcal: 364, protein: 10.3, carbs: 76.3, fat: 1.0, fiber: 2.7 }, densityGPerMl: 0.55, shelfLifeDays: 365, staple: true },
  { key: 'speisestärke', aliases: ['maisstärke', 'kartoffelstärke'], per100: { kcal: 381, protein: 0.3, carbs: 91.3, fat: 0.1, fiber: 0.9 }, densityGPerMl: 0.55, shelfLifeDays: 365, staple: true },
  { key: 'backpulver', aliases: ['natron'], per100: { kcal: 53, protein: 0.0, carbs: 27.7, fat: 0.0, fiber: 0.0 }, densityGPerMl: 0.9, shelfLifeDays: 365, staple: true },

  // Konserven
  { key: 'gehackte tomaten', aliases: ['stückige tomaten', 'dosentomaten', 'geschälte tomaten'], per100: { kcal: 24, protein: 1.2, carbs: 4.0, fat: 0.2, fiber: 1.1 }, shelfLifeDays: 730 },
  { key: 'tomatenmark', aliases: ['tomatenpaste'], per100: { kcal: 82, protein: 4.3, carbs: 18.9, fat: 0.5, fiber: 4.1 }, shelfLifeDays: 365 },
  { key: 'passata', aliases: ['passierte tomaten'], per100: { kcal: 28, protein: 1.4, carbs: 4.7, fat: 0.2, fiber: 1.3 }, densityGPerMl: 1.02, shelfLifeDays: 730 },
  { key: 'kokosmilch', aliases: ['kokosnussmilch'], per100: { kcal: 230, protein: 2.3, carbs: 5.5, fat: 23.8, fiber: 2.2 }, densityGPerMl: 1.0, shelfLifeDays: 730 },
  { key: 'mais', aliases: ['zuckermais', 'mais dose'], per100: { kcal: 86, protein: 3.2, carbs: 19.0, fat: 1.2, fiber: 2.7 }, shelfLifeDays: 730 },
  { key: 'kapern', aliases: ['kapernäpfel'], per100: { kcal: 23, protein: 2.4, carbs: 4.9, fat: 0.9, fiber: 3.2 }, shelfLifeDays: 365 },

  // Nüsse & Samen
  { key: 'mandeln', aliases: ['mandelblättchen', 'gemahlene mandeln'], per100: { kcal: 579, protein: 21.2, carbs: 21.6, fat: 49.9, fiber: 12.5 }, shelfLifeDays: 180 },
  { key: 'walnüsse', aliases: ['walnuss', 'walnusskerne'], per100: { kcal: 654, protein: 15.2, carbs: 13.7, fat: 65.2, fiber: 6.7 }, shelfLifeDays: 180 },
  { key: 'haselnüsse', aliases: ['haselnuss', 'haselnusskerne'], per100: { kcal: 628, protein: 15.0, carbs: 16.7, fat: 60.8, fiber: 9.7 }, shelfLifeDays: 180 },
  { key: 'cashews', aliases: ['cashewkerne', 'cashewnüsse'], per100: { kcal: 553, protein: 18.2, carbs: 30.2, fat: 43.8, fiber: 3.3 }, shelfLifeDays: 180 },
  { key: 'erdnüsse', aliases: ['erdnuss'], per100: { kcal: 567, protein: 25.8, carbs: 16.1, fat: 49.2, fiber: 8.5 }, shelfLifeDays: 180 },
  { key: 'erdnussbutter', aliases: ['erdnussmus'], per100: { kcal: 588, protein: 25.1, carbs: 20.0, fat: 50.4, fiber: 6.0 }, shelfLifeDays: 180 },
  { key: 'pinienkerne', aliases: ['pinienkern'], per100: { kcal: 673, protein: 13.7, carbs: 13.1, fat: 68.4, fiber: 3.7 }, shelfLifeDays: 180 },
  { key: 'sonnenblumenkerne', aliases: ['sonnenblumenkern'], per100: { kcal: 584, protein: 20.8, carbs: 20.0, fat: 51.5, fiber: 8.6 }, shelfLifeDays: 180 },
  { key: 'kürbiskerne', aliases: ['kürbiskern'], per100: { kcal: 559, protein: 30.2, carbs: 10.7, fat: 49.0, fiber: 6.0 }, shelfLifeDays: 180 },
  { key: 'sesam', aliases: ['sesamsamen', 'schwarzer sesam'], per100: { kcal: 573, protein: 17.7, carbs: 23.4, fat: 49.7, fiber: 11.8 }, shelfLifeDays: 365 },
  { key: 'chiasamen', aliases: ['chia'], per100: { kcal: 486, protein: 16.5, carbs: 42.1, fat: 30.7, fiber: 34.4 }, shelfLifeDays: 365 },
  { key: 'leinsamen', aliases: ['geschrotete leinsamen'], per100: { kcal: 534, protein: 18.3, carbs: 28.9, fat: 42.2, fiber: 27.3 }, shelfLifeDays: 365 },

  // Öle & Fette
  { key: 'olivenöl', aliases: ['natives olivenöl', 'olivenoel'], per100: { kcal: 884, protein: 0.0, carbs: 0.0, fat: 100.0, fiber: 0.0 }, densityGPerMl: 0.92, shelfLifeDays: 365, staple: true },
  { key: 'rapsöl', aliases: ['pflanzenöl', 'bratöl'], per100: { kcal: 884, protein: 0.0, carbs: 0.0, fat: 100.0, fiber: 0.0 }, densityGPerMl: 0.92, shelfLifeDays: 365, staple: true },
  { key: 'sonnenblumenöl', aliases: ['speiseöl'], per100: { kcal: 884, protein: 0.0, carbs: 0.0, fat: 100.0, fiber: 0.0 }, densityGPerMl: 0.92, shelfLifeDays: 365, staple: true },
  { key: 'sesamöl', aliases: ['geröstetes sesamöl'], per100: { kcal: 884, protein: 0.0, carbs: 0.0, fat: 100.0, fiber: 0.0 }, densityGPerMl: 0.92, shelfLifeDays: 365, staple: true },
  { key: 'kokosöl', aliases: ['kokosfett'], per100: { kcal: 862, protein: 0.0, carbs: 0.0, fat: 100.0, fiber: 0.0 }, densityGPerMl: 0.92, shelfLifeDays: 365, staple: true },

  // Saucen, Essig & Würzmittel
  { key: 'balsamico', aliases: ['balsamico-essig', 'aceto balsamico', 'essig', 'weißweinessig', 'apfelessig'], per100: { kcal: 88, protein: 0.5, carbs: 17.0, fat: 0.0, fiber: 0.0 }, densityGPerMl: 1.05, shelfLifeDays: 730, staple: true },
  { key: 'sojasauce', aliases: ['sojasoße', 'tamari'], per100: { kcal: 53, protein: 8.1, carbs: 4.9, fat: 0.6, fiber: 0.8 }, densityGPerMl: 1.15, shelfLifeDays: 730, staple: true },
  { key: 'senf', aliases: ['mittelscharfer senf', 'dijonsenf'], per100: { kcal: 66, protein: 4.4, carbs: 5.3, fat: 3.3, fiber: 4.0 }, densityGPerMl: 1.05, shelfLifeDays: 365, staple: true },
  { key: 'ketchup', aliases: ['tomatenketchup'], per100: { kcal: 112, protein: 1.7, carbs: 25.8, fat: 0.1, fiber: 0.3 }, densityGPerMl: 1.15, shelfLifeDays: 365, staple: true },
  { key: 'mayonnaise', aliases: ['mayo'], per100: { kcal: 680, protein: 1.0, carbs: 0.6, fat: 74.9, fiber: 0.0 }, densityGPerMl: 0.95, shelfLifeDays: 180 },
  { key: 'pesto', aliases: ['pesto genovese', 'grünes pesto', 'rotes pesto'], per100: { kcal: 420, protein: 4.5, carbs: 6.0, fat: 42.0, fiber: 2.0 }, shelfLifeDays: 30 },
  { key: 'tahini', aliases: ['sesampaste', 'sesammus'], per100: { kcal: 595, protein: 17.0, carbs: 21.2, fat: 53.8, fiber: 9.3 }, shelfLifeDays: 365 },
  { key: 'sriracha', aliases: ['chilisauce', 'tabasco'], per100: { kcal: 93, protein: 2.0, carbs: 19.0, fat: 1.0, fiber: 2.0 }, densityGPerMl: 1.05, shelfLifeDays: 365, staple: true },
  { key: 'worcestershiresauce', aliases: ['worcestersauce'], per100: { kcal: 78, protein: 0.0, carbs: 19.5, fat: 0.0, fiber: 0.0 }, densityGPerMl: 1.1, shelfLifeDays: 730, staple: true },
  { key: 'fischsauce', aliases: ['fischsoße'], per100: { kcal: 35, protein: 5.1, carbs: 3.6, fat: 0.0, fiber: 0.0 }, densityGPerMl: 1.15, shelfLifeDays: 730, staple: true },

  // Gewürze & Brühe
  { key: 'salz', aliases: ['meersalz', 'speisesalz', 'jodsalz', 'kochsatz'], per100: { kcal: 0, protein: 0.0, carbs: 0.0, fat: 0.0, fiber: 0.0 }, densityGPerMl: 1.2, shelfLifeDays: 1825, staple: true },
  { key: 'pfeffer', aliases: ['schwarzer pfeffer', 'weißer pfeffer', 'pfefferkörner'], per100: { kcal: 251, protein: 10.4, carbs: 63.9, fat: 3.3, fiber: 25.3 }, densityGPerMl: 0.5, shelfLifeDays: 730, staple: true },
  { key: 'paprika edelsüß', aliases: ['paprikapulver', 'paprika rosenscharf', 'geräuchertes paprikapulver'], per100: { kcal: 282, protein: 14.1, carbs: 54.0, fat: 12.9, fiber: 34.9 }, densityGPerMl: 0.45, shelfLifeDays: 730, staple: true },
  { key: 'kreuzkümmel', aliases: ['cumin', 'kreuzkümmel gemahlen'], per100: { kcal: 375, protein: 17.8, carbs: 44.2, fat: 22.3, fiber: 10.5 }, densityGPerMl: 0.45, shelfLifeDays: 730, staple: true },
  { key: 'curry', aliases: ['currypulver', 'garam masala'], per100: { kcal: 325, protein: 14.3, carbs: 55.8, fat: 14.0, fiber: 53.2 }, densityGPerMl: 0.45, shelfLifeDays: 730, staple: true },
  { key: 'chilipulver', aliases: ['chiliflocken', 'cayennepfeffer'], per100: { kcal: 282, protein: 13.5, carbs: 49.7, fat: 14.3, fiber: 34.8 }, densityGPerMl: 0.45, shelfLifeDays: 730, staple: true },
  { key: 'oregano', aliases: ['getrockneter oregano'], per100: { kcal: 265, protein: 9.0, carbs: 68.9, fat: 4.3, fiber: 42.5 }, densityGPerMl: 0.25, shelfLifeDays: 730, staple: true },
  { key: 'thymian getrocknet', aliases: ['getrockneter thymian'], per100: { kcal: 276, protein: 9.1, carbs: 63.9, fat: 7.4, fiber: 37.0 }, densityGPerMl: 0.3, shelfLifeDays: 730, staple: true },
  { key: 'rosmarin getrocknet', aliases: ['getrockneter rosmarin'], per100: { kcal: 331, protein: 4.9, carbs: 64.1, fat: 15.2, fiber: 42.6 }, densityGPerMl: 0.3, shelfLifeDays: 730, staple: true },
  { key: 'zimt', aliases: ['zimtpulver', 'ceylon zimt'], per100: { kcal: 247, protein: 4.0, carbs: 80.6, fat: 1.2, fiber: 53.1 }, densityGPerMl: 0.5, shelfLifeDays: 730, staple: true },
  { key: 'kurkuma', aliases: ['gelbwurz'], per100: { kcal: 312, protein: 9.7, carbs: 67.1, fat: 3.3, fiber: 22.7 }, densityGPerMl: 0.5, shelfLifeDays: 730, staple: true },
  { key: 'muskatnuss', aliases: ['muskat'], per100: { kcal: 525, protein: 5.8, carbs: 49.3, fat: 36.3, fiber: 20.8 }, densityGPerMl: 0.5, shelfLifeDays: 730, staple: true },
  { key: 'lorbeerblatt', aliases: ['lorbeerblätter', 'lorbeer'], per100: { kcal: 313, protein: 7.6, carbs: 75.0, fat: 8.4, fiber: 26.3 }, pieceGrams: 1, shelfLifeDays: 730, staple: true },
  { key: 'italienische kräuter', aliases: ['kräuter der provence'], per100: { kcal: 270, protein: 9.0, carbs: 65.0, fat: 5.0, fiber: 40.0 }, densityGPerMl: 0.25, shelfLifeDays: 730, staple: true },
  { key: 'gemüsebrühe', aliases: ['brühe', 'brühwürfel', 'hühnerbrühe', 'rinderbrühe'], per100: { kcal: 15, protein: 0.5, carbs: 2.0, fat: 0.5, fiber: 0.0 }, densityGPerMl: 1.0, shelfLifeDays: 365, staple: true },

  // Süßungsmittel & Backzutaten
  { key: 'zucker', aliases: ['kristallzucker', 'brauner zucker', 'puderzucker', 'rohrzucker'], per100: { kcal: 387, protein: 0.0, carbs: 100.0, fat: 0.0, fiber: 0.0 }, densityGPerMl: 0.85, shelfLifeDays: 1825, staple: true },
  { key: 'honig', aliases: ['blütenhonig', 'waldhonig'], per100: { kcal: 304, protein: 0.3, carbs: 82.4, fat: 0.0, fiber: 0.2 }, densityGPerMl: 1.4, shelfLifeDays: 1825, staple: true },
  { key: 'ahornsirup', aliases: ['agavendicksaft'], per100: { kcal: 260, protein: 0.0, carbs: 67.0, fat: 0.1, fiber: 0.0 }, densityGPerMl: 1.32, shelfLifeDays: 730, staple: true },
  { key: 'dunkle schokolade', aliases: ['zartbitterschokolade', 'schokolade', 'kuvertüre'], per100: { kcal: 546, protein: 4.9, carbs: 61.2, fat: 31.3, fiber: 7.0 }, shelfLifeDays: 365 },
  { key: 'kakaopulver', aliases: ['backkakao'], per100: { kcal: 228, protein: 19.6, carbs: 57.9, fat: 13.7, fiber: 37.0 }, densityGPerMl: 0.45, shelfLifeDays: 730, staple: true },
  { key: 'vanillezucker', aliases: ['vanilleextrakt'], per100: { kcal: 394, protein: 0.0, carbs: 99.0, fat: 0.0, fiber: 0.0 }, densityGPerMl: 0.85, shelfLifeDays: 730, staple: true },
  { key: 'wasser', aliases: ['trinkwasser', 'leitungswasser', 'mineralwasser'], per100: { kcal: 0, protein: 0.0, carbs: 0.0, fat: 0.0, fiber: 0.0 }, densityGPerMl: 1.0, shelfLifeDays: 365, staple: true }
]

export const HOUSEHOLD_ML = { tasse: 240, becher: 200, el: 15, tl: 5, prise: 0.4 } as const
