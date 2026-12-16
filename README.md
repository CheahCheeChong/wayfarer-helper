# Wayfarer Nomination Helper

A free web tool for our local Pokémon GO community. Upload a photo of a possible PokéStop, answer five quick questions, and get:

- A Wayfarer criteria checklist rated **Strong / Possible / Unlikely**
- What's wrong or missing, photo retake tips and better alternatives
- An honest draft **title, description and supporting info** (never invented facts)
- A **Copy prompt** fallback for your own Gemini / ChatGPT / Claude app
- English, Bahasa Malaysia and 中文

> **Community rule:** this tool only helps write better nominations. Review every nomination honestly and never coordinate votes. Review circles get Wayfarer *and* game accounts banned.

Runs for **RM0** on Cloudflare Workers (free plan) + the Google Gemini API free tier.

**Live site:** https://wayfarer-helper.cheahcheechong.workers.dev/

```
site/index.html   the website
src/worker.js     the API: checks the photo with Gemini, keeps the key secret
wrangler.toml     settings (model, daily limit, KV)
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

### 3. Add the API key
1. Open the new `wayfarer-helper` Worker → **Settings → Variables and Secrets → Add**.
2. Choose type **Secret**, name `GEMINI_API_KEY`, paste the key, and **Deploy**.
   Use type **Secret**, not **Text**. `keep_vars = true` in `wrangler.toml` keeps it from being removed on each deploy.

### 4. Turn on the daily limit (recommended)
1. In Cloudflare go to **Storage & Databases → KV → Create**, name it `wayfarer-rate-limit`, and copy its **ID**.
2. On GitHub open `wrangler.toml` → ✏️ edit. Paste the ID and remove the `#` from the three `kv_namespaces` lines. Commit.
3. Cloudflare redeploys by itself.

### 5. Test, then share
1. Open `https://wayfarer-helper.<your-subdomain>.workers.dev/`. The Worker is named `wayfarer-helper`, so there's no `-api` in the address.
2. `/health` should show `{"ok":true}`.
3. Try one real photo. This is the first real test of the Gemini key. "Something went wrong" usually means the `GEMINI_API_KEY` secret is missing or misspelled.
4. Share the link with the group.

---

## Making changes
Edit any file on github.com or in the GitHub app and commit. Cloudflare redeploys within a minute or two. You can watch progress under the Worker's **Deployments** tab.

- **Wording / translations:** the `T` object in `site/index.html`
- **AI instructions and criteria:** `buildPrompt` in `src/worker.js`
- **Text limits** (50 / 250 / 500): `LIMITS` in `src/worker.js`
- **Model or daily limit:** `wrangler.toml`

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
3. No code changes needed: the website and API share the same address.

## Good to know
- **Don't edit code in Cloudflare's online editor.** The next GitHub deploy overwrites it. Edit on GitHub instead.
- **Quota:** the Gemini free tier has a daily request limit, visible in AI Studio. It resets at midnight US Pacific time (3–4pm Malaysia time). When it runs out, users see a message and can use **Copy prompt**.
- **Privacy:** photos are resized in the browser, which strips GPS/EXIF, and nothing is stored. Google may use free-tier inputs to improve its products, and the page tells users this.
- **If analyses start failing:** Google may have renamed the model. Change `GEMINI_MODEL` in `wrangler.toml` to a current Flash model listed in AI Studio.
