import type { Character, Feature, FeatureEffects, FeatureKind, FeatureTypeValue, RequiredFeatureType } from "./character-types"

export const FEATURE_LIST_FIELDS = ["classFeatures", "speciesTraits", "feats", "backgroundFeatures"] as const
export type FeatureListField = (typeof FEATURE_LIST_FIELDS)[number]

interface FeatureSpec<Type extends FeatureTypeValue = FeatureTypeValue> {
  type: Type
  field: FeatureListField
  source: FeatureKind
  name: string
  description: string
  effects: () => FeatureEffects
}

export const DEFAULT_ABILITY_SCORE_IMPROVEMENT_LEVELS: readonly number[] = [4, 8, 12, 16, 19]

/**
 * What makes a feature the required one is its type alone. These types can't be picked, changed or deleted,
 * and ensureRequiredFeatures relabels any other feature of the type "<type> (legacy)".
 */
const REQUIRED_FEATURES: FeatureSpec<RequiredFeatureType>[] = [
  {
    type: "Hit Points",
    field: "classFeatures",
    source: "class-feature",
    name: "Hit Points",
    description: "Grants this character's hit die, used to calculate Max HP and spend Hit Dice on a short rest. Update the die size to match your class.",
    effects: () => ({ hitDiceSize: 8 }),
  },
  {
    type: "Ability Score Improvement",
    field: "classFeatures",
    source: "class-feature",
    name: "Ability Score Improvement",
    description: "The levels at which this character gains an Ability Score Improvement or another feat. Add any other levels your class gives one.",
    effects: () => ({ abilityScoreImprovementLevels: [...DEFAULT_ABILITY_SCORE_IMPROVEMENT_LEVELS] }),
  },
  {
    type: "Creature Type",
    field: "speciesTraits",
    source: "species-trait",
    name: "Creature Type",
    description: "This character's creature type. Update it to match your species.",
    effects: () => ({ creatureType: "Humanoid" }),
  },
  {
    type: "Size",
    field: "speciesTraits",
    source: "species-trait",
    name: "Size",
    description: "Grants this character's size. Update it to match your species.",
    effects: () => ({ size: "Medium" }),
  },
]

/**
 * Not required, since speed and languages can come from several features. An existing character never gets
 * these added.
 */
const STARTER_FEATURES: FeatureSpec[] = [
  {
    type: "Speed",
    field: "speciesTraits",
    source: "species-trait",
    name: "Speed",
    description: "Grants this character's speeds. Update them to match your species.",
    effects: () => ({ speed: 30 }),
  },
  {
    type: "Language",
    field: "speciesTraits",
    source: "species-trait",
    name: "Languages",
    description: "Grants the languages this character knows from its species.",
    effects: () => ({ languages: ["Common"] }),
  },
]

export const REQUIRED_FEATURE_TYPES: readonly RequiredFeatureType[] = REQUIRED_FEATURES.map((spec) => spec.type)

const LEGACY_SUFFIX = " (legacy)"

export function isRequiredFeatureType(type: string | undefined): type is RequiredFeatureType {
  return (REQUIRED_FEATURE_TYPES as readonly string[]).includes(type ?? "")
}

export function isRequiredFeature(feature: Pick<Feature, "featureType">): boolean {
  return isRequiredFeatureType(feature.featureType)
}

/** A legacy type behaves exactly like the required type it was relabelled from. */
export function effectFeatureType(type: FeatureTypeValue): FeatureTypeValue {
  if (!type.endsWith(LEGACY_SUFFIX)) return type
  const base = type.slice(0, -LEGACY_SUFFIX.length)
  return isRequiredFeatureType(base) ? base : type
}

function makeFeature(spec: FeatureSpec): Feature {
  return {
    id: crypto.randomUUID(),
    name: spec.name,
    description: spec.description,
    source: spec.source,
    featureType: spec.type,
    levelEffects: [{ level: 1, effects: spec.effects() }],
  }
}

export function createStartingFeatures(): Pick<Character, "classFeatures" | "speciesTraits"> {
  const specs = [...REQUIRED_FEATURES, ...STARTER_FEATURES]
  return {
    classFeatures: specs.filter((spec) => spec.field === "classFeatures").map(makeFeature),
    speciesTraits: specs.filter((spec) => spec.field === "speciesTraits").map(makeFeature),
  }
}

/**
 * The first feature of each required type in its own list becomes the required one. Any other becomes
 * "<type> (legacy)", which changes only its label, so no calculated value moves. A missing one is added at
 * the start of its list, because the last feature to set a size or hit die wins, and an existing grant must
 * keep winning.
 * Every featureType must already be set. Returns only the lists that changed, or undefined when none did.
 */
export function ensureRequiredFeatures(
  lists: Record<FeatureListField, Feature[]>,
): Partial<Record<FeatureListField, Feature[]>> | undefined {
  const next: Record<FeatureListField, Feature[]> = { ...lists }
  const changed = new Set<FeatureListField>()
  const added: Partial<Record<FeatureListField, Feature[]>> = {}

  for (const spec of REQUIRED_FEATURES) {
    const kept = next[spec.field].find((feature) => feature.featureType === spec.type)
    for (const field of FEATURE_LIST_FIELDS) {
      if (!next[field].some((feature) => feature.featureType === spec.type && feature !== kept)) continue
      next[field] = next[field].map((feature) =>
        feature.featureType === spec.type && feature !== kept ? { ...feature, featureType: `${spec.type}${LEGACY_SUFFIX}` } : feature,
      )
      changed.add(field)
    }
    if (!kept) {
      (added[spec.field] ??= []).push(makeFeature(spec))
      changed.add(spec.field)
    }
  }

  if (changed.size === 0) return undefined
  const result: Partial<Record<FeatureListField, Feature[]>> = {}
  for (const field of changed) result[field] = [...(added[field] ?? []), ...next[field]]
  return result
}
