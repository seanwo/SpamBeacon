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

Use the [existing icon](../../extension/128.png) in its original proportions and colors. Keep the badge circular. Spell the product name **SpamBeacon**. Use the extension’s system sans-serif stack with the Mac system font first. Render final assets on the same Mac for consistent line breaks.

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

## Editorial checks

- Lead with one concrete user action or benefit. Use sentence case and aim for two headline lines. Shorten copy before shrinking type.
- Keep annotations outside the captured UI. Never cover a control, consent disclosure, or status. Check store art at 640 × 400.
- Show the current extension with fictional mail and accounts. Exclude personal browser details, credentials, and live report identifiers.
- Distinguish capture from file import and SpamCop preparation from sending. Avoid promises of blocking or fewer messages.
