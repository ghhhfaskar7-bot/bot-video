import type {VideoProps} from './types';

export const defaultProps: VideoProps = {
  title: 'demo',
  width: 1080,
  height: 1920,
  fps: 30,
  scenes: [
    {type: 'title', kicker: 'demo', heading: 'Bot video', text: 'scenes JSON -> mp4', duration: 3},
    {
      type: 'bullets',
      heading: 'How it works',
      items: ['The bot writes scenes.json', 'Remotion renders on GitHub', 'The mp4 comes back'],
      duration: 4,
    },
  ],
};
