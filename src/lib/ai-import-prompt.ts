/**
 * Asks for values in the shape of an older character (hit dice as "5d10", an attack bonus or save typed in),
 * which a chatbot can copy without knowing how the app calculates. Import turns that shape into the current
 * one (see migrateCharacter and reconcileImportedCharacter).
 * Every ```json block must stay valid JSON and import cleanly: ai-import-prompt.test.ts checks each one.
 */
export const AI_IMPORT_PROMPT = `I'd like your help moving a Dungeons & Dragons 5th Edition character into TabulaPersonae, a character sheet app, using its JSON import. I've attached photos or scans of my character sheet, which may be handwritten. Read every page, then write a JSON file the app can import.

## How to answer

1. Give me the result as a downloadable file named after the character, such as "Thorin.json". If you can't create files, put the JSON in a single code block instead.
2. The file must be valid JSON: double quotes, no comments, no trailing commas.
3. After the file, list anything you couldn't read or weren't sure about, so I can check it in the app.

## Rules

- Copy what the sheet says. Don't "fix" numbers that look wrong: if the sheet says AC 17, write 17.
- Start from the template below and keep every field in it. Where the sheet has nothing for a field, leave the template's value.
- Replace every "<random UUID>" with a different random UUID, such as "3f1c9a2e-7b4d-4e8a-9c61-2d5b8e0f4a17".
- Write numbers as plain numbers: 3, not "+3". Ability scores are the scores (16), not their modifiers (+3).
- Long text (descriptions, backstory, notes) may use Markdown. Copy feature and spell text from the sheet; if the sheet only names one, write a short summary of what it does.

## Template

\`\`\`json
{
  "id": "<random UUID>",
  "name": "",
  "edition": "2024",
  "race": "",
  "size": "Medium",
  "class": "",
  "subclass": "",
  "level": 1,
  "background": "",
  "alignment": "",
  "experiencePoints": 0,
  "abilityScores": { "strength": 10, "dexterity": 10, "constitution": 10, "intelligence": 10, "wisdom": 10, "charisma": 10 },
  "savingThrows": { "strength": false, "dexterity": false, "constitution": false, "intelligence": false, "wisdom": false, "charisma": false },
  "skills": {
    "acrobatics": { "proficient": false, "expertise": false },
    "animalHandling": { "proficient": false, "expertise": false },
    "arcana": { "proficient": false, "expertise": false },
    "athletics": { "proficient": false, "expertise": false },
    "deception": { "proficient": false, "expertise": false },
    "history": { "proficient": false, "expertise": false },
    "insight": { "proficient": false, "expertise": false },
    "intimidation": { "proficient": false, "expertise": false },
    "investigation": { "proficient": false, "expertise": false },
    "medicine": { "proficient": false, "expertise": false },
    "nature": { "proficient": false, "expertise": false },
    "perception": { "proficient": false, "expertise": false },
    "performance": { "proficient": false, "expertise": false },
    "persuasion": { "proficient": false, "expertise": false },
    "religion": { "proficient": false, "expertise": false },
    "sleightOfHand": { "proficient": false, "expertise": false },
    "stealth": { "proficient": false, "expertise": false },
    "survival": { "proficient": false, "expertise": false }
  },
  "armorClass": 10,
  "initiative": 0,
  "proficiencyBonus": 2,
  "hitPoints": { "current": 8, "maximum": 8, "temporary": 0 },
  "hitDice": "1d8",
  "spentHitDice": 0,
  "deathSaves": { "successes": 0, "failures": 0 },
  "speed": 30,
  "senses": { "darkvision": 0, "blindsight": 0, "tremorsense": 0, "truesight": 0 },
  "heroicInspiration": false,
  "conditions": [],
  "exhaustionLevel": 0,
  "languages": [],
  "otherProficiencies": [],
  "damageResistances": [],
  "damageImmunities": [],
  "damageVulnerabilities": [],
  "conditionImmunities": [],
  "spellcastingClass": "",
  "spellcastingAbility": "",
  "spellSlots": {},
  "spells": [],
  "equipment": [],
  "coins": { "cp": 0, "sp": 0, "ep": 0, "gp": 0, "pp": 0 },
  "classFeatures": [],
  "speciesTraits": [],
  "feats": [],
  "backgroundFeatures": [],
  "personalityTraits": "",
  "ideals": "",
  "bonds": "",
  "flaws": "",
  "backstory": "",
  "appearance": "",
  "age": "",
  "height": "",
  "weight": "",
  "eyes": "",
  "skin": "",
  "hair": "",
  "highlightImageUrl": "",
  "portraitUrl": "",
  "portraitShape": "round",
  "alliesAndOrganizations": "",
  "treasure": "",
  "notes": ""
}
\`\`\`

## Fields

- edition: "2024" or "2014", for the rules the sheet uses. If you can't tell, "2024".
- race: the species (or race). size: "Tiny", "Small", "Medium", "Large", "Huge" or "Gargantuan".
- class and subclass: for several classes, write them all in class, such as "Fighter 3 / Wizard 2". level is the total character level.
- savingThrows: true for each saving throw the character is proficient in.
- skills: "proficient": true for each proficient skill; also "expertise": true where the sheet shows expertise (double proficiency).
- armorClass, initiative, proficiencyBonus, hitPoints.maximum: copy them from the sheet. If one is blank, work it out from the rules.
- hitPoints: "current" is the current hit points (the maximum if none are written); "temporary" is temporary hit points.
- hitDice: exactly a number, "d" and a die size, such as "5d10". With several classes, use the die of the class with the most levels. spentHitDice is how many are spent.
- speed is the walking speed in feet. Add "flySpeed", "swimSpeed", "climbSpeed" or "burrowSpeed" only if the sheet gives one.
- senses: ranges in feet, such as "darkvision": 60.
- Add "passivePerception", "passiveInsight" or "passiveInvestigation" only if the sheet shows it.
- languages, otherProficiencies (armor, weapons, tools) and the damage and condition lists are lists of names. Damage types are capitalized: "Fire", "Poison".
- conditions: conditions the character has now, such as "Poisoned". Exhaustion is not a condition here: put its level, 0 to 6, in exhaustionLevel.
- heroicInspiration: true if the sheet shows inspiration.
- highlightImageUrl, portraitUrl and portraitShape: leave them as they are. The player adds images on the sheet.

### Spellcasting

Leave these as they are for a character that doesn't cast spells.

- spellcastingAbility: "intelligence", "wisdom" or "charisma" (any ability name in lowercase). spellcastingClass: the class that casts, such as "Wizard".
- Also add "spellSaveDC" and "spellAttackBonus" as the sheet shows them.
- spellSlots: for each spell level with slots, how many there are and how many are used:

\`\`\`json
{ "1": { "total": 4, "used": 1 }, "2": { "total": 2, "used": 0 } }
\`\`\`

- spells: one entry per spell. level is 0 for a cantrip. castingTime is written like "1 action", "1 bonus action", "1 reaction" or "1 minute". A spell cast as a reaction also gets a "trigger", such as "When you are hit by an attack roll". "prepared" is true for a prepared spell (and for every cantrip); "known" is true for every spell on the sheet. For a spell attack, add "attackRoll": true. For a saving throw, add "attackSave" with the ability, such as "DEX". Add "concentration": true or "ritual": true where they apply, and "damage" and "damageType" (or "gain": "2d8" with "gainType": "Healing") where the spell has them.

\`\`\`json
[
  { "id": "<random UUID>", "name": "Fire Bolt", "level": 0, "school": "Evocation", "castingTime": "1 action", "range": "120 feet", "components": "V, S", "duration": "Instantaneous", "prepared": true, "known": true, "attackRoll": true, "damage": "1d10", "damageType": "Fire", "description": "Hurl a mote of fire at a creature or object within range." },
  { "id": "<random UUID>", "name": "Hold Person", "level": 2, "school": "Enchantment", "castingTime": "1 action", "range": "60 feet", "components": "V, S, M", "duration": "1 minute", "concentration": true, "prepared": true, "known": true, "attackSave": "WIS", "description": "A Humanoid you can see within range must succeed on a Wisdom saving throw or be Paralyzed for the duration." }
]
\`\`\`

### Equipment

One entry per item. type is "weapon", "armor", "tool", "consumable", "treasure" or "other". weight is the weight of one item, in pounds (0 if unknown). "equipped" is true for armor worn and weapons in hand or ready to use.

- A weapon gets "weaponStats". Its "damage" is the weapon's dice only, such as "1d8": the app adds the ability modifier and proficiency bonus itself. "attackAbility" is "str" for melee weapons, "dex" for ranged weapons, and "finesse" for finesse weapons. "proficient" is whether the character is proficient with it.
- Armor and shields get "armorStats". "armorType" is "light", "medium", "heavy" or "shield"; "baseAC" is the armor's own AC (2 for a shield).
- A magic item gets "magic": true and a "rarity" ("common", "uncommon", "rare", "very-rare", "legendary" or "artifact"), with "requiresAttunement" and "attuned" if it needs attunement. A +1 weapon gets "modifiers": { "weaponBonus": 1 }; +1 armor, a +1 shield or a Ring of Protection gets "modifiers": { "armorClass": 1 }.
- Put each weapon here only, not in the features too: the app makes its attack from the item. An unarmed strike is not a weapon: see the features below.

\`\`\`json
[
  { "id": "<random UUID>", "name": "Longsword", "type": "weapon", "quantity": 1, "weight": 3, "equipped": true, "description": "Versatile (1d10).", "weaponStats": { "damage": "1d8", "damageType": "Slashing", "weaponRange": "5 ft", "attackAbility": "str", "proficient": true } },
  { "id": "<random UUID>", "name": "Chain Mail", "type": "armor", "quantity": 1, "weight": 55, "equipped": true, "description": "", "armorStats": { "baseAC": 16, "armorType": "heavy" } },
  { "id": "<random UUID>", "name": "Rope, Hempen (50 feet)", "type": "other", "quantity": 1, "weight": 10, "equipped": false, "description": "" }
]
\`\`\`

### Features, traits and feats

One entry for each class feature, species trait, feat and background feature, in its own list: classFeatures (with "source": "class-feature"), speciesTraits ("species-trait"), feats ("feat") or backgroundFeatures ("background").

- A feature used as an action gets "actionKind": "action", "bonus-action", "reaction" or "other".
- A feature used as a reaction also gets a "trigger", such as "When a creature moves out of your reach".
- Anything else the character can do that is not a weapon, spell or item goes in classFeatures too, with its "actionKind".
- A feature with limited uses gets "maxUses", "spentUses" (how many are spent, not how many are left) and "rechargeOn": "short-rest" or "long-rest".
- A feature used as an action that lasts, such as a Barbarian's Rage, gets "duration", such as "10 minutes", and "concentration": true if it needs it.
- A feature that makes an attack gets "attackBonus" (the sheet's to-hit number). One that calls for a saving throw gets "attackSave", such as "DEX save DC 13". Add "damage" and "damageType" (or "gain" and "gainType") where it has them.
- If the sheet lists an unarmed strike, put it in speciesTraits as in the example below. "attackAbility" is "strength", or "dexterity" if that is what gives the sheet's to-hit number, such as for a Monk: the app works out the bonus, so leave out "attackBonus". If neither ability gives that number, leave out "attackRoll" and "attackAbility" and add "attackBonus" instead. "damage" is the sheet's full damage with its modifier, such as "4" or "1d6+3".

\`\`\`json
[
  { "id": "<random UUID>", "name": "Second Wind", "source": "class-feature", "actionKind": "bonus-action", "maxUses": 2, "spentUses": 0, "rechargeOn": "long-rest", "gain": "1d10+3", "gainType": "Healing", "description": "Regain hit points equal to 1d10 + your Fighter level." },
  { "id": "<random UUID>", "name": "Breath Weapon", "source": "species-trait", "actionKind": "action", "maxUses": 2, "spentUses": 1, "rechargeOn": "long-rest", "attackSave": "DEX save DC 13", "damage": "1d10", "damageType": "Fire", "description": "Exhale fire in a 15-foot cone." },
  { "id": "<random UUID>", "name": "Unarmed Strike", "source": "species-trait", "actionKind": "action", "range": "5 ft", "attackRoll": true, "attackAbility": "strength", "damage": "4", "damageType": "Bludgeoning", "description": "A melee attack with a punch, kick, head-butt or similar blow." },
  { "id": "<random UUID>", "name": "Darkvision", "source": "species-trait", "description": "You can see in dim light within 60 feet as if it were bright light." }
]
\`\`\`
`
