import { CALCULATED_VALUE_FLAGS } from "../../src/lib/character-migrations"
import { createDefaultCharacter, type Character, type FeatureEffects, type HitPointsMode } from "../../src/lib/character-types"

export const testCharacter: Character = {
  id: "visual-test-char-1",
  name: "Aria Swiftwind",
  race: "Elf",
  class: "Ranger",
  subclass: "Hunter",
  background: "Outlander",
  alignment: "Chaotic Good",
  level: 5,
  experiencePoints: 6500,
  edition: "2024",

  abilityScores: {
    strength: 12,
    dexterity: 18,
    constitution: 14,
    intelligence: 10,
    wisdom: 16,
    charisma: 10,
  },
  savingThrows: {
    strength: false,
    dexterity: true,
    constitution: false,
    intelligence: false,
    wisdom: true,
    charisma: false,
  },
  skills: {
    acrobatics: { proficient: false, expertise: false },
    animalHandling: { proficient: true, expertise: false },
    arcana: { proficient: false, expertise: false },
    athletics: { proficient: false, expertise: false },
    deception: { proficient: false, expertise: false },
    history: { proficient: false, expertise: false },
    insight: { proficient: false, expertise: false },
    intimidation: { proficient: false, expertise: false },
    investigation: { proficient: false, expertise: false },
    medicine: { proficient: false, expertise: false },
    nature: { proficient: true, expertise: false },
    perception: { proficient: true, expertise: true },
    performance: { proficient: false, expertise: false },
    persuasion: { proficient: false, expertise: false },
    religion: { proficient: false, expertise: false },
    sleightOfHand: { proficient: false, expertise: false },
    stealth: { proficient: true, expertise: false },
    survival: { proficient: true, expertise: false },
  },

  hitPoints: { current: 38, maximum: 44, temporary: 5 },
  armorClass: 16,
  initiative: 4,
  speed: 35,
  proficiencyBonus: 3,
  deathSaves: { successes: 0, failures: 0 },
  hitDice: "5d10",
  spentHitDice: 1,
  hitDiceSize: 10,

  spellcastingAbility: "wisdom",
  spellSaveDC: 14,
  spellAttackBonus: 6,
  // The slots themselves are the Spellcasting class feature's (cf5)
  spentSpellSlots: { 1: 1 },
  spells: [
    {
      id: "sp1",
      name: "Hunter's Mark",
      level: 1,
      school: "Divination",
      castingTime: "1 Bonus Action",
      range: "90 ft",
      components: "V",
      duration: "1 hour",
      description: "You choose a creature you can see within range and mystically mark it as your quarry. You deal an extra 1d6 damage to it whenever you hit it with an attack, and you have advantage on Perception and Survival checks to find it.",
      prepared: true,
      known: true,
      concentration: true,
    },
    {
      id: "sp2",
      name: "Ensnaring Strike",
      level: 1,
      school: "Conjuration",
      castingTime: "1 Bonus Action",
      range: "Self",
      components: "V",
      duration: "1 minute",
      description: "The next time you hit a creature with a weapon attack before this spell ends, a writhing mass of thorny vines appears at the point of impact.",
      highlights: "Restrained on a failed **STR** save",
      // A save written out from its ability, which the card shows with the character's DC
      attackSave: "STR/Athletics",
      damage: "1d6",
      damageType: "Piercing",
      damageRecurring: true,
      atHigherLevel: "+1d6 per slot level above 1st",
      prepared: true,
      known: true,
      concentration: true,
    },
    {
      id: "sp3",
      name: "Pass without Trace",
      level: 2,
      school: "Abjuration",
      castingTime: "1 Action",
      range: "Self",
      components: "V, S, M (ashes from a burned leaf of mistletoe and a sprig of spruce)",
      duration: "1 hour",
      description: "A veil of shadows and silence radiates from you, masking you and your companions from detection.",
      prepared: true,
      known: true,
      concentration: true,
    },
    {
      // A spell attack roll, which the card shows with the character's spell attack bonus
      id: "sp4",
      name: "Primal Savagery",
      level: 0,
      school: "Transmutation",
      castingTime: "1 Action",
      range: "Self",
      components: "S",
      duration: "Instantaneous",
      description: "Your teeth or fingernails sharpen, ready to deliver a corrosive attack.",
      attackRoll: true,
      damage: "1d10",
      damageType: "Acid",
      prepared: false,
      known: true,
    },
  ],

  equipment: [
    {
      id: "eq1",
      name: "Longbow",
      quantity: 1,
      weight: 2,
      description: "Ranged weapon, two-handed",
      equipped: true,
      type: "weapon",
      weaponStats: { damage: "1d8", damageType: "Piercing", weaponRange: "150/600 ft", attackAbility: "dex", proficient: true },
    },
    {
      id: "eq2",
      name: "Leather Armor",
      quantity: 1,
      weight: 10,
      description: "Light armor — AC 11 + DEX",
      equipped: true,
      type: "armor",
      armorStats: { baseAC: 11, armorType: "light" },
    },
    {
      id: "eq3",
      name: "Arrows (20)",
      quantity: 2,
      weight: 1,
      description: "Standard ammunition for a shortbow or longbow",
      equipped: false,
      type: "other",
    },
    {
      id: "eq4",
      name: "Shortsword",
      quantity: 1,
      weight: 2,
      description: "Melee weapon, finesse, light",
      equipped: true,
      type: "weapon",
      weaponStats: { damage: "1d6", damageType: "Piercing", weaponRange: "5 ft", attackAbility: "finesse", proficient: true },
    },
    {
      id: "eq5",
      name: "Herbalism Kit",
      quantity: 1,
      weight: 3,
      description: "Used to identify plants and brew antitoxin",
      equipped: false,
      type: "tool",
    },
    {
      id: "mi1",
      name: "Ring of Protection",
      quantity: 1,
      weight: 0,
      description: "+1 bonus to AC and saving throws while attuned.",
      equipped: false,
      type: "other",
      magic: true,
      requiresAttunement: true,
      attuned: true,
      rarity: "rare",
    },
  ],
  coins: { cp: 15, sp: 50, ep: 0, gp: 150, pp: 2 },

  classFeatures: [
    {
      id: "cf1",
      name: "Favored Enemy",
      source: "class-feature",
      description: "You have advantage on Survival checks to track your favored enemies, and advantage on Intelligence checks to recall information about them.",
    },
    {
      id: "cf2",
      name: "Natural Explorer",
      source: "class-feature",
      description: "You are particularly familiar with one type of natural environment. When traveling for an hour or more, you gain several benefits including no reduction from difficult terrain and no chance of getting lost.",
    },
    {
      id: "cf3",
      name: "Extra Attack",
      source: "class-feature",
      actionKind: "action",
      description: "When you take the Attack action on your turn, you can attack twice instead of once.",
    },
    {
      id: "cf4",
      name: "Colossus Slayer",
      source: "class-feature",
      description: "Your tenacity can wear down the most resilient foes. Once per turn, when you hit a creature with a weapon attack, you deal an extra 1d8 damage if it's below its hit point maximum.",
    },
    {
      id: "cf5",
      name: "Spellcasting & Spell Slots",
      source: "class-feature",
      featureType: "Spellcasting",
      description: "The Ranger's spellcasting, from 2nd level.",
      levelEffects: [
        { level: 2, effects: { spellcastingAbility: "wisdom", spellSlots: { 1: 2 } } },
        { level: 3, effects: { spellcastingAbility: "wisdom", spellSlots: { 1: 3 } } },
        { level: 5, effects: { spellcastingAbility: "wisdom", spellSlots: { 1: 4, 2: 2 } } },
      ],
    },
    {
      id: "atk1",
      name: "Longbow Strike",
      source: "class-feature",
      featureType: "Action",
      actionKind: "action",
      type: "Attack",
      attackRoll: true,
      attackAbility: "custom",
      attackBonus: 7,
      damage: "1d8+4",
      damageType: "Piercing",
      range: "150/600 ft",
      description: "Ranged weapon attack with proficiency",
    },
    {
      id: "ba1",
      name: "Hunter's Mark",
      source: "class-feature",
      featureType: "Action",
      actionKind: "bonus-action",
      type: "Ability",
      description: "Expend a spell slot to place Hunter's Mark on a creature within 90 ft, dealing an extra 1d6 damage on each hit.",
      range: "90 ft",
    },
    {
      id: "re1",
      name: "Uncanny Dodge",
      source: "class-feature",
      featureType: "Action",
      actionKind: "reaction",
      trigger: "An attacker you can see hits you with an attack",
      description: "Use your reaction to halve the attack's damage against you.",
    },
    {
      id: "oa1",
      name: "Speak with Animals",
      source: "class-feature",
      featureType: "Action",
      actionKind: "other",
      type: "Ability",
      description: "Cast as a ritual to communicate with beasts for 10 minutes.",
      spentUses: 3,
      maxUses: 3,
      rechargeOn: "long-rest",
    },
  ],
  speciesTraits: [
    {
      id: "st1",
      name: "Darkvision",
      source: "species-trait",
      description: "Accustomed to twilit forests and the night sky, you have superior vision in dark and dim conditions. You can see in dim light within 60 feet as bright light, and in darkness as dim light.",
    },
    {
      id: "st2",
      name: "Fey Ancestry",
      source: "species-trait",
      description: "You have advantage on saving throws against being charmed, and magic can't put you to sleep.",
    },
    {
      id: "st3",
      name: "Trance",
      source: "species-trait",
      description: "Elves don't need to sleep. Instead, they meditate deeply, remaining semiconscious, for 4 hours a day. After resting this way, you gain the same benefit a human does from 8 hours of sleep.",
    },
  ],
  feats: [
    {
      id: "ft1",
      name: "Sharpshooter",
      source: "feat",
      description: "You have mastered ranged weapons and can make shots that others find impossible. Attacking at long range doesn't impose disadvantage. Your ranged weapon attacks ignore half cover and three-quarters cover. Before making an attack with a ranged weapon, you can choose to take a -5 penalty to the attack roll. If the attack hits, you add +10 to the attack's damage.",
    },
  ],

  languages: ["Common", "Elvish", "Sylvan"],
  otherProficiencies: ["Longbow", "Shortsword", "Herbalism Kit"],

  personalityTraits: "I always have a plan for when things go wrong.",
  ideals: "The natural world is more important than all the constructs of civilization.",
  bonds: "My family was killed by orcs. I hunt them relentlessly.",
  flaws: "I am slow to trust members of other races.",
  backstory: "Raised in the forests of Cormanthor, Aria became a ranger after her village was destroyed by a raiding orc warband. She spent years tracking the perpetrators, learning the ways of the wild and honing her skills as a hunter.",
  notes: "Speak with Animals: 3 uses remaining\nHunter's Mark active on the bandit chief.",
  appearance: "Slender elven build, silver hair worn in a braid, green eyes that miss nothing.",
  age: "125",
  height: "5'8\"",
  weight: "130 lbs",
  eyes: "Green",
  skin: "Tan",
  hair: "Silver",

  conditions: [],
  heroicInspiration: false,
  alliesAndOrganizations: "Order of the Emerald Enclave — a network of rangers and druids who protect the natural world.",
  treasure: "A locket containing a miniature portrait of her parents, before the raid.",
}

/**
 * testCharacter with a Hit Points feature that calculates Max HP the given way, and Max HP
 * calculated: what the Level Up modal's HP inputs depend on.
 */
export function withHitPointsMode(mode: HitPointsMode, values: FeatureEffects = {}): Character {
  return {
    ...testCharacter,
    id: `visual-test-char-hp-${mode}`,
    useCalculatedMaximumHp: true,
    classFeatures: [
      {
        id: "cf-hit-points",
        name: "Hit Points",
        source: "class-feature",
        featureType: "Hit Points",
        description: "Grants this character's hit die.",
        levelEffects: [{ level: 1, effects: { hitDiceSize: 10, hitPointsMode: mode, ...values } }],
      },
      ...(testCharacter.classFeatures ?? []),
    ],
  }
}

export const secondCharacter: Character = {
  ...testCharacter,
  id: "visual-test-char-2",
  name: "Brom Ironforge",
  race: "Dwarf",
  class: "Fighter",
  level: 3,
  hitPoints: { current: 0, maximum: 30, temporary: 0 },
  deathSaves: { successes: 1, failures: 2 },
}

/** Public character used for /share/:id visual tests. Has isPublic:true and uses trackers. */
export const publicCharacter: Character = {
  ...testCharacter,
  id: "visual-public-char-1",
  name: "Zara Moonwhisper",
  race: "Tiefling",
  class: "Warlock",
  level: 7,
  isPublic: true,
  classFeatures: [
    ...(testCharacter.classFeatures ?? []).filter((feature) => feature.id !== "oa1"),
    {
      id: "oa-vis-1",
      name: "Dark One's Blessing",
      source: "class-feature",
      featureType: "Action",
      actionKind: "other",
      description: "Regain HP equal to Cha modifier + Warlock level when you reduce a hostile creature to 0 HP.",
      spentUses: 1,
      maxUses: 3,
      rechargeOn: "short-rest",
    },
    {
      id: "oa-vis-2",
      name: "Fiendish Resilience",
      source: "class-feature",
      featureType: "Action",
      actionKind: "other",
      description: "Choose one damage type. You gain resistance to that damage type until you use this feature again.",
      spentUses: 0,
      maxUses: 8,
      rechargeOn: "long-rest",
    },
  ],
}

/** Inject characters + skip-auth into localStorage before page load */
export function seedLocalStorage(characters: Character[]) {
  localStorage.setItem("dnd-characters", JSON.stringify(characters))
  localStorage.setItem("dnd-skip-auth", "true")
}

/**
 * A character as an older version of the app saved it, in the shapes the migration unit tests
 * (src/tests/lib/character-migrations.test.ts) document, not invented ones:
 *   - none of the calculated-value flags (CALCULATED_VALUE_FLAGS, which is how the migration
 *     recognises a character saved before them);
 *   - spellcasting ability and hit die as plain fields, before Features granted them;
 *   - a Feature without `featureType`, as PDF import created them;
 *   - items with the single `uses` field that became `spentCharges` (magic item with charges) and
 *     `consumedUses` (consumable);
 *   - damage resistances typed as free text;
 *   - Exhaustion as a plain condition, before it had levels;
 *   - custom actions, and a card layout naming one, before every action was a feature, spell or item;
 *   - spell slots entered on the character, before the Spellcasting feature gave them;
 *   - no species traits, from before Creature Type and Size were required ones.
 * Not typed as Character: it is deliberately not one.
 */
export function makeLegacyCharacter(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const current: Record<string, unknown> = { ...createDefaultCharacter() }
  for (const flag of CALCULATED_VALUE_FLAGS) delete current[flag]
  // New characters start with these calculated; an older save has neither, which leaves both custom
  delete current.useCalculatedProficiencyBonus
  delete current.useCalculatedMaximumHp
  // Spent slots were kept in spellSlots (below) before they had a field of their own
  delete current.spentSpellSlots
  return {
    ...current,
    id: "legacy-char-1",
    name: "Bram Oakhollow",
    race: "Dwarf",
    class: "Cleric",
    level: 3,
    spellcastingAbility: "wisdom",
    hitDice: "3d8",
    classFeatures: [
      { id: "lf-channel", name: "Channel Divinity", description: "Turn Undead.", source: "class-feature" },
    ],
    speciesTraits: [],
    equipment: [
      { id: "le-wand", name: "Wand of Magic Missiles", quantity: 1, weight: 1, description: "", equipped: true, type: "other", magic: true, maxUses: 7, uses: 2 },
      { id: "le-potion", name: "Potion of Healing", quantity: 3, weight: 0.5, description: "", equipped: false, type: "consumable", uses: 1 },
    ],
    attacks: [{ id: "la-shove", name: "Shove", type: "attack", description: "", attackBonus: 4 }],
    bonusActions: [],
    reactions: [{ id: "la-parry", name: "Parry", type: "ability", description: "", trigger: "When hit in melee" }],
    otherActions: [],
    actionLayout: { action: { main: [], more: ["custom:la-shove"] } },
    damageResistances: ["poison"],
    // Before exhaustion had levels it was an on/off condition
    conditions: ["Exhaustion"],
    // Before spell slots were a class feature: totals and spent slots, at every level
    spellSlots: {
      1: { total: 4, used: 1 }, 2: { total: 2, used: 0 }, 3: { total: 0, used: 0 },
      4: { total: 0, used: 0 }, 5: { total: 0, used: 0 }, 6: { total: 0, used: 0 },
      7: { total: 0, used: 0 }, 8: { total: 0, used: 0 }, 9: { total: 0, used: 0 },
    },
    ...overrides,
  }
}
