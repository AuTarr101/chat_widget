# Custom Art & Font Assets (2x Retina Pipeline)

Drop exported `2x` PNG assets into this folder (`assets/`) and custom font files into `assets/fonts/`.

## Canvas & Export Spec
- **Master Canvas:** `900px × 1200px` (`2x` Retina), sRGB color profile, transparent PNG-24/32.
- **Target Broadcast Viewport:** `450px × 600px` (`1x` CSS pixels).

## Expected Filenames & Dimensions (`2x` Pixels)
| File | Dimensions (`2x`) | Purpose |
| --- | --- | --- |
| `bubble-default.png` | `800 × 240 px` | Non-followers (`.bubble--default`) |
| `bubble-follower.png` | `800 × 240 px` | Followers, mutuals, and Fan Club / Team Members (`.bubble--follower`) |
| `bubble-vip.png` | `800 × 240 px` | LIVE Subscribers and Top 3 Session Gifters (`.bubble--vip`) |
| `bubble-mod.png` | `800 × 240 px` | Channel Moderators (`.bubble--mod`) |
| `bubble-gift.png` | `800 × 240 px` | Gift alert card frame (`.bubble--gift`) |
| `nameplate.png` | `360 × 90 px` | Optional username tab pinned top-left |
| `charm-1.png` | `200 × 200 px` | Optional corner sticker (`52 × 52 px` @ 1x) |
| `badge-mod.png` | `128 × 128 px` | Moderator inline role badge (`18 × 18 px` @ 1x) |
| `badge-sub.png` | `128 × 128 px` | Subscriber inline role badge (`18 × 18 px` @ 1x) |
| `badge-gifter.png` | `128 × 128 px` | Top Gifter inline role badge (`18 × 18 px` @ 1x) |
