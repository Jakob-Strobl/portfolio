# Cloudflare R2 + Image Transformations Setup

Images are stored in Cloudflare R2 and served through Image Transformations on `jstrobl.dev`.

## Architecture

- **R2 bucket** (`portfolio-images`) stores original high-res images
- **Custom domain** `images.jstrobl.dev` serves the bucket publicly
- **Image Transformations** on `jstrobl.dev` resizes on the fly via `/cdn-cgi/image/` URLs

## Variant Parameters

| Variant | Fit        | Width | Height | Quality |
| ------- | ---------- | ----- | ------ | ------- |
| thumb   | cover      | 640   | 640    | 70      |
| grid    | cover      | 1280  | 960    | 78      |
| full    | scale-down | 2560  | 2560   | 82      |

These are defined in `src/types/photo-resource.ts` as `IMAGE_VARIANTS`.

The `full` variant skips transforms entirely and serves the original from R2.

## Required Environment Variables

### Runtime (Cloudflare Pages)

- `VITE_PUBLIC_R2_IMAGES_DOMAIN` — R2 custom domain (default: `images.jstrobl.dev`)
- `VITE_PUBLIC_ZONE_DOMAIN` — zone that serves `/cdn-cgi/image/` transforms (default: `jstrobl.dev`)

## R2 object key structure

```
gallery/{collection}/{slug}.jpg
```

Example: `gallery/korea-seoul/seoul-alley.jpg`

## Testing images locally

Use `bun run dev` to test gallery images locally. The local server loads the original images from R2.
To test Image Transformations, make sure that a gallery image loads from `jstrobl.dev/cdn-cgi/image/` after deployment.
See the [deployment runbook](deployment.md) for the production workflow.
