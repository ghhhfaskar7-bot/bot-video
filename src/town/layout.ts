import {mulberry32, pick, range} from './rng';

export type RoofDetail = {
  kind: 'tank' | 'ac' | 'antenna' | 'bulkhead' | 'vent';
  x: number;
  z: number;
  w: number;
  h: number;
  d: number;
};

export type Building = {
  id: string;
  side: -1 | 1;
  /** 0 = the row on the street, 1 = the row behind it */
  row: 0 | 1;
  x: number;
  z: number;
  /** extent along z, the face that fronts the street */
  frontage: number;
  /** extent along x, the side face */
  depth: number;
  height: number;
  base: string;
  roof: string;
  trim: string;
  sign: string;
  seed: number;
  floors: number;
  cols: number;
  colsSide: number;
  parapet: boolean;
  awning: {color: string; stripe: string; width: number} | null;
  details: RoofDetail[];
  litChance: number;
  style: 'plaster' | 'brick' | 'panel';
};

export type Tree = {id: string; x: number; z: number; scale: number; seed: number; kind: 'round' | 'tall'};
export type Car = {id: string; x: number; z: number; dir: 1 | -1; body: string; trim: string; moving: boolean};
export type Lamp = {id: string; x: number; z: number; side: -1 | 1};
export type Cloud = {id: string; x: number; y: number; z: number; scale: number; drift: number};
export type PropKind =
  | 'bench'
  | 'bin'
  | 'planter'
  | 'hydrant'
  | 'bollard'
  | 'cafe'
  | 'busstop'
  | 'scooter'
  | 'crate';
export type Prop = {
  id: string;
  kind: PropKind;
  x: number;
  z: number;
  side: -1 | 1;
  rot: number;
  seed: number;
  color: string;
};

export type TownLayout = {
  buildings: Building[];
  trees: Tree[];
  cars: Car[];
  lamps: Lamp[];
  clouds: Cloud[];
  props: Prop[];
  dashes: number[];
  palette: {
    sky: string;
    ground: string;
    road: string;
    line: string;
    sidewalk: string;
    kerb: string;
    fog: string;
  };
  roadHalf: number;
  walkOuter: number;
};

/** Warm pastels for the street row, cooler and greyer for the row behind. */
const FACADES = [
  '#E3A183',
  '#EFC98F',
  '#9FC0D4',
  '#CDA9D8',
  '#E89086',
  '#AFCE9E',
  '#E2C89A',
  '#D2B492',
  '#B9A6C9',
  '#DCAE8C',
  '#C97E62',
  '#8FB4B0',
];
const FACADES_BACK = ['#B9A9A0', '#A9A6B4', '#C2B39C', '#9FA9AE', '#BFAEA6', '#A8A898'];
const ROOFS = ['#7C6553', '#6A6774', '#8C6F58', '#5E6169'];
const TRIMS = ['#FFF3E2', '#F6E7D2', '#EFE3D6'];
const SIGNS = ['#D9564F', '#3F7A6A', '#C9953F', '#4B5F8C'];
const AWNING_COLORS: [string, string][] = [
  ['#E4695F', '#FBEFE2'],
  ['#4E7C6A', '#F2E8D8'],
  ['#3F5E8C', '#EFF2F5'],
  ['#D9A14B', '#FBF0DC'],
];
const CAR_BODIES = ['#B84A44', '#3A6288', '#C9A64C', '#4E7A56', '#D8D4C8', '#4A4E5A'];
const PROP_COLORS = ['#C9553F', '#3F7A6A', '#D9A14B', '#4B5F8C'];

export const ROAD_HALF = 2.9;
export const KERB_EDGE = 3.16;
export const WALK_OUTER = 4.85;
const BLOCK_START_Z = 6.5;
const STREET_END_Z = -58;

const floorsFor = (height: number) => Math.max(2, Math.round(height / 1.55));
const colsFor = (span: number) => Math.max(2, Math.min(6, Math.round(span / 1.12)));

const roofDetails = (rand: () => number, b: {frontage: number; depth: number}): RoofDetail[] => {
  const out: RoofDetail[] = [];
  const count = 1 + Math.floor(rand() * 3);
  for (let i = 0; i < count; i++) {
    const kind = pick(rand, ['tank', 'ac', 'ac', 'antenna', 'bulkhead', 'vent'] as const);
    const w = kind === 'tank' ? 0.7 : kind === 'bulkhead' ? 1.0 : 0.5;
    const d = kind === 'tank' ? 0.7 : kind === 'bulkhead' ? 0.8 : 0.5;
    const h = kind === 'tank' ? 0.8 : kind === 'bulkhead' ? 0.85 : kind === 'antenna' ? 1.5 : 0.34;
    out.push({
      kind,
      x: range(rand, -b.depth / 2 + w / 2 + 0.2, b.depth / 2 - w / 2 - 0.2),
      z: range(rand, -b.frontage / 2 + d / 2 + 0.2, b.frontage / 2 - d / 2 - 0.2),
      w,
      h,
      d,
    });
  }
  return out;
};

/**
 * The whole town, generated once from a fixed seed. Pure function of the seed,
 * so it is identical in every frame of every render.
 */
export const buildTown = (seed = 20261210): TownLayout => {
  const rand = mulberry32(seed);
  const buildings: Building[] = [];
  const trees: Tree[] = [];
  const cars: Car[] = [];
  const lamps: Lamp[] = [];
  const clouds: Cloud[] = [];
  const props: Prop[] = [];

  // ---- street row -------------------------------------------------------
  for (const side of [-1, 1] as const) {
    let z = BLOCK_START_Z;
    let i = 0;
    while (z > STREET_END_Z) {
      const frontage = range(rand, 3.0, 5.2);
      const depth = range(rand, 3.2, 5.6);
      const roll = rand();
      const height = roll < 0.22 ? range(rand, 3.2, 4.6) : roll < 0.68 ? range(rand, 5.0, 8.0) : range(rand, 8.2, 12.4);
      const setback = range(rand, 0.05, 0.6);
      const zc = z - frontage / 2;
      const awningRoll = rand();
      const awningPair = pick(rand, AWNING_COLORS);
      buildings.push({
        id: `b-${side}-${i}`,
        side,
        row: 0,
        x: side * (WALK_OUTER + setback + depth / 2),
        z: zc,
        frontage,
        depth,
        height,
        base: pick(rand, FACADES),
        roof: pick(rand, ROOFS),
        trim: pick(rand, TRIMS),
        sign: pick(rand, SIGNS),
        seed: Math.floor(rand() * 1e6),
        floors: floorsFor(height),
        cols: colsFor(frontage),
        colsSide: colsFor(depth),
        parapet: rand() > 0.3,
        awning:
          awningRoll > 0.45 && height > 4.4
            ? {color: awningPair[0], stripe: awningPair[1], width: Math.min(frontage - 0.4, 3.6)}
            : null,
        details: roofDetails(rand, {frontage, depth}),
        litChance: range(rand, 0.18, 0.4),
        style: pick(rand, ['plaster', 'brick', 'panel'] as const),
      });
      z -= frontage + range(rand, 0.1, 0.45);
      i++;
    }
  }

  // ---- the row behind, for depth ---------------------------------------
  for (const side of [-1, 1] as const) {
    let z = BLOCK_START_Z - range(rand, 0, 3);
    let i = 0;
    while (z > STREET_END_Z - 8) {
      const frontage = range(rand, 4.0, 7.0);
      const depth = range(rand, 4.0, 7.0);
      const height = range(rand, 8.0, 17.5);
      const zc = z - frontage / 2;
      buildings.push({
        id: `bb-${side}-${i}`,
        side,
        row: 1,
        x: side * range(rand, 13.5, 19.5),
        z: zc,
        frontage,
        depth,
        height,
        base: pick(rand, FACADES_BACK),
        roof: pick(rand, ROOFS),
        trim: '#D8CFC4',
        sign: '#7A6A5C',
        seed: Math.floor(rand() * 1e6),
        floors: floorsFor(height),
        cols: colsFor(frontage),
        colsSide: colsFor(depth),
        parapet: rand() > 0.5,
        awning: null,
        details: roofDetails(rand, {frontage, depth}),
        litChance: range(rand, 0.18, 0.4),
        style: 'panel',
      });
      z -= frontage + range(rand, 0.4, 1.6);
      i++;
    }
  }

  // The right sidewalk keeps one clear stretch: that is where the second
  // walker moves, and a tree through the head would look like a bug.
  const laneClear = (side: number, z: number) => side === 1 && z < -3.5 && z > -16.5;

  // ---- trees on the sidewalk -------------------------------------------
  for (const side of [-1, 1] as const) {
    for (let i = 0; i < 7; i++) {
      const z = 2.5 - i * 7.4 - range(rand, 0, 1.6);
      if (!laneClear(side, z) && rand() > 0.28) {
        trees.push({
          id: `t-${side}-${i}`,
          x: side * range(rand, 3.5, 3.95),
          z,
          scale: range(rand, 0.8, 1.25),
          seed: Math.floor(rand() * 1e6),
          kind: rand() > 0.55 ? 'round' : 'tall',
        });
      }
    }
  }

  // ---- street furniture -------------------------------------------------
  for (const side of [-1, 1] as const) {
    for (let i = 0; i < 9; i++) {
      const z = 3.5 - i * 5.6 - range(rand, 0, 2.4);
      if (laneClear(side, z)) continue;
      const kind = pick(rand, [
        'bench',
        'bin',
        'planter',
        'hydrant',
        'cafe',
        'cafe',
        'busstop',
        'scooter',
        'crate',
      ] as const);
      props.push({
        id: `p-${side}-${i}`,
        kind,
        x: side * range(rand, 3.55, 4.45),
        z,
        side,
        rot: range(rand, -0.16, 0.16),
        seed: Math.floor(rand() * 1e6),
        color: pick(rand, PROP_COLORS),
      });
    }
    // bollards along the kerb, dense enough to read at 1080 wide
    for (let i = 0; i < 12; i++) {
      props.push({
        id: `bol-${side}-${i}`,
        kind: 'bollard',
        x: side * (KERB_EDGE + 0.2),
        z: 4 - i * 4.2,
        side,
        rot: 0,
        seed: i,
        color: '#3C4048',
      });
    }
  }

  // ---- cars -------------------------------------------------------------
  for (const side of [-1, 1] as const) {
    for (let i = 0; i < 2; i++) {
      cars.push({
        id: `c-${side}-${i}`,
        x: side * range(rand, 2.05, 2.15),
        z: -3 - i * 15 - range(rand, 0, 4),
        dir: side > 0 ? -1 : 1,
        body: pick(rand, CAR_BODIES),
        trim: '#2E323C',
        moving: false,
      });
    }
  }
  cars.push({
    id: 'c-moving',
    x: -1.35,
    z: -34,
    dir: 1,
    body: '#D8D4C8',
    trim: '#2E323C',
    moving: true,
  });

  // ---- lamps ------------------------------------------------------------
  for (let i = 0; i < 5; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    lamps.push({id: `l-${i}`, x: side * (KERB_EDGE + 0.3), z: 4.5 - i * 8.6, side});
  }

  // ---- clouds -----------------------------------------------------------
  for (let i = 0; i < 7; i++) {
    clouds.push({
      id: `cl-${i}`,
      x: range(rand, -26, 26),
      y: range(rand, 14, 22),
      z: range(rand, -70, -34),
      scale: range(rand, 0.6, 1.1),
      drift: range(rand, 0.5, 1.4),
    });
  }

  const dashes: number[] = [];
  for (let i = 0; i < 18; i++) dashes.push(BLOCK_START_Z + 2 - i * 3.2);

  return {
    buildings,
    trees,
    cars,
    lamps,
    clouds,
    props,
    dashes,
    palette: {
      sky: '#FFB07A',
      ground: '#6E7F52',
      road: '#3A3E48',
      line: '#F1E7D2',
      sidewalk: '#C6BCAC',
      kerb: '#B4AA9A',
      fog: '#C87A50',
    },
    roadHalf: ROAD_HALF,
    walkOuter: WALK_OUTER,
  };
};

export type AvatarSpec = {
  id: string;
  x: number;
  z: number;
  rotY: number;
  /** walk cycles per second of timeline, 0 for an idle character */
  gait: number;
  /** distance travelled over the clip, along the avatar's forward axis */
  travel: number;
  palette: {
    shirt: string;
    shirtAlt: string;
    pants: string;
    skin: string;
    shoe: string;
    hair: string;
    accent: string;
  };
  headgear: 'cap' | 'beanie' | 'phones' | 'none';
  pack: boolean;
  seed: number;
};

/**
 * Three blocky avatars in the classic proportions: a 1.25 cube head, a 2 x 2 x 1
 * torso, and 1 x 2 x 1 arms and legs. The hero walks toward camera down the
 * middle of the road; the other two are on the sidewalks.
 */
export const AVATARS: AvatarSpec[] = [
  {
    id: 'av-hero',
    x: 0.55,
    z: -12.6,
    rotY: 0.05,
    gait: 1.35,
    travel: 10.4,
    palette: {
      shirt: '#E8544C',
      shirtAlt: '#C63F3A',
      pants: '#2C3A56',
      skin: '#E9BB8E',
      shoe: '#F2EDE4',
      hair: '#2A2320',
      accent: '#F4C24E',
    },
    headgear: 'cap',
    pack: true,
    seed: 5,
  },
  {
    id: 'av-cafe',
    x: -4.05,
    z: -7.2,
    rotY: -1.1,
    gait: 0,
    travel: 0,
    palette: {
      shirt: '#4F8A6E',
      shirtAlt: '#3E6F58',
      pants: '#D9C7A6',
      skin: '#C98B5E',
      shoe: '#3A3A40',
      hair: '#1E1A18',
      accent: '#F0E4CE',
    },
    headgear: 'phones',
    pack: false,
    seed: 9,
  },
  {
    id: 'av-stroll',
    x: 3.95,
    z: -15.4,
    rotY: 0.04,
    gait: 1.0,
    travel: 8.4,
    palette: {
      shirt: '#E9C45C',
      shirtAlt: '#D3AC42',
      pants: '#3A3F4C',
      skin: '#F0C79C',
      shoe: '#2E323C',
      hair: '#3B2A20',
      accent: '#5C7FA8',
    },
    headgear: 'beanie',
    pack: false,
    seed: 13,
  },
];
