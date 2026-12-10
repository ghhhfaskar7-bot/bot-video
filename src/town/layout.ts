import {mulberry32, pick, range} from './rng';

export type Building = {
  id: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  base: string;
  roof: string;
  seed: number;
  floors: number;
  cols: number;
};

export type Tree = {id: string; x: number; z: number; scale: number; seed: number};
export type Car = {id: string; x: number; z: number; rotate: number; body: string};
export type Lamp = {id: string; x: number; z: number};
export type Cloud = {id: string; x: number; y: number; z: number; scale: number; drift: number};

export type TownLayout = {
  buildings: Building[];
  trees: Tree[];
  cars: Car[];
  lamps: Lamp[];
  clouds: Cloud[];
  dashes: number[];
  palette: {
    sky: string;
    ground: string;
    road: string;
    line: string;
    sidewalk: string;
    fog: string;
  };
};

const FACADES = ['#E7B39B', '#F0D2A6', '#A9C4D6', '#D6C0E4', '#EFA6A6', '#BED6B6', '#E3D0AE'];
const CAR_BODIES = ['#D9564F', '#3E6E9C', '#E8C15A', '#5C8A62'];

const ROAD_HALF_WIDTH = 2.9;
const BLOCK_START_Z = 4;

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

  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const z = BLOCK_START_Z - i * 7 - range(rand, 0, 1.4);
      const width = range(rand, 2.6, 3.8);
      const depth = range(rand, 2.6, 3.8);
      const height = range(rand, 3.4, 9.2);
      const setback = range(rand, 1.15, 2.1);
      buildings.push({
        id: `b-${side}-${i}`,
        x: side * (ROAD_HALF_WIDTH + setback + width / 2),
        z,
        width,
        depth,
        height,
        base: pick(rand, FACADES),
        roof: pick(rand, ['#8A6F5E', '#6E6A78', '#9A7A62']),
        seed: Math.floor(rand() * 1e6),
        floors: Math.max(2, Math.round(height / 1.5)),
        cols: Math.max(2, Math.round(width / 1.1)),
      });

      if (rand() > 0.35) {
        trees.push({
          id: `t-${side}-${i}`,
          x: side * (ROAD_HALF_WIDTH + range(rand, 0.7, 1.5)),
          z: z + range(rand, -2.2, 2.2),
          scale: range(rand, 0.75, 1.2),
          seed: Math.floor(rand() * 1e6),
        });
      }
    }
  }

  for (let i = 0; i < 3; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    cars.push({
      id: `c-${i}`,
      x: side * range(rand, 2.1, 2.7),
      z: -4 - i * 8.5 - range(rand, 0, 2),
      rotate: side > 0 ? 0 : Math.PI,
      body: pick(rand, CAR_BODIES),
    });
  }

  for (let i = 0; i < 4; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    lamps.push({id: `l-${i}`, x: side * (ROAD_HALF_WIDTH + 0.45), z: 1 - i * 7.5});
  }

  for (let i = 0; i < 6; i++) {
    clouds.push({
      id: `cl-${i}`,
      x: range(rand, -22, 22),
      y: range(rand, 13, 19),
      z: range(rand, -62, -30),
      scale: range(rand, 0.55, 0.95),
      drift: range(rand, 0.6, 1.6),
    });
  }

  const dashes: number[] = [];
  for (let i = 0; i < 14; i++) dashes.push(BLOCK_START_Z + 3 - i * 3);

  return {
    buildings,
    trees,
    cars,
    lamps,
    clouds,
    dashes,
    palette: {
      sky: '#F4C08C',
      ground: '#7FA05B',
      road: '#4B4F5C',
      line: '#F4EBD7',
      sidewalk: '#B6AC9C',
      fog: '#F2BE90',
    },
  };
};
