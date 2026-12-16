# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Local Pokémon GO / Wayfarer players (Wayfarer is run by Scopely) in Sungai Petani, Malaysia, who want to nominate new real-world locations (PokéStops) and get them accepted on merit. They use it in three situations:
- **On the spot:** standing at the object, phone in one hand, often outdoors in bright sun.
- **At home later:** working from photos they already took.
- **During community meetups:** helping each other at the Riverfront meetup spot.

Their job: find out whether an object is likely eligible, fix what's weak (photo, missing info), and come away with an honest title, description and supporting information they can paste into Wayfarer.

## Product Purpose
A free photo-checker and nomination writer. It checks a photo plus five short answers against Wayfarer criteria, rates it Strong / Possible / Unlikely with reasons, gives retake tips and alternatives, and drafts the nomination text. Success means higher-quality nominations from the community, fewer avoidable rejections, and nobody being tempted toward vote coordination.

## Positioning
It improves nomination quality before submission instead of influencing reviews. It explicitly rejects review circles, never invents facts (only what is in the photo or the nominator's answers), and refuses to draft for hard-rejection cases.

## Operating Context
- Mostly phones (iPhone and Android), often on mobile data; some home Wi-Fi networks block `*.workers.dev`.
- Users copy each field into the Wayfarer submission form.
- AI analysis takes about 10–20 seconds (Gemini free tier, daily quota, 5 analyses per person per day).
- When quota is used up, the "Copy prompt" fallback sends users to their own AI app.

## Capabilities and Constraints
- Single page served by a Cloudflare Worker; static HTML/CSS/JS in `site/index.html`, API at `/analyze` (`src/worker.js`). No build step, no frameworks.
- Inputs: one photo (resized in-browser to 1024px JPEG, EXIF/GPS stripped); name on sign; three yes/no/not sure questions (public foot access, private residential, school/childcare); what they know; how reviewers can verify.
- Outputs: rating, hard-rejection flag and reason, 4–6 checks (pass/warn/fail with notes), issues, photo tips, alternatives, draft (title ≤50, description ≤250, supporting info ≤500 characters), remaining analyses today.
- Unlikely: draft hidden behind "Show draft anyway". Hard rejection: no draft.
- Languages: English, Bahasa Malaysia, Chinese (中文); the chosen language also sets the AI's output language.
- Free to run; must stay within Cloudflare and Gemini free tiers.

## Brand Commitments
Neutral: no community name, channel branding, or Scopely/Pokémon logos or trade dress. Must keep the community rule against coordinating votes visible. Must keep the privacy notice about photos being sent to Google Gemini.

## Evidence on Hand
No testimonials, usage numbers or acceptance-rate claims exist; do not fabricate any.

## Product Principles
1. Honest over persuasive: tell people when something won't pass, and why.
2. One-handed and outdoor-readable: it must work standing in the sun on a phone.
3. Teach, don't just answer: reasons and retake tips matter as much as the draft.
4. Never invent facts in nomination text.
5. Free and lightweight: fast on mobile data, no accounts.

## Accessibility & Inclusion
Trilingual (EN/BM/中文). High-contrast, large tap targets for outdoor one-handed use; readable at system text sizes.
