/**
 * The story engine's data model.
 *
 * One story is a list of scenes. A scene is one environment, one cast, one
 * sequence of camera shots and one narration line. Every scene renders on its
 * own (its own Remotion composition invocation, its own mp4), so the workflow
 * can put one scene per CI job and a 60 second story costs one scene's render
 * time instead of sixty seconds' worth.
 */

export type Vec3 = [number, number, number];

export type EnvName = 'street' | 'room' | 'beach' | 'fair';

/** Which lighting rig the scene uses. Each rig is a key/fill/rim setup plus fog and sky. */
export type Mood = 'night' | 'dusk' | 'day' | 'goldenhour' | 'lamplight' | 'fairnight';

export type Expression =
  | 'neutral'
  | 'scared'
  | 'sad'
  | 'angry'
  | 'surprised'
  | 'tired'
  | 'smirk'
  | 'blank';

export type Pose = 'stand' | 'reach' | 'fear' | 'guard' | 'hand-on-door' | 'sit' | 'walk' | 'turn-away';

export type Palette = {
  skin: string;
  shirt: string;
  shirtAlt: string;
  pants: string;
  shoe: string;
  hair: string;
  accent: string;
};

export type ActorSpec = {
  /** stable name, used for the texture seed */
  name: string;
  palette: Palette;
  at: Vec3;
  /** radians, 0 looks down +z */
  rotY?: number;
  pose?: Pose;
  expression?: Expression;
  /** where the head looks, relative to the body */
  headYaw?: number;
  headPitch?: number;
  scale?: number;
  hair?: 'short' | 'curly' | 'buzz' | 'long' | 'bald';
  /** extra blocky accessory, drawn in the actor's accent colour */
  accessory?: 'cap' | 'hood' | 'glasses' | 'scarf' | null;
  /**
   * A shadow caster: the actor is invisible in the picture and only its shadow
   * lands on the scene. This is how "whatever is outside" is shown.
   */
  shadowOnly?: boolean;
  /** seconds of offset for the idle animation, so two actors do not breathe in sync */
  phase?: number;
};

export type Shot = {
  /** frames this shot holds for; the last shot of a scene runs to the end */
  frames?: number;
  fov?: number;
  from: Vec3;
  to?: Vec3;
  look: Vec3;
  lookTo?: Vec3;
  /** camera shake amplitude in world units, for handheld tension */
  shake?: number;
  /** roll in radians, applied at the end of the shot */
  roll?: number;
  /** focus distance handed to the depth of field pass */
  focus?: number;
  ease?: 'linear' | 'in' | 'out' | 'inout';
};

export type Word = {w: string; t: number; d: number};

export type CaptionSpec = {
  /** words shown on screen at once */
  chunk?: number;
  /** 'word' highlights the word being spoken, 'line' highlights the whole chunk */
  mode?: 'word' | 'line';
  /** vertical position as a fraction of the frame height (0 top, 1 bottom) */
  y?: number;
  size?: number;
};

export type SceneSpec = {
  id: string;
  env: EnvName;
  mood: Mood;
  /** staging for the environment: doorOpen, clock time, whether the porch light is on, ... */
  state?: Record<string, number | string | boolean>;
  shots: Shot[];
  actors: ActorSpec[];
  caption?: CaptionSpec;
  /** narration line, Egyptian Arabic; kept here so the TTS script and the captions share one source */
  line?: string;
  /** extra overlay copy, e.g. the outro card */
  card?: {text: string; sub?: string; at?: number};
  /** music mood for the bed under this scene */
  music?: 'horror' | 'calm' | 'tense' | 'none';
};

export type StorySpec = {
  id: string;
  title: string;
  fps: number;
  width: number;
  height: number;
  /** relative to public/, one mp3 per scene, named <sceneId>.mp3 */
  audioDir: string;
  scenes: SceneSpec[];
  /** sound effects placed on the finished timeline, in seconds from the story start */
  sfx?: {at: number; type: 'knock' | 'creak' | 'thud'; gain?: number}[];
};

/** What scripts/tts.py writes for each scene. */
export type SceneTiming = {
  /** seconds */
  duration: number;
  /** seconds of speech, used to place the caption */
  speechStart: number;
  speechEnd: number;
  words: Word[];
};
export type StoryTiming = Record<string, SceneTiming>;
