# Surprise Countdown

A waiting-room style surprise page that deploys to Vercel or Netlify.

- **`/`** is for visitors: a 5-minute countdown on a white screen ("Please don't close this page, otherwise the countdown will reset"), then an animated "turn up your volume to 30–40%" screen, then an audio captcha, then **your photo full screen with your sound**.
- **`/baap`** is the admin panel: upload the photo and sound, change the countdown length and every text, preview the whole flow with a 10-second timer.

| Countdown | Volume check | Audio captcha | Admin |
| --- | --- | --- | --- |
| ![Countdown](docs/screenshots/1-countdown.jpg) | ![Volume](docs/screenshots/2-volume.jpg) | ![Captcha](docs/screenshots/3-captcha.jpg) | ![Admin](docs/screenshots/4-admin.jpg) |

## How the visitor flow works

1. **Countdown.** Starts when the page opens. Closing or reloading the page starts it over; locking the phone or switching tabs doesn't. The tab title shows the time left, the screen is kept awake where the browser allows it, and the browser asks "Leave site?" before closing. Rotating messages, milestone toasts (halfway, 1 minute, last 10 seconds) and tap ripples keep the wait fun.
2. **Volume screen.** An animated volume slider shows the 30–40% target. The "I'm ready" tap also unlocks audio on iPhone and Android.
3. **Audio captcha.** A voice says a random number from 1 to 10 (twice, after a soft chime). The number is never shown; visitors pick it from 3 options. **Replay** plays it again, **Retry** gives a new number, and a wrong answer shakes the card and plays a new number.
4. **Reveal.** Your photo fills the screen with a flash, your sound plays, and the page goes fullscreen where supported. Without a photo, visitors get a confetti "You made it!" screen; without a sound, a short chime plays.

### Animations adapt to the device

The site picks an animation tier per visitor:

| Tier | Who gets it | What changes |
| --- | --- | --- |
| `high` | 8 GB+ RAM and more than 4 CPU cores | Everything: blur transitions, particles, glow, ripples |
| `medium` | 4 GB RAM or 3–4 cores, Data Saver on, or repeated frame drops | Same motion without blur filters and with fewer particles |
| `low` | 2 GB RAM or less, 1–2 cores, software or no GPU, heavy frame drops, or "Reduce motion" turned on | Simple fades only, lighter timer loop |

It reads `navigator.deviceMemory`, `hardwareConcurrency`, the WebGL renderer and Data Saver, then keeps measuring the real frame rate and steps down if the device struggles. Browsers that hide their specs (Safari, Firefox) earn `high` by rendering smoothly. Add `?fx=high`, `?fx=medium` or `?fx=low` to the URL to force a tier while testing; the admin preview shows the detected tier and specs in its top-left badge.

## Deploy to Vercel

1. Push this folder to a GitHub repository, then in Vercel choose **Add New → Project** and import it. The Next.js preset is detected automatically.
2. Before or after the first deploy, open **Settings → Environment Variables** and add `ADMIN_PASSWORD` (12+ characters).
3. Open **Storage → Create → Blob**, set access to **Public**, and connect it to the project (Production and Preview). Vercel adds `BLOB_STORE_ID` and the other Blob variables for you. A private store won't work, because visitors' browsers load the photo and sound directly.
4. Redeploy (**Deployments → ⋯ → Redeploy**) so the new variables are picked up.
5. Go to `https://your-site.vercel.app/baap`, log in, upload the photo and sound, adjust the texts and press **Save changes**. Use **Preview** to run the whole flow with a 10-second countdown.

Changes go live on the next visit; nothing needs a redeploy.

## Deploy to Netlify

1. Push this folder to a GitHub repository. In Netlify choose **Add new project → Import an existing project**, pick GitHub and the repository. The build settings come from `netlify.toml`; leave them as they are.
2. Before deploying, open **Add environment variables** (or later **Project configuration → Environment variables**) and add `ADMIN_PASSWORD` (12+ characters).
3. Deploy. Storage needs no setup: the site uses Netlify Blobs automatically.
4. Go to `https://your-site.netlify.app/baap`, log in, upload the photo and sound, adjust the texts and press **Save changes**.

If you add or change `ADMIN_PASSWORD` after the first deploy, trigger a new deploy (**Deploys → Trigger deploy → Deploy project**) so it's picked up.

### Vercel and Netlify differences

| | Vercel | Netlify |
| --- | --- | --- |
| Storage setup | Create a **Public** Blob store and connect it | Nothing to do (Netlify Blobs) |
| How uploads travel | Browser → Vercel Blob directly | Browser → the site in 3 MB pieces → Netlify Blobs |
| Photo limit | 20 MB, larger photos are resized | 4 MB, larger photos are resized in the browser |
| Sound limit | 40 MB | 10 MB |

Netlify functions accept about 4.5 MB per request, which is why uploads are split into pieces there, and why the limits are smaller (photos and sounds are served through the site's own function).

## Environment variables

| Name | Required | Purpose |
| --- | --- | --- |
| `ADMIN_PASSWORD` | Yes | Password for `/baap`. Changing it logs out every session. |
| `SESSION_SECRET` | No | Extra secret mixed into the session cookie signature. |
| `BLOB_STORE_ID`, `BLOB_WEBHOOK_PUBLIC_KEY`, `BLOB_READ_WRITE_TOKEN` | Set by Vercel | Added when you connect a Blob store. Either OIDC (`BLOB_STORE_ID`) or a read-write token works. |
| `STORAGE_DRIVER` | No | Forces a storage: `blob` (Vercel Blob), `netlify` (Netlify Blobs) or `local` (files in `./.data`, for self-hosting or local testing). Normally detected automatically. |

## Local development

```bash
npm install
cp .env.example .env.local   # then set ADMIN_PASSWORD
npm run dev
```

Without Blob credentials, `npm run dev` saves settings and uploads in `./.data` (gitignored), so the admin panel works offline. To use your real Vercel Blob store locally, run `vercel link` and `vercel env pull`. To try the Netlify setup locally, run `npx netlify-cli serve`.

## How it's built

- Next.js 16 App Router with Cache Components. The public page is prerendered with the saved settings, so visitors get a static page from the CDN. Saving in the admin panel calls `updateTag`, which regenerates it on the next request.
- On Vercel, settings are a small JSON file in Vercel Blob. Every save writes a new immutable file, so a CDN can never serve old settings. Photos and sounds upload straight from the browser to Vercel Blob with presigned URLs. Replaced files are scheduled for deletion after a day, so visitors who are mid-countdown still get the old file.
- On Netlify, settings and files live in Netlify Blobs (store `surprise-countdown`). Uploads arrive in 3 MB pieces at `/api/media-upload`, and `/api/media/<file>` serves them back with byte-range support, which iPhones need for audio. Files that neither the current nor the previous settings use are deleted a day after upload. The build command can't read Netlify Blobs, so a small build plugin (`netlify/plugins/config-snapshot`) copies the saved settings into the build first; that way the prerendered page starts with them after every deploy.
- The admin session is an HMAC-signed, HttpOnly cookie that expires after 7 days. `/baap` is marked `noindex`, can't be framed, and every admin action re-checks the session on the server.
- Animations use [Motion](https://motion.dev). The captcha voice clips in `public/captcha` were generated with [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) (Apache-2.0); `scripts/generate-audio.py` regenerates them if you want another voice.

## Good to know

- The countdown runs in the visitor's browser. Someone who opens developer tools can find the photo and sound URLs or skip the timer; it's built for fun, not as a lock.
- Browsers can't read or change the system volume, so the volume screen is an instruction. The captcha is what confirms the visitor can hear sound.
- iPhone Safari doesn't allow fullscreen for web pages. The photo still covers the whole browser window.
- MP3 is the safest sound format: it plays on every phone. Keep files small (a few MB) so the reveal loads instantly on mobile data.
