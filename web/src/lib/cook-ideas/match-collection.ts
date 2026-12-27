import {
  COOKING_STYLE_OPTIONS,
  CUISINE_STYLE_OPTIONS,
  FLAVOR_PROFILE_OPTIONS,
  PANTRY_BASIC_TERMS,
  type CollectionMatchItem,
  type CookIdeaPreferences,
} from "./options";
import type { RecipeStatus, SourceType } from "@/types/database";

export interface CollectionRecipeCandidate {
  id: string;
  title: string;
  description: string | null;
  thumbnail_url: string | null;
  platform: string | null;
  servings: number;
  total_time_minutes: number | null;
  status: RecipeStatus;
  source_type: SourceType;
  created_at: string;
  ingredients: Array<{
    name: string;
    normalized_name?: string;
  }>;
  tags: string[];
}

const DIETARY_AVOID_KEYWORDS: Record<string, readonly string[]> = {
  "tanpa-kacang": ["kacang"],
  "tanpa-seafood": [
    "udang",
    "cumi",
    "ikan",
    "kerang",
    "kepiting",
    "teri",
    "seafood",
    "tuna",
    "salmon",
    "tongkol",
    "cakalang",
  ],
  vegetarian: [
    "ayam",
    "sapi",
    "daging",
    "ikan",
    "udang",
    "cumi",
    "sosis",
    "bakso",
    "kornet",
    "bebek",
    "kambing",
    "babi",
    "tuna",
    "salmon",
    "teri",
  ],
  "tidak-pedas": [
    "cabai",
    "cabe",
    "rawit",
    "pedas",
    "sambal",
    "balado",
    "mercon",
    "geprek",
    "gochujang",
  ],
};

function normalizeTerm(value: string): string {
  return value.toLowerCase().replace(/\s+/g, " ").trim();
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function containsPhrase(haystack: string, phrase: string): boolean {
  if (!phrase) return false;
  const pattern = new RegExp(`(^|[^a-z0-9])${escapeRegex(phrase)}([^a-z0-9]|$)`, "i");
  return pattern.test(haystack) || haystack.includes(phrase);
}

function isPantryBasic(normalizedIngredient: string): boolean {
  return PANTRY_BASIC_TERMS.some((term) => {
    const pattern = new RegExp(`(^|[^a-z0-9])${escapeRegex(term)}([^a-z0-9]|$)`, "i");
    return pattern.test(normalizedIngredient) || normalizedIngredient === term;
  });
}

function extractAvoidTerms(preferences: CookIdeaPreferences): string[] {
  const terms = new Set<string>();

  for (const tag of preferences.dietaryTags) {
    const keywords = DIETARY_AVOID_KEYWORDS[tag];
    if (!keywords) continue;
    for (const kw of keywords) {
      terms.add(kw);
    }
  }

  if (preferences.avoidText.trim().length > 0) {
    const rawParts = preferences.avoidText
      .split(/[,;/]+/)
      .map((part) =>
        normalizeTerm(part)
          .replace(/^(tanpa|jangan|hindari|alergi)\s+/i, "")
          .trim(),
      )
      .filter((part) => part.length >= 2);

    for (const part of rawParts) {
      terms.add(part);
    }
  }

  return [...terms];
}

function matchesAnyKeyword(haystack: string, keywords: readonly string[]): boolean {
  return keywords.some((kw) => containsPhrase(haystack, kw));
}

export function matchCollectionRecipes(
  recipes: CollectionRecipeCandidate[],
  preferences: CookIdeaPreferences,
): CollectionMatchItem[] {
  const userIngredients = Array.from(
    new Set(
      preferences.ingredients
        .map((item) => normalizeTerm(item))
        .filter((item) => item.length > 0),
    ),
  );

  const avoidTerms = extractAvoidTerms(preferences);
  const selectedStyles = COOKING_STYLE_OPTIONS.filter((opt) =>
    preferences.cookingStyles.includes(opt.id),
  );
  const selectedFlavors = FLAVOR_PROFILE_OPTIONS.filter((opt) =>
    preferences.flavorProfiles.includes(opt.id),
  );
  const selectedCuisines = CUISINE_STYLE_OPTIONS.filter((opt) =>
    preferences.cuisineStyles.includes(opt.id),
  );

  const hasPreferenceFilters =
    selectedStyles.length > 0 ||
    selectedFlavors.length > 0 ||
    selectedCuisines.length > 0 ||
    preferences.maxTime !== "any";

  const scored: Array<{
    item: CollectionMatchItem;
    score: number;
    createdAtMs: number;
  }> = [];

  for (const recipe of recipes) {
    const normalizedIngredients = recipe.ingredients.map((ing) => ({
      display: ing.name.trim(),
      norm: normalizeTerm(ing.normalized_name ?? ing.name),
    }));

    const fullTextHaystack = [
      normalizeTerm(recipe.title),
      normalizeTerm(recipe.description ?? ""),
      ...recipe.tags.map((t) => normalizeTerm(t)),
      ...normalizedIngredients.map((i) => i.norm),
    ].join(" ");

    if (avoidTerms.length > 0 && matchesAnyKeyword(fullTextHaystack, avoidTerms)) {
      continue;
    }

    const corePool = preferences.assumePantryBasics
      ? normalizedIngredients.filter((ing) => !isPantryBasic(ing.norm))
      : normalizedIngredients;
    const effectiveCore =
      corePool.length > 0 ? corePool : normalizedIngredients;

    const matchedIngredients: string[] = [];
    const missingIngredients: string[] = [];
    const matchedUserSet = new Set<string>();

    for (const ing of effectiveCore) {
      const matchedUsers = userIngredients.filter(
        (userIng) => ing.norm.includes(userIng) || userIng.includes(ing.norm),
      );
      if (matchedUsers.length > 0) {
        matchedIngredients.push(ing.display);
        for (const u of matchedUsers) {
          matchedUserSet.add(u);
        }
      } else {
        missingIngredients.push(ing.display);
      }
    }

    const metaHaystack = [
      normalizeTerm(recipe.title),
      normalizeTerm(recipe.description ?? ""),
      ...recipe.tags.map((t) => normalizeTerm(t)),
    ].join(" ");

    const matchedReasons: string[] = [];
    let preferenceHits = 0;

    for (const style of selectedStyles) {
      if (matchesAnyKeyword(metaHaystack, style.keywords)) {
        preferenceHits += 1;
        matchedReasons.push(style.label);
      }
    }
    for (const flavor of selectedFlavors) {
      if (matchesAnyKeyword(metaHaystack, flavor.keywords)) {
        preferenceHits += 1;
        matchedReasons.push(flavor.label);
      }
    }
    for (const cuisine of selectedCuisines) {
      if (matchesAnyKeyword(metaHaystack, cuisine.keywords)) {
        preferenceHits += 1;
        matchedReasons.push(cuisine.label);
      }
    }

    let timeScore = 0;
    if (preferences.maxTime === "quick" && recipe.total_time_minutes !== null) {
      if (recipe.total_time_minutes <= 20) {
        timeScore = 0.15;
        preferenceHits += 1;
        matchedReasons.push("Kilat");
      } else {
        timeScore = -0.15;
      }
    } else if (
      preferences.maxTime === "medium" &&
      recipe.total_time_minutes !== null
    ) {
      if (recipe.total_time_minutes <= 35) {
        timeScore = 0.1;
        preferenceHits += 1;
        matchedReasons.push("Waktu pas");
      } else {
        timeScore = -0.1;
      }
    }

    const totalFilterCount =
      selectedStyles.length +
      selectedFlavors.length +
      selectedCuisines.length +
      (preferences.maxTime !== "any" ? 1 : 0);

    let score = 0;
    let matchPercent = 0;

    if (userIngredients.length > 0) {
      if (matchedIngredients.length === 0) {
        continue;
      }
      const ingredientCoverage =
        matchedIngredients.length / Math.max(1, effectiveCore.length);
      const userUsage = matchedUserSet.size / userIngredients.length;
      const prefBonus =
        totalFilterCount > 0 ? (preferenceHits / totalFilterCount) * 0.25 : 0;
      const strictBonus =
        preferences.ingredientStrictness === "strict" &&
        missingIngredients.length <= 2
          ? 0.15
          : 0;

      score =
        ingredientCoverage * 0.55 +
        userUsage * 0.25 +
        prefBonus +
        strictBonus +
        timeScore;
      matchPercent = Math.round(ingredientCoverage * 100);
    } else if (hasPreferenceFilters) {
      if (preferenceHits === 0) {
        continue;
      }
      const prefRatio = preferenceHits / Math.max(1, totalFilterCount);
      const statusBoost =
        recipe.status === "favorite"
          ? 0.12
          : recipe.status === "saved"
            ? 0.08
            : 0;
      score = prefRatio * 0.8 + statusBoost + timeScore;
      matchPercent = Math.round(Math.min(1, prefRatio) * 100);
    } else {
      const statusScore =
        recipe.status === "saved"
          ? 0.9
          : recipe.status === "favorite"
            ? 0.85
            : 0.7;
      score = statusScore;
      matchPercent = 80;
      matchedReasons.push(
        recipe.status === "saved" ? "Belum dicoba" : "Rekomendasi koleksi",
      );
    }

    const createdAtMs = Date.parse(recipe.created_at) || 0;

    scored.push({
      item: {
        id: recipe.id,
        title: recipe.title,
        description: recipe.description,
        thumbnail_url: recipe.thumbnail_url,
        platform: recipe.platform,
        servings: recipe.servings,
        total_time_minutes: recipe.total_time_minutes,
        status: recipe.status,
        source_type: recipe.source_type,
        matchedIngredients,
        missingIngredients,
        totalCoreIngredients: effectiveCore.length,
        matchPercent,
        matchedReasons: Array.from(new Set(matchedReasons)),
      },
      score,
      createdAtMs,
    });
  }

  return scored
    .sort((a, b) => {
      if (Math.abs(b.score - a.score) > 0.001) {
        return b.score - a.score;
      }
      if (a.item.missingIngredients.length !== b.item.missingIngredients.length) {
        return a.item.missingIngredients.length - b.item.missingIngredients.length;
      }
      return b.createdAtMs - a.createdAtMs;
    })
    .slice(0, 3)
    .map((entry) => entry.item);
}
