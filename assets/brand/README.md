# Agentpost brand assets

[English](README.md) | [日本語](README.ja.md)

The supplied carrier-bird artwork is the Agentpost logo. The horizontal logo and standalone symbol share the same vector paths. The wordmark is lowercase `agentpost`.

## Choose an asset

| Use                         | File                                                      |
| --------------------------- | --------------------------------------------------------- |
| Light-background header     | `svg/logo.svg`                                            |
| Dark-background header      | `svg/logo-dark.svg`                                       |
| README mascot, wings folded | `mascot/perch.webp`                                       |
| Website mascot, wing raised | `mascot/soar.webp`                                        |
| Standalone bird             | `svg/symbol.svg`                                          |
| Browser tab                 | `favicon/favicon.svg` and `favicon/favicon.ico`           |
| Apple home screen           | `icons/apple-touch-icon.png`                              |
| Social preview              | `social/og-image-light.png` or `social/og-image-dark.png` |
| Asset overview              | `preview.html` or `preview.png`                           |

## 3D mascot

The project READMEs pair the blue bird with the light or dark wordmark. On the website the bird raises one wing in greeting. Both renders are transparent 1440 × 960 WebP images. Use the flat symbol for small icons.

Edit [perch.blend](mascot/perch.blend) or [soar.blend](mascot/soar.blend) in Blender 5.2. Each scene includes its camera, lighting and materials. The plush fibers appear in the final render. Run the matching command from the repository root to regenerate an image.

```sh
blender -b assets/brand/mascot/perch.blend --python-expr "import bpy; bpy.ops.render.render(write_still=True)"
blender -b assets/brand/mascot/soar.blend --python-expr "import bpy; bpy.ops.render.render(write_still=True)"
```

Run `mise run site:build` after updating `soar.webp`. It is the only mascot file included in the website build.

## Pixel art

| Wings folded                                                                                                                                                                                           | One wing raised                                                                                                                                                                       |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| <picture><source media="(prefers-reduced-motion: reduce)" srcset="mascot/pixel/perch@8x.png"><img src="mascot/pixel/perch-idle.webp" width="128" alt="Blue mail bird with its wings folded"></picture> | <picture><source media="(prefers-reduced-motion: reduce)" srcset="mascot/pixel/soar@8x.png"><img src="mascot/pixel/soar-idle.webp" width="128" alt="Blue mail bird waving"></picture> |
| [64 × 64](mascot/pixel/perch.png) · [512 × 512](mascot/pixel/perch@8x.png)                                                                                                                             | [64 × 64](mascot/pixel/soar.png) · [512 × 512](mascot/pixel/soar@8x.png)                                                                                                              |

Both transparent PNGs share a palette and the same 64 × 64 grid. You can switch poses without moving the bird. For a crisp result on the web, display the smaller files at integer multiples of 64 pixels with `image-rendering: pixelated`.

The [folded-wing](mascot/pixel/perch-idle.webp) and [raised-wing](mascot/pixel/soar-idle.webp) animations are transparent 256 × 256 WebP files. Each 6.4-second loop shows the bird breathing and its scarf fluttering. The guides use a still PNG when the reader prefers reduced motion.

### In flight

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="mascot/pixel/airmail.png">
  <img src="mascot/pixel/airmail.webp" width="576" alt="The blue bird flaps its wings and glides over a seaside village with a striped lighthouse.">
</picture>

The [forwarding guide](../../docs/forwarding.md) uses the bird with a transparent background. Both flight animations loop every 4.8 seconds.

- Bird only — [Animated WebP, 384 × 320](mascot/pixel/fly.webp) · [PNG, 96 × 80](mascot/pixel/fly.png) · [PNG, 384 × 320](mascot/pixel/fly@4x.png)
- Seaside scene — [Animated WebP, 576 × 324](mascot/pixel/airmail.webp) · [PNG, 576 × 324](mascot/pixel/airmail.png)

## SVG and PNG

SVGs contain outlined vector paths, without embedded images or font dependencies. Use them when scaling or recoloring. `logo-dark.svg` uses a blue bird and white lettering. Black and white variants have transparent face/wing cutouts; the color variants keep those areas white. Wordmark-only SVGs are also included.

Horizontal PNGs are 1600 pixels wide, with 3200-pixel `@2x` variants. Bird symbols are available at 64, 128, 256, 512, and 1024 pixels. Favicons are 16, 32, and 48 pixels; the ICO contains all three sizes. Apple icons are 180 pixels, app icons are 192/512 pixels, and social previews are 1200 × 630 pixels.

## Display

Preserve the aspect ratio and built-in spacing. Use the standalone bird at small sizes. At 16 pixels, the silhouette and wing are the main recognizable details.

- Blue: `#315BFF`
- Lettering and eye: `#151A24`
- White: `#FFFFFF`
- Dark social-preview background: `#0F1420`

The repository READMEs choose light/dark SVGs with `<picture>`. The distributable skill carries its own icon copies under `skills/agentpost/assets/`, so an installed skill does not need the source checkout. npm README images use public repository URLs rather than package-relative asset paths.

For a website that serves this directory at `/brand/`, use:

```html
<img src="/brand/svg/logo.svg" alt="agentpost" width="280" style="height:auto" />
<link rel="icon" href="/brand/favicon/favicon.ico" sizes="any" />
<link rel="icon" href="/brand/favicon/favicon.svg" type="image/svg+xml" />
<link rel="apple-touch-icon" href="/brand/icons/apple-touch-icon.png" />
<meta property="og:image" content="https://YOUR_DOMAIN/brand/social/og-image-light.png" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
<meta name="twitter:card" content="summary_large_image" />
```

Choose the logo variant to match the site's theme. The optional `site.webmanifest` includes maskable icons with safe padding; adapt `start_url` and `display` for the host application. A manifest alone does not provide offline support.
