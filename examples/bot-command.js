/**
 * Snippet for the Telegram bot. It is not wired into the bot here on purpose:
 * copy the handler into bots/telegram-bot/index.js and import the renderer.
 *
 *   import {renderVideo} from '../video/scripts/render.mjs';
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {renderVideo} from '../scripts/render.mjs';

/** the model turns the request into scenes; the 6 scene types are the only shapes it may use */
const scenesFromTopic = (topic) => ({
  title: topic,
  width: 1080,
  height: 1920,
  fps: 30,
  scenes: [
    {type: 'title', kicker: 'فيديو', heading: topic, text: 'من بوت تليجرام', duration: 3.5},
    {type: 'cta', heading: 'خلصنا', text: 'اكتب /فيديو تاني', button: '/فيديو', duration: 3},
  ],
});

export const handleVideoCommand = (bot) => {
  bot.onText(/^\/فيديو(?:@\w+)?\s*(.*)$/, async (msg, match) => {
    const chatId = msg.chat.id;
    const topic = (match[1] || '').trim() || 'فيديو تجريبي';

    await bot.sendMessage(chatId, '🏗 برندر الفيديو… بياخد من دقيقتين لخمسة.');

    try {
      const out = path.join(os.tmpdir(), `video-${Date.now()}.mp4`);
      const result = await renderVideo({
        scenes: scenesFromTopic(topic),
        out,
        repo: process.env.GITHUB_REPO,
        token: process.env.GITHUB_TOKEN,
      });
      await bot.sendVideo(chatId, fs.createReadStream(result.file), {}, {filename: 'video.mp4'});
      fs.unlink(result.file, () => {});
    } catch (error) {
      await bot.sendMessage(chatId, `❌ الرندر فشل: ${error.message}`);
    }
  });
};
