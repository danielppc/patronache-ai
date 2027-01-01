# Blog cover art — style system

How the blog cover illustrations are made, so every new post stays on-brand.
All covers were generated with ChatGPT (image mode) and processed into
`/blog/img/cover-<slug>.jpg`.

## The locked style (do not change)

Every cover shares the same visual system — only the **subject** and the
**paper colour** change per post.

- **Rendering:** chunky rounded flat shapes with soft thick outlines;
  risograph / screen-print feel; visible paper grain + halftone shading;
  a bit of tonal depth (not flat).
- **Palette (fixed 5):** warm cream / tinted paper · cobalt blue `#2563eb` ·
  violet `#7c3aed` · ink navy · muted warm coral. No other colours.
- **Background accents:** one thin arc, one soft halftone circle, a soft
  rounded tile, a small triangle, and a light scatter of dots — spread
  **balanced across the whole frame, including the left**. Clean and minimal,
  never busy.
- **Composition:** single central subject, slightly right-of-centre,
  balanced by the background on the left.
- **Format:** landscape, 1200×630. **No text, letters or numbers in the image**
  (titles live in the page HTML, not the artwork).

## Paper tone — rotate so neighbours differ

`cream` → `powder-blue` → `peach` → `lavender` → repeat. Keep tones soft,
muted and desaturated.

## Master prompt (swap the two [bracketed] bits)

> Cover in the locked series style — chunky rounded flat shapes with soft thick
> outlines, risograph grain + halftone shading, palette (cobalt blue, violet,
> ink navy, coral), subtle geometric background accents (arc, circle, a soft
> tile, a triangle, dot scatters) spread BALANCED across the whole frame
> including the LEFT side, clean and minimal, NOT busy. Paper background colour:
> **[TONE]**. Subject, slightly right-of-center: **[SIMPLE SINGLE ICON]**.
> Landscape 1200x630, no text, letters or numbers.

**Consistency tip:** generate every cover in the *same* ChatGPT chat, right
after the robot (the anchor), so the model keeps the look. If one drifts
(wrong palette / too busy / text creeps in), regenerate just that one.

## Current posts → cover

| Post slug | Icon | Paper | File |
|---|---|---|---|
| ce-este-inteligenta-artificiala | friendly robot head | cream | cover-ce-este.jpg |
| cv-cu-chatgpt | CV document + avatar | powder-blue | cover-cv.jpg |
| imagini-cu-ai-gratuit | picture frame (mountain+sun) | peach | cover-imagini.jpg |
| cum-sa-folosesti-chatgpt | two chat bubbles | lavender | cover-chatgpt.jpg |
| chatgpt-vs-claude-vs-gemini | three overlapping tokens | cream | cover-comparatie.jpg |
| ai-pentru-manageri | briefcase | powder-blue | cover-manageri.jpg |
| email-profesional-cu-ai | envelope + sparkle | peach | cover-email.jpg |
| cum-scrii-prompturi-mai-bune | text input box + cursor | lavender | cover-prompturi.jpg |
| cele-mai-bune-instrumente-ai-gratuite | open toolbox with tools | cream | cover-instrumente.jpg |
| cele-mai-bune-cursuri-ai-gratuite | graduation cap (mortarboard) + tassel | powder-blue | cover-cursuri.jpg |
| prompturi-chatgpt-gata-de-copiat | copy icon (two overlapping rounded rectangles) + sparkle | peach | cover-prompturi-copiat.jpg |
| cum-se-schimba-munca-in-2027 | compass (circular dial + needle) | powder-blue | cover-munca-2027.jpg |
| nu-te-inlocuieste-ai | staircase going up with an arrow | peach | cover-inlocuieste.jpg |
| paradoxul-ai-2027 | fingerprint | lavender | cover-paradox.jpg |
| competente-ai-2027 | target / bullseye with an arrow in centre | cream | cover-competente.jpg |
| agenti-ai | small friendly robot holding a clipboard (ticked checklist) | peach | cover-agenti-ai.jpg |

## Processing a capture into the repo

Open the generated image in ChatGPT's viewer (cleaner + higher-res), capture
it, then:

```
sips -s format jpeg -s formatOptions 82 -Z 1200 <source.png> --out blog/img/cover-<slug>.jpg
```

## Wiring a new post's cover into the site

1. `blog/index.html` — add `<img class="post-thumb" src="/blog/img/cover-<slug>.jpg" ...>`
   as the first child of the post's `<a class="post">`.
2. Homepage `index.html` — if the post is in the `.blogprev-grid`, add an
   `<img class="blogprev-thumb" ...>`.
3. The post itself — `<img class="post-hero" ...>` as the first child of
   `<article>`, and point `og:image` / `twitter:image` / schema `image` at the
   cover URL (`https://invata-ai.com/blog/img/cover-<slug>.jpg`).

Note: on `.post-thumb` / `.blogprev-thumb` / `.post-hero`, set `height:auto` in
CSS so the `aspect-ratio: 1200/626` wins over the `height` HTML attribute.
