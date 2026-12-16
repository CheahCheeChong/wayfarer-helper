# Wayfarer Nomination Helper

A free web tool for our local Pokémon GO community. Upload a photo of a possible PokéStop, answer five quick questions, and get:

- A Wayfarer criteria checklist rated **Strong / Possible / Unlikely**
- What's wrong or missing, photo retake tips and better alternatives
- An honest draft **title, description and supporting info** (never invented facts)
- A **Copy prompt** fallback for your own Gemini / ChatGPT / Claude app
- English, Bahasa Malaysia and 中文
- **Library (version 2):** save your checked nominations, mark them Accepted or Rejected once Wayfarer decides, and learn from everyone's results. Search by title, rejection reason or trainer name.
- **No login:** post anonymously or under your trainer name (made unique by your trainer code, which is never shown)

> **Community rule:** this tool only helps write better nominations. Review every nomination honestly and never coordinate votes. Review circles get Wayfarer *and* game accounts banned. (Wayfarer and Pokémon GO are run by Scopely.)
>
> That's why the Library only shows nominations **after** Wayfarer has decided. Saved nominations stay private while they're in voting, so the Library can't be used to find and approve each other's nominations.

Runs for **RM0** on Cloudflare Workers (free plan) + the Google Gemini API free tier.

**Live site:** https://wayfarer-helper.cheahcheechong.workers.dev/

```
site/index.html   the website
src/worker.js     the API: checks the photo with Gemini, keeps the key secret
src/library.js    the Library: trainers, saved nominations, search, photos (Cloudflare D1)
wrangler.toml     settings (model, daily limit) and storage (KV, D1)
```

---

## One-time setup (all doable on an iPhone in Safari)

### 1. Get a free Gemini API key
1. Open **aistudio.google.com** and sign in with Google.
2. Tap **Get API key → Create API key** and copy it. Keep it private.
3. Don't add billing. Without it, the key stays free and can't charge you.

### 2. Connect this repo to Cloudflare
1. Sign up free at **dash.cloudflare.com** (tip: use "Request desktop site" in Safari if menus are cramped).
2. Go to **Workers & Pages → Create → Import a repository**.
3. Connect your GitHub account, allow access to `wayfarer-helper`, and select it.
4. Leave the build settings as they are (deploy command `npx wrangler deploy`) and tap **Deploy**.

### 3. Add the secrets
Open the `wayfarer-helper` Worker → **Settings → Variables and Secrets → Add**, and add two values of type **Secret** (not Text):

| Name | Value |
|---|---|
| `GEMINI_API_KEY` | your key from step 1 |
| `ADMIN_KEY` | a long password you make up (12+ characters). It lets you delete any Library post. |

`keep_vars = true` in `wrangler.toml` keeps them from being removed on each deploy.

### 4. Storage (automatic)
The daily-limit store (KV) and the Library database (D1, named `wayfarer-helper-library`) are **created automatically** on the first deploy after this version. The database tables are created on first use. You'll see them under **Storage & Databases** in Cloudflare.

If a deploy fails with a permissions error about KV or D1, create them by hand: a KV namespace and a D1 database named `wayfarer-helper-library`. Then add `id = "..."` under `[[kv_namespaces]]` and `database_id = "..."` under `[[d1_databases]]` in `wrangler.toml`.

### 5. Test, then share
1. Open `https://wayfarer-helper.<your-subdomain>.workers.dev/`. The Worker is named `wayfarer-helper`, so there's no `-api` in the address.
2. `/health` should show `{"ok":true}`.
3. Try one real photo. This is the first real test of the Gemini key. "Something went wrong" usually means the `GEMINI_API_KEY` secret is missing or misspelled.
4. Save the result, open **Library → Mine**, mark it Accepted, and check that it shows under **All**. Delete it afterwards.
5. Unlock admin: tap the round **gear button (bottom right) → Admin sign-in**, enter your `ADMIN_KEY`. Library posts then show **Delete for everyone**.
6. Share the link with the group. `…/#library` opens straight to the Library, `…/#mine` to your own nominations.

---

## How the Library works
- **Save:** after a check, tap **Save to Mine**. It's private: only that phone can see it, under **Library → Mine**.
- **Decide:** when Wayfarer decides, open **Library → Mine** and tap **Accepted** or **Rejected** (optionally paste Wayfarer's reason). Only then does it appear in the **Library**. **Undo** makes it private again.
- **Identity, no login:** each phone keeps a random key; the server stores only a scrambled (hashed) copy. Registering a trainer name needs the 12-digit trainer code, which keeps names and codes unique and is never shown publicly. The **recovery code** signs the trainer name in on other phones or browsers (up to 10 at once). Every signed-in device sees the same nominations.
- **Settings (gear button, bottom right):** edit trainer name or code, get a new recovery code, see **Your devices** (sign out a lost phone or this browser), remove the name, and admin.
- **Lost recovery code and lost phone:** the admin opens Settings → Reset a trainer's recovery code, checks the trainer's in-game profile in person (name and last 4 digits of the trainer code), and hands over the new code. The trainer then uses Settings → "Use on another device". All their nominations come back. They can sign the lost phone out in **Your devices**.
- **Deleting:** owners can delete their own posts in **Library → Mine**. The admin can delete any post from the Library.
- **Reports:** anyone can tap **Report** on a public nomination. Each trainer name counts once, and anonymous reports count once per internet connection. After 3 reports it is hidden until the admin checks it in **Settings → Review public nominations** and taps **Keep** (or deletes it).
- **Sharing:** each nomination has a **Share** button. The link opens that nomination directly.
- **Limits:** 20 saves per phone per day. Photos are stored at about 1024px, plus a small thumbnail.

---

## Making changes
Edit any file on github.com or in the GitHub app and commit. Cloudflare redeploys within a minute or two. You can watch progress under the Worker's **Deployments** tab.

- **Wording / translations:** the `T` object in `site/index.html`
- **AI instructions and criteria:** `buildPrompt` in `src/worker.js`
- **Text limits** (50 / 250 / 500): `LIMITS` in `src/worker.js`
- **Model or daily limits:** `wrangler.toml`. `DAILY_LIMIT` is checks per phone per day (default 15). `IP_DAILY_LIMIT` is checks per internet connection per day (default 150), because many phones share one address on Malaysian mobile networks and venue Wi‑Fi.
- **Other limits** (`src/library.js`): 20 saves per phone and 40 per connection per day; 5 wrong admin keys per connection locks admin sign-in for an hour; 10 wrong recovery codes per connection locks signing in for an hour.
- **New recovery code** (by the trainer or the admin) signs out the trainer's other devices, in case the old code leaked.
- **Admin red dot:** the gear button shows a red dot when reports are waiting in Review posts.

Settings live in `wrangler.toml`, not the Cloudflare dashboard, because each deploy resets dashboard variables to the file. Secrets such as `GEMINI_API_KEY` are kept.

## Troubleshooting

| What you see | Why | Fix |
|---|---|---|
| "Refused to connect" / `ERR_CONNECTION_REFUSED` on Wi‑Fi, but it works on mobile data | That network or internet provider blocks `*.workers.dev` addresses | Try DNS `1.1.1.1` / `8.8.8.8` on the device or router. If that doesn't help, the provider is blocking it, so add a custom domain (below) |
| `{"error":"not_found"}` or "The API is running…" in Cloudflare's code editor | The dashboard code preview runs only the script, without the `site/` files | Normal. Open the live link instead |
| "Google's AI is busy" (`ai_busy`) | Gemini overloaded; the site already retried and tried the backup model | Wait a minute and try again |
| "Something went wrong" after uploading a photo | Missing or wrong `GEMINI_API_KEY`, or the model was renamed | Re-add the secret; change `GEMINI_MODEL` in `wrangler.toml` |
| "Free AI quota is used up" | Gemini free-tier daily limit reached | Wait for the reset, or use **Copy prompt** |

### Custom domain (recommended for the community)
Some home Wi‑Fi networks block `workers.dev`. Your own domain (roughly RM40–60 a year) avoids that and is easier to remember:
1. Buy or transfer a domain into Cloudflare (**Domain Registration**).
2. Open the Worker → **Settings → Domains & Routes → Add → Custom domain**, e.g. `wayfarer.yourdomain.com`.
3. The website and API share the same address. One small edit: in `site/index.html`, change the two `og:` links (`og:url`, `og:image`) to the new domain so WhatsApp link previews keep working.

## Good to know
- **Don't edit code in Cloudflare's online editor.** The next GitHub deploy overwrites it. Edit on GitHub instead.
- **Quota:** the Gemini free tier has a daily request limit, visible in AI Studio. It resets at midnight US Pacific time (3–4pm Malaysia time). When it runs out, users see a message and can use **Copy prompt**.
- **Privacy:** photos are resized in the browser, which strips GPS/EXIF. A photo is only stored if the user taps Save, and only becomes public after they mark Wayfarer's decision. Google may use free-tier inputs to improve its products, and the page tells users this.
- **If analyses start failing:** Google may have renamed the model. Change `GEMINI_MODEL` in `wrangler.toml` to a current Flash model listed in AI Studio.
