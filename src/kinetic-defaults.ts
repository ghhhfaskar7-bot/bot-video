import type {KineticProps} from './Kinetic';

const cards = [
  {
    heading: 'بتديك مفاتيح',
    highlight: 'مفاتيح',
    subtitle: 'لأقوى الموديلات الموجودة حاليًا',
    icon: 'key' as const,
    bg: 'cream',
    duration: 5.5,
  },
  {
    kicker: 'منصة',
    heading: 'فركز',
    subtitle: 'حرفيًا',
    bg: 'crimson',
    duration: 4,
  },
  {
    kicker: 'بوتك',
    heading: 'بيعمل فيديو كامل',
    highlight: 'فيديو',
    subtitle: 'من رسالة واحدة على تليجرام',
    bg: 'cream',
    accent: '#E23B2E',
    duration: 5.5,
  },
];

export const kineticVertical: KineticProps = {
  cards,
  accent: '#F0B429',
  width: 1080,
  height: 1920,
  fps: 30,
  showWaveform: true,
  grain: 0.09,
  rtl: true,
};

export const kineticLandscape: KineticProps = {
  ...kineticVertical,
  width: 1152,
  height: 720,
};
