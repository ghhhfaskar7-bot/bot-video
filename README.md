# bot-video

فيديو رأسي (1080×1920) من ملف JSON واحد. الرندر بيحصل على GitHub Actions بـ Remotion،
يعني الموبايل مش بيشيل أي حمل ومش محتاج Chrome ولا `npm install` على Termux.

الطريق: البوت يكتب `scenes.json` → الـ workflow يرندره → الـ mp4 يرجعلك.

## الملفات

| ملف | وظيفته |
| --- | --- |
| `public/scenes.json` | المشاهد (المحتوى) — ده اللي البوت بيغيّره كل فيديو |
| `public/theme.json` | الستايل (ألوان، خط، حركة) — منفصل عشان تعيد استخدامه |
| `public/img/` | صور محلية للمشاهد |
| `public/audio/` | موسيقى أو تعليق محلي |
| `src/` | كود الـ Remotion (متلمسوش) |
| `.github/workflows/render.yml` | اللي بيرندر على GitHub |
| `scripts/render.mjs` | البوت بينادي عليه |
| `scripts/style-from-video.mjs` | ياخد الستايل من فيديو ريفرنس ويكتب `theme.json` |
| `scripts/setup-repo.mjs` | تجهيز الريبو أول مرة |
| `examples/` | أمثلة مشاهد وثيم وسنيبت للأمر |

## التجهيز — مرة واحدة بس

**١) فك الضغط:**
```
unzip bot-video.zip -d ~/bot-video && cd ~/bot-video
```

**٢) اعمل توكن:** GitHub → Settings → Developer settings → Personal access tokens →
Tokens (classic) → Generate new token → علّم **repo** و **workflow** → انسخه.

```
export GITHUB_TOKEN=ghp_xxxxxxxx
```

**٣) اعمل الريبو وارفع الملفات:**
```
node scripts/setup-repo.mjs --repo bot-video
```
في الآخر هيطبعلك:
```
export GITHUB_REPO="user/bot-video"
```
حطه في `~/.bashrc` عشان يفضل موجود.

> خلي الريبو **public**: الدقايق على الريبو العام مجانية بلا حد. لو خليته private عندك
> 2000 دقيقة شهريًا (الفيديو الواحد بياخد ١–٣ دقايق، فمفيش مشكلة برضه).

## كل فيديو — أمر واحد

```
node scripts/render.mjs --scenes scenes.json --out video.mp4
```

بيطبعلك مسار الملف في الآخر. لو حصل خطأ بيقولك الخطوة اللي فشلت ولينك الـ run على GitHub.
لو عندك ثيم منفصل: `--theme theme.json`.

## شكل `scenes.json`

```json
{
  "title": "اسم الفيديو",
  "width": 1080,
  "height": 1920,
  "fps": 30,
  "audio": {"src": "https://example.com/music.mp3", "volume": 0.3, "loop": true},
  "scenes": [
    {"type": "title",   "kicker": "سطر صغير", "heading": "العنوان الكبير", "text": "سطر تحته", "duration": 3.5},
    {"type": "bullets", "heading": "عنوان", "items": ["نقطة", "نقطة", "نقطة"], "duration": 5},
    {"type": "image",   "src": "img/studio.png", "caption": "تعليق", "duration": 4},
    {"type": "quote",   "text": "اقتباس كبير", "author": "مين قاله", "duration": 3.5},
    {"type": "text",    "heading": "عنوان", "text": "فقرة", "duration": 4},
    {"type": "cta",     "heading": "آخر حاجة", "text": "سطر", "button": "/فيديو", "duration": 3}
  ]
}
```

الأنواع الستة وبس: `title` · `bullets` · `image` · `quote` · `text` · `cta`.
`duration` بالثواني (لو سبتها في قيمة افتراضية). `src` للصور والصوت: لينك `https://`
أو اسم ملف جوه `public/`. النص العربي بيترندر من اليمين لليسار بخط Cairo.

## `theme.json`

الألوان والخط والحركة. تقدر تغيّر: `colors` (bg, bg2, fg, muted, accent, accent2)،
`font` (الوزن، `rtl`)، `motion` (slide-up / fade / scale، السرعة، `stagger`)،
`layout` (padding، titleSize، bodySize)، `transition` (fade / slide / none)، `vignette`،
`showProgress`. شوف `examples/theme.example.json`.

## الستايل من فيديو ريفرنس

```
node scripts/style-from-video.mjs --video ref.mp4 --out theme.json
node scripts/render.mjs --scenes scenes.json --theme theme.json --out video.mp4
```

الأول بيقيس من الفيديو نفسه: الألوان (k-means على ٩ فريمات حقيقية)، عدد القطعات في الدقيقة،
طول المشهد المتوسط، الإضاءة. وبيحطها في `theme.json` بنفس الشكل اللي الرندر بيفهمه، ومعاها
`pacing.defaultSceneSeconds` اللي بيتطبق على أي مشهد من غير `duration`.

لو حطيت `GEMINI_API_KEY` في البيئة، بيسأل Gemini مرة واحدة على الفريمات يوصف اللي البكسلات
مش بتقوله: شكل الخط، كثافة النص، طاقة الحركة، المزاج، ونوع الانتقال. لو مفيش مفتاح أو الطلب
فشل، بيكمل بالمقاسات بس وبيكتبلك في الآخر إن الـ vision اتخطى.

محتاج `ffmpeg` على الموبايل (‏`pkg install ffmpeg`)، ومن غير أي مكتبة تانية.

اللي مش بيتنقل: الخط نفسه، واللاي أوت، وأي مونتاج (‏b-roll، سبليت سكرين، مؤثرات صوت).
اللي بيتنقل: الألوان، المزاج، والإيقاع.

## من جوه البوت

```js
import {renderVideo} from './scripts/render.mjs';

const {file} = await renderVideo({
  scenes: {title: '...', scenes: [...]},   // أو مسار ملف
  theme: 'theme.json',                     // اختياري
  out: '/tmp/video.mp4',
});
```

الشكل الكامل في `examples/bot-command.js`.

## حاجات لازم تعرفها

- **وقت الرندر:** من دقيقة لـ ٣ على سيرفر GitHub (٤ أنوية).
- **الملف:** الـ artifact بيتحفظ ٧ أيام على GitHub، والنسخة عندك على الموبايل بعد التحميل.
- **التوكن** بيتحفظ على الموبايل في البيئة بس، وبيتحكم في الريبو ده لوحده.
- **الحد الحالي:** مونتاج بسيط (نص + صورة + حركة + صوت). مش بيقص من فيديو خارجي لحد ما
  نضيف ffmpeg في الـ workflow (الـ runner فيه ffmpeg جاهز أصلاً).
- **الستايل:** بيتنقل اللون والمزاج والإيقاع، مش الخط ولا اللاي أوت. لو الريفرنس مونتاج سريع
  بمقاطع، الناتج هيبقى بنفس الإحساس مش نفس الشكل.
