# SpamBeacon marketing style

Use [brand.css](brand.css) for the shared palette, type, and layouts. Apply these styles only to marketing artwork. Keep the extension, simulated mailboxes, and raw README captures in their own styles.

## Color

| Role | Color | Use |
| --- | --- | --- |
| Navy | `#112F3B` | Default background, from the extension header |
| White | `#FFFFFF` | Main headline on navy |
| Mist | `#B7CED6` | Supporting copy on navy |
| Mint | `#65E4BF` | Envelope color, one phrase or callout on navy |
| Orange | `#FF812A` | Keep the alert badge distinctive. Use sparingly for graphic details. |
| Teal | `#00695C` | Accent on light backgrounds |
| Ink | `#153440` | Text on light backgrounds |
| Paper | `#F5F7F8` | Alternate light background |
| Sage | `#A8C9C5` | Blank browser background used by Setup and SpamCop |

Preserve the original proportions and colors of the [extension icon](../../extension/128.png) and [vector logo](spambeacon.svg). Keep the badge circular. Spell the product name **SpamBeacon**. Use the extension’s system sans-serif stack with the Mac system font first. Render final assets on the same Mac for consistent line breaks.

## Layouts

| Asset | Canvas | Composition |
| --- | --- | --- |
| Store screenshot | 1280 × 800 | Full-bleed navy. Left-align a 64 px bold headline and optional 28 px medium supporting line. Place the actual UI on the right. |
| Video title | 1920 × 1080 | Center a 96 px bold headline and optional 40 px medium supporting line. Keep text inside the central 80% of the frame. |
| Small promo tile | 440 × 280 | One centered envelope and badge against navy. Keep it recognizable at half size. |
| Marquee tile | 1400 × 560 | Use the same icon as the focal point with a simple mint graphic. Keep both tiles free of UI and body copy. |
| README | Native high-resolution WebP | Clean review and settings windows, without headlines or overlays. Preserve the current side-by-side presentation. |

Use `sb-art sb-store` on the store canvas. Put the copy in one wrapper and the captured image in an adjacent `img.sb-window`. The grid uses 64 px side insets, 40 px vertical insets, and a 48 px gap. The background reaches all four square corners. Fit the whole window proportionally. For a detail view, crop to the relevant controls and preserve the surrounding context.

Use `sb-art sb-title-card` with one centered copy wrapper for video. Both layouts share `sb-headline`, `sb-copy`, and optional `sb-accent`. Add `sb-light` to switch to the light palette.

## Video openings and closings

Run `node demo/screenshots.mjs --opening` to render `tutorial-opening.png` and `store-opening.png` under `demo/screenshots/video/`. Both use the [title card template](../compositions/opening.html) and shared vector logo. The opening uses a 124 px wordmark and 68 px supporting line to keep the brand prominent. The template defaults to the tutorial. Append `#store` to preview the store version.

Keep the store tagline on one line with “Don’t just delete spam.” in white and “Report it.” in mint. The tutorial uses “Getting Started” in mint.

Run `node demo/screenshots.mjs --closing` to render `tutorial-closing.png` and `store-closing.png` in the same directory. Preview them with `#tutorial-closing` and `#store-closing` on the shared template. Both are 1920 × 1080.

## Chapter cards and overlays

Run `node demo/screenshots.mjs --chapters` from the project root to generate 20 PNGs at 1920 × 1080 under `demo/screenshots/video/`. Edit the [titles and scene order](../compositions/chapters.mjs) or the [shared layout](../compositions/chapters.html) and rerun the command.

- `tutorial/` contains 12 numbered chapter cards. Chapters 01, 03, and 12 include the information for those scenes. Use each once, without a separate title slide.
- `store/` contains the scene 03 title card and transparent overlays for scenes 04–10. Align each overlay with the full video frame.

## Promotional tiles

Run `node demo/screenshots.mjs --promo` from the project root to generate `small-tile.png` and `marquee-tile.png` under `demo/screenshots/promo/`. The `--store` run also includes both tiles.

The shared [tile template](../compositions/promo.html) uses the same 1024 × 1024 [vector logo](spambeacon.svg) for both sizes. Update this SVG to change both tiles. If the icon padding or proportions change, check the envelope alignment and badge clearance at both sizes.

## Editorial checks

- Lead with one concrete user action or benefit. Use sentence case and aim for two headline lines. Shorten copy before shrinking type.
- Keep annotations outside the captured UI. Never cover a control, consent disclosure, or status. Check store art at 640 × 400.
- Show the current extension with fictional mail and accounts. Exclude personal browser details, credentials, and live report identifiers.
- Distinguish capture from file import and SpamCop preparation from sending. Avoid promises of blocking or fewer messages.
