/**
 * Two budgets for the same picture.
 *
 * `fast` is what the cloud render uses: it fits the 45 minute render-town
 * timeout on GitHub's software rasteriser. `full` turns the shadow map and the
 * post chain back up for a final piece where a ~40 minute render is acceptable.
 *
 * Pick it per render without touching code:
 *   npx remotion render src/index.ts BlockyTown out/town.mp4 --props='{"quality":"full"}'
 * or with the `quality` input on the render-town workflow.
 */
export type TownQuality = 'fast' | 'full';

export type QualityBudget = {
  shadowMapSize: number;
  /** depth of field internal resolution, as a fraction of the frame */
  dofResolutionScale: number;
  bloomLevels: number;
  aoDenoiseIterations: number;
  /** whether the small street furniture casts shadows (it always receives) */
  propShadows: boolean;
};

export const BUDGETS: Record<TownQuality, QualityBudget> = {
  fast: {
    shadowMapSize: 1024,
    dofResolutionScale: 0.4,
    bloomLevels: 5,
    aoDenoiseIterations: 1,
    propShadows: false,
  },
  full: {
    shadowMapSize: 2048,
    dofResolutionScale: 0.5,
    bloomLevels: 6,
    aoDenoiseIterations: 2,
    propShadows: true,
  },
};

export const budgetFor = (quality?: string): QualityBudget =>
  BUDGETS[(quality === 'full' ? 'full' : 'fast') as TownQuality];
