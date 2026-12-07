import type {Theme} from './types';

export const DEFAULT_THEME: Theme = {
  name: 'midnight',
  colors: {
    bg: '#0B0B12',
    bg2: '#1A1533',
    fg: '#FFFFFF',
    muted: '#A0A5BA',
    accent: '#FFCC4D',
    accent2: '#6C5CE7',
  },
  font: {
    family: 'Cairo',
    headingWeight: 800,
    bodyWeight: 500,
    uppercase: false,
    letterSpacing: 0,
    rtl: true,
  },
  motion: {
    style: 'slide-up',
    speed: 1,
    stagger: 0.12,
  },
  layout: {
    padding: 96,
    align: 'left',
    titleSize: 104,
    bodySize: 54,
    radius: 28,
  },
  transition: 'fade',
  vignette: 0.45,
  showProgress: true,
};

export const DEFAULT_SCENE_SECONDS: Record<string, number> = {
  title: 3.5,
  bullets: 5,
  text: 4,
  image: 4,
  quote: 3.5,
  cta: 3,
};
