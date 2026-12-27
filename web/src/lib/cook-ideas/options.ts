import { z } from "zod";
import type { RecipeStatus, SourceType } from "@/types/database";

export interface PreferenceOption<Id extends string = string> {
  id: Id;
  label: string;
  keywords: readonly string[];
}

export const COOKING_STYLE_OPTIONS = [
  {
    id: "berkuah",
    label: "Berkuah",
    keywords: [
      "kuah",
      "sup",
      "sop",
      "soto",
      "kari",
      "gulai",
      "ramen",
      "tom yum",
      "bakso",
      "lodeh",
      "asem",
      "rawon",
      "bening",
    ],
  },
  {
    id: "tumis",
    label: "Tumis / Oseng",
    keywords: ["tumis", "oseng", "cah", "orak", "capcay", "stir fry", "saute"],
  },
  {
    id: "goreng",
    label: "Goreng / Krispi",
    keywords: [
      "goreng",
      "krispi",
      "crispy",
      "katsu",
      "karaage",
      "tempura",
      "bakwan",
      "dadar",
      "balado",
      "penyet",
    ],
  },
  {
    id: "kukus-rebus",
    label: "Kukus / Rebus",
    keywords: ["kukus", "rebus", "tim", "pepes", "dimsum", "poach", "godok"],
  },
  {
    id: "panggang",
    label: "Bakar / Panggang",
    keywords: [
      "bakar",
      "panggang",
      "grill",
      "oven",
      "air fryer",
      "roast",
      "steak",
    ],
  },
  {
    id: "tanpa-masak",
    label: "Tanpa Masak",
    keywords: [
      "salad",
      "sandwich",
      "roti",
      "dingin",
      "lalap",
      "rujak",
      "overnight",
      "no-cook",
    ],
  },
] as const satisfies readonly PreferenceOption[];

export const FLAVOR_PROFILE_OPTIONS = [
  {
    id: "gurih",
    label: "Gurih / Asin",
    keywords: [
      "gurih",
      "asin",
      "kaldu",
      "mentega",
      "butter",
      "bawang",
      "saus tiram",
      "teriyaki",
      "keju",
    ],
  },
  {
    id: "manis",
    label: "Manis",
    keywords: ["manis", "kecap", "madu", "teriyaki", "semur", "bacem", "karamel"],
  },
  {
    id: "pedas",
    label: "Pedas",
    keywords: [
      "pedas",
      "sambal",
      "balado",
      "rica",
      "geprek",
      "mercon",
      "cabai",
      "cabe",
      "gochujang",
      "mala",
      "seblak",
    ],
  },
  {
    id: "asam-segar",
    label: "Asam Segar",
    keywords: [
      "asam",
      "segar",
      "jeruk",
      "nipis",
      "tom yum",
      "garang asem",
      "acar",
      "tomat",
      "asam manis",
    ],
  },
  {
    id: "hangat-berempah",
    label: "Hangat / Berempah",
    keywords: [
      "rempah",
      "jahe",
      "kunyit",
      "kari",
      "soto",
      "gulai",
      "rendang",
      "opor",
      "sereh",
      "ketumbar",
      "hangat",
    ],
  },
] as const satisfies readonly PreferenceOption[];

export const CUISINE_STYLE_OPTIONS = [
  {
    id: "nusantara",
    label: "Nusantara",
    keywords: [
      "soto",
      "balado",
      "kecap",
      "opor",
      "semur",
      "rendang",
      "rica",
      "geprek",
      "nasi goreng",
      "oseng",
      "tumis",
      "sayur",
      "tempe",
      "tahu",
      "nusantara",
      "indonesia",
    ],
  },
  {
    id: "jepang",
    label: "Jepang",
    keywords: [
      "jepang",
      "teriyaki",
      "katsu",
      "oyakodon",
      "tamago",
      "ramen",
      "udon",
      "karaage",
      "donburi",
      "gyudon",
      "miso",
      "katsudon",
      "mentai",
    ],
  },
  {
    id: "korea",
    label: "Korea",
    keywords: [
      "korea",
      "kimchi",
      "bulgogi",
      "gochujang",
      "dakgalbi",
      "bibimbap",
      "gyeran",
      "tteok",
      "ramyeon",
      "japchae",
    ],
  },
  {
    id: "chinese",
    label: "Chinese / Oriental",
    keywords: [
      "chinese",
      "oriental",
      "capcay",
      "fuyunghai",
      "kung pao",
      "kwetiau",
      "bihun",
      "saus tiram",
      "bawang putih",
      "dimsum",
      "sapo",
    ],
  },
  {
    id: "western",
    label: "Western",
    keywords: [
      "western",
      "pasta",
      "spaghetti",
      "creamy",
      "butter",
      "omelette",
      "sandwich",
      "steak",
      "carbonara",
      "aglio",
      "garlic",
      "grill",
      "salad",
    ],
  },
  {
    id: "asia-tenggara",
    label: "Thailand / Asia Tenggara",
    keywords: [
      "thailand",
      "thai",
      "tom yum",
      "pad kra pao",
      "pad thai",
      "kemangi",
      "vietnam",
      "laksa",
      "kari hijau",
    ],
  },
  {
    id: "timur-tengah",
    label: "Timur Tengah / India",
    keywords: [
      "kari",
      "curry",
      "kebuli",
      "briyani",
      "biryani",
      "korma",
      "tikka",
      "masala",
      "timur tengah",
      "india",
      "rempah",
    ],
  },
] as const satisfies readonly PreferenceOption[];

export const EQUIPMENT_OPTIONS = [
  { id: "kompor-wajan", label: "Kompor & Wajan" },
  { id: "panci", label: "Panci" },
  { id: "rice-cooker", label: "Rice Cooker" },
  { id: "air-fryer", label: "Air Fryer" },
  { id: "oven-toaster", label: "Oven / Toaster" },
  { id: "microwave", label: "Microwave" },
  { id: "panci-listrik", label: "Panci Listrik" },
  { id: "blender-chopper", label: "Blender / Chopper" },
] as const;

export type CookingStyleId = (typeof COOKING_STYLE_OPTIONS)[number]["id"];
export type FlavorProfileId = (typeof FLAVOR_PROFILE_OPTIONS)[number]["id"];
export type CuisineStyleId = (typeof CUISINE_STYLE_OPTIONS)[number]["id"];
export type EquipmentId = (typeof EQUIPMENT_OPTIONS)[number]["id"];

export const EQUIPMENT_PRESETS: ReadonlyArray<{
  id: string;
  label: string;
  equipment: readonly EquipmentId[];
}> = [
  {
    id: "dapur-rumah",
    label: "Preset Dapur Rumah",
    equipment: ["kompor-wajan", "panci", "rice-cooker"],
  },
  {
    id: "anak-kos",
    label: "Preset Anak Kos",
    equipment: ["rice-cooker", "panci-listrik"],
  },
];

export const QUICK_INGREDIENT_GROUPS = [
  {
    id: "protein",
    label: "Protein",
    items: [
      "Telur",
      "Ayam",
      "Tahu",
      "Tempe",
      "Daging sapi",
      "Ikan",
      "Udang",
      "Sosis",
      "Bakso",
      "Kornet",
    ],
  },
  {
    id: "karbo",
    label: "Karbo & Mie",
    items: ["Nasi sisa", "Mi instan", "Kentang", "Roti tawar"],
  },
  {
    id: "sayur",
    label: "Sayur",
    items: [
      "Kangkung",
      "Sawi",
      "Bayam",
      "Wortel",
      "Kol",
      "Tomat",
      "Jamur",
      "Buncis",
    ],
  },
] as const;

export const DIETARY_OPTIONS = [
  { id: "tidak-pedas", label: "Tidak Pedas / Ramah Anak" },
  { id: "vegetarian", label: "Vegetarian" },
  { id: "rendah-minyak", label: "Rendah Minyak" },
  { id: "tanpa-seafood", label: "Tanpa Seafood" },
  { id: "tanpa-kacang", label: "Tanpa Kacang" },
] as const;

export type DietaryTagId = (typeof DIETARY_OPTIONS)[number]["id"];

export const MAX_TIME_OPTIONS = [
  { id: "any", label: "Bebas" },
  { id: "quick", label: "Kilat (< 15 mnt)" },
  { id: "medium", label: "Santai (15–30 mnt)" },
] as const;

export type MaxTimeId = (typeof MAX_TIME_OPTIONS)[number]["id"];

export const PANTRY_BASIC_TERMS = [
  "garam",
  "gula",
  "gula pasir",
  "gula merah",
  "minyak",
  "minyak goreng",
  "bawang merah",
  "bawang putih",
  "merica",
  "lada",
  "lada putih",
  "lada hitam",
  "kecap",
  "kecap manis",
  "kaldu",
  "kaldu bubuk",
  "penyedap",
  "air",
  "air matang",
  "margarin",
  "mentega",
] as const;

export const EQUIPMENT_STORAGE_KEY = "dapursimpan-kitchen-equipment-v1";

export const COOKING_STYLE_LABELS: Record<CookingStyleId, string> =
  Object.fromEntries(
    COOKING_STYLE_OPTIONS.map((opt) => [opt.id, opt.label]),
  ) as Record<CookingStyleId, string>;

export const FLAVOR_PROFILE_LABELS: Record<FlavorProfileId, string> =
  Object.fromEntries(
    FLAVOR_PROFILE_OPTIONS.map((opt) => [opt.id, opt.label]),
  ) as Record<FlavorProfileId, string>;

export const CUISINE_STYLE_LABELS: Record<CuisineStyleId, string> =
  Object.fromEntries(
    CUISINE_STYLE_OPTIONS.map((opt) => [opt.id, opt.label]),
  ) as Record<CuisineStyleId, string>;

export const EQUIPMENT_LABELS: Record<EquipmentId, string> = Object.fromEntries(
  EQUIPMENT_OPTIONS.map((opt) => [opt.id, opt.label]),
) as Record<EquipmentId, string>;

export const DIETARY_LABELS: Record<DietaryTagId, string> = Object.fromEntries(
  DIETARY_OPTIONS.map((opt) => [opt.id, opt.label]),
) as Record<DietaryTagId, string>;

export const VALID_EQUIPMENT_IDS = new Set<string>(
  EQUIPMENT_OPTIONS.map((opt) => opt.id),
);

export const CookIdeaPreferencesSchema = z.object({
  cookingStyles: z
    .array(
      z.enum([
        "berkuah",
        "tumis",
        "goreng",
        "kukus-rebus",
        "panggang",
        "tanpa-masak",
      ]),
    )
    .default([]),
  flavorProfiles: z
    .array(z.enum(["gurih", "manis", "pedas", "asam-segar", "hangat-berempah"]))
    .default([]),
  cuisineStyles: z
    .array(
      z.enum([
        "nusantara",
        "jepang",
        "korea",
        "chinese",
        "western",
        "asia-tenggara",
        "timur-tengah",
      ]),
    )
    .default([]),
  surpriseMode: z.boolean().default(false),
  equipment: z
    .array(
      z.enum([
        "kompor-wajan",
        "panci",
        "rice-cooker",
        "air-fryer",
        "oven-toaster",
        "microwave",
        "panci-listrik",
        "blender-chopper",
      ]),
    )
    .default([]),
  ingredients: z.array(z.string().trim().min(1).max(60)).max(30).default([]),
  assumePantryBasics: z.boolean().default(true),
  ingredientStrictness: z.enum(["strict", "flexible"]).default("strict"),
  maxTime: z.enum(["any", "quick", "medium"]).default("any"),
  servings: z.number().int().min(1).max(12).default(2),
  dietaryTags: z
    .array(
      z.enum([
        "tidak-pedas",
        "vegetarian",
        "rendah-minyak",
        "tanpa-seafood",
        "tanpa-kacang",
      ]),
    )
    .default([]),
  avoidText: z.string().trim().max(200).default(""),
});
export type CookIdeaPreferences = z.infer<typeof CookIdeaPreferencesSchema>;

export const SuggestCookIdeasRequestSchema = CookIdeaPreferencesSchema.extend({
  excludeTitles: z.array(z.string().trim().max(120)).max(30).default([]),
  skipCollection: z.boolean().default(false),
});
export type SuggestCookIdeasRequest = z.infer<
  typeof SuggestCookIdeasRequestSchema
>;

export const AiCookIdeaSchema = z.object({
  title: z.string().min(1),
  tagline: z.string().min(1),
  cuisine_label: z.string().min(1),
  style_label: z.string().min(1),
  estimated_time_minutes: z.number().int().positive(),
  servings: z.number().int().positive(),
  equipment_used: z.array(z.string().min(1)).default([]),
  used_ingredients: z.array(z.string().min(1)).default([]),
  pantry_ingredients: z.array(z.string().min(1)).default([]),
  extra_ingredients: z.array(z.string().min(1)).default([]),
  difficulty: z.enum(["Mudah", "Sedang"]),
});
export type AiCookIdea = z.infer<typeof AiCookIdeaSchema>;

export interface CollectionMatchItem {
  id: string;
  title: string;
  description: string | null;
  thumbnail_url: string | null;
  platform: string | null;
  servings: number;
  total_time_minutes: number | null;
  status: RecipeStatus;
  source_type: SourceType;
  matchedIngredients: string[];
  missingIngredients: string[];
  totalCoreIngredients: number;
  matchPercent: number;
  matchedReasons: string[];
}

export const ExpandCookIdeaRequestSchema = z.object({
  idea: AiCookIdeaSchema,
  preferences: CookIdeaPreferencesSchema,
});
export type ExpandCookIdeaRequest = z.infer<typeof ExpandCookIdeaRequestSchema>;
