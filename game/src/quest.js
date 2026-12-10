// quest.js — one job: the seed's single quest — which kind, what it asks,
// which gear gates it, and the true clue the hermit gives.

export const QUEST_KINDS = {
  relic: {
    key: 'relic',
    verb: 'Recover the Sun Relic',
    goal: 'Take the Sun Relic from its pedestal, then walk home to the trailhead.',
    objectiveGlyph: '*',
    objectiveName: 'the Sun Relic',
    completeLine: 'You lift the Sun Relic. It is warm as a coal. Now walk home.',
  },
  curse: {
    key: 'curse',
    verb: 'Break the Mountain Curse',
    goal: 'Reach the old shrine and break the curse, then walk home to the trailhead.',
    objectiveGlyph: '&',
    objectiveName: 'the old shrine',
    completeLine: 'The curse breaks like thin ice. The mountain exhales. Now walk home.',
  },
  beast: {
    key: 'beast',
    verb: 'Drive Out the Beast',
    goal: 'Slay the Beast of the Pass, then walk home to the trailhead.',
    objectiveGlyph: 'B',
    objectiveName: 'the Beast of the Pass',
    completeLine: 'The Beast falls. The pass is quiet again. Now walk home.',
  },
};

/** The gear that gates the objective region, by quest kind. */
export function gatingGearFor(kind) {
  if (kind === 'relic') return 'rope';
  if (kind === 'curse') return 'charm';
  return 'axe';
}

/**
 * Build the quest for a seed: kind, objective region (far from the trailhead),
 * clue region (next door, where the hermit waits) and the clue's text.
 * The clue is always true: it names the objective region and the gear it needs.
 */
export function buildQuest(rng) {
  const kind = rng.pick(['relic', 'curse', 'beast']);
  const def = QUEST_KINDS[kind];
  const farRegions = [2, 5, 6, 7, 8];
  const objectiveRegion = rng.pick(farRegions);
  const clueRegion = rng.pick([1, 3]);
  const gear = gatingGearFor(kind);
  const gearNames = { rope: 'a rope', charm: 'a ward-charm', axe: 'an ice axe' };
  const regionWords = {
    2: 'the EAST, past the scree',
    5: 'the FAR EAST, beyond the snow shelf',
    6: 'the SOUTH-WEST, below the wind gap',
    7: 'the SOUTH, under the old shrine rise',
    8: 'the SOUTH-EAST, in the high cwm',
  };
  return {
    kind,
    def,
    objectiveRegion,
    clueRegion,
    gear,
    clueText: `TRUE CLUE — the hermit says: ${def.objectiveName} lies in ${regionWords[objectiveRegion]}. Bring ${gearNames[gear]} or the way will stop you.`,
    shortClue: `${def.objectiveName} is in region ${objectiveRegion + 1}. Bring ${gearNames[gear]}.`,
  };
}
