export type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends object ? DeepPartial<T[K]> : T[K];
};

export type SceneType = 'title' | 'bullets' | 'text' | 'image' | 'quote' | 'cta';

export type Scene = {
  type: SceneType;
  /** length of the scene in seconds (default depends on the type) */
  duration?: number;
  /** small label above the heading */
  kicker?: string;
  heading?: string;
  text?: string;
  items?: string[];
  /** image: https URL, data URI, or a file name inside public/ */
  src?: string;
  caption?: string;
  fit?: 'cover' | 'contain';
  zoom?: boolean;
  author?: string;
  button?: string;
  align?: 'left' | 'center';
};

export type Theme = {
  name: string;
  colors: {
    bg: string;
    bg2: string;
    fg: string;
    muted: string;
    accent: string;
    accent2: string;
  };
  font: {
    family: string;
    headingWeight: number;
    bodyWeight: number;
    uppercase: boolean;
    letterSpacing: number;
    rtl: boolean;
  };
  motion: {
    style: 'slide-up' | 'fade' | 'scale' | 'none';
    /** 1 = normal, 1.5 = faster */
    speed: number;
    /** seconds between staggered lines */
    stagger: number;
  };
  layout: {
    padding: number;
    align: 'left' | 'center';
    titleSize: number;
    bodySize: number;
    radius: number;
  };
  transition: 'fade' | 'dissolve' | 'slide' | 'none';
  vignette: number;
  showProgress: boolean;
  /** measured from a reference video by scripts/style-from-video.mjs */
  pacing?: {
    cutsPerMinute?: number;
    avgShotSeconds?: number;
    /** used for scenes that do not set their own duration */
    defaultSceneSeconds?: number;
  };
};

export type AudioTrack = {
  src: string;
  volume?: number;
  loop?: boolean;
  fadeIn?: number;
  fadeOut?: number;
};

export type VideoProps = {
  title?: string;
  width?: number;
  height?: number;
  fps?: number;
  theme?: DeepPartial<Theme>;
  audio?: AudioTrack | null;
  scenes: Scene[];
};
