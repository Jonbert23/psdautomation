# Reels studio (admin only)

More › Admin › Reels studio makes vertical videos of SHUZEE and posts them. Its settings are in Settings: Social accounts, Posting reels, New reels start with, Reel maker.

## Two ways to start

- **A template.** The reel opens on the gallery and opens the template.
- **A photo.** The reel starts a new project and turns the photo into the design. "Make the reel" is ready as soon as the photo is added and does all of it (`src/lib/reelPhoto.ts`), also when the editor is left. First it asks Claude (this computer's Claude Code sign-in) for the front, back, sleeve, and every text and logo; `src/lib/reelLettering.ts` then tightens the boxes and finds the Studio font with the same letter shapes. Then it uses the image generator once per marked piece. Its result is kept in the reel's folder (`art-*.png`), so making the video again never pays again; the recorder only gets that file.

## Design choices the reel makes itself

`shared/reelDesign.ts` and `src/lib/reelLettering.ts`:
- The font comes from the template's name and style (`FONT_STYLES`). There is no font question.
- Lettering that can't be read on its artwork gets a colour of the design that can (4.5:1, large numbers 3:1), with an outline on busy backgrounds. It is checked when the template opens and again after a colour change.
- A logo that would melt into the chest gets a thin line around it.
- Every reel starts with the two standard logos (`promo-reel/auto/logos`) until another one is picked.
- Every layout with a front, a back, a name and a number works. Long sleeve and raglan layouts bring their own 3D shirt.

## What a photo reel copies from the photo

- **Words.** The photo's own words are never used. Each line keeps its place, size, font, boldness and curve, with the team name, the line under it, or a short SHUZEE line in it. The editor shows the photo's words beside the new ones.
- **Font style.** Matched in three steps (`electron/reels/writer.ts`, `src/lib/reelLettering.ts`, `src/lib/fontMatch.ts`). Claude reads the lettering and names up to three fonts from the Studio's own list; a name the Studio doesn't have is dropped. The app measures the letters' shapes for more candidates. Then Claude looks at the photo's letters above the same words set in up to 12 fonts and gives its best three, which are counted together with the first reading. Small capitals, an outline, slant, narrow or spaced letters and boldness are measured and copied too.
- **What a font match can't do.** It is the closest of the Studio's fonts, not the photo's own font: swashes, letters made of double lines and hand-drawn shapes are not copied.
- **Logos.** Every logo in the photo gets one of the two logos in the same place and size: chest, back and sleeves (`shared/photoFit.ts`, `placeLogos`, `placeItem`). The standard logos take the kit's colours. A badge in the photo is drawn on a shield.
- **Stars, patch and collar** are kept; what the redraw left out is painted in (`src/lib/photoArt.ts`).
- **Place on the shirt.** Photo and panel don't have the same shape. `toPanel`/`fromPanel` hold the measured difference and work for all shirts.
- **Main colour (optional).** Picked before the reel is made it is kept in `photo.paint`; the kit's strongest colour is found once the design exists. The reel shows the change.

The editor's preview and the recording use the same code, so they match. Older photo reels: press "Find the texts again", then make the reel again. The saved design is used again, so this costs no image generation.

## How a reel is made

1. The page sends the brief and the complete template to `electron/reels/service.ts`, which queues it (one at a time).
2. The service writes a job folder in `<app data>/reels/<id>/` and starts `promo-reel/auto/make.mjs <folder>`.
3. The engine opens its own copy of the app in a hidden Chrome (sample data, never the real workspace), plays the steps and records them, speaks the lines (Kokoro, local), renders with Remotion (`AutoReel`), then sets the loudness and looks for black or silent moments.
4. `reel.mp4` and `cover.jpg` stay in the job folder. With "Tidy up" on, the recorded screens are deleted.

The format is the Gold Angle Rush reel: gallery, Studio with the live 3D window on top, the order full screen, print files, ending.

If a Studio button or label used by `auto/record.mjs` changes, the recorder stops with a message that names the step. Fix it there.

## Posting

`accounts.ts` signs in on each platform's own page and comes back to `http://localhost:53682/callback`. App secrets and tokens are encrypted with the system keychain in `reels/accounts.vault`; pages never receive them. `upload.ts` sends the video straight from this computer.

"Use my ShortReels setup" copies the developer apps and sign-ins from ShortReels Studio on the same Mac. macOS asks the owner first (keychain item "ShortReels Studio Safe Storage"); that app's file is only read. TikTok needs one Connect afterwards, because its renewal key can change at each use.

- YouTube: later posts are uploaded right away and YouTube publishes them. Google keeps uploads from unaudited projects private.
- Facebook and Instagram: Graph API v26.0. Instagram goes through the Facebook Page it is linked to. SHUZEE has to be open at the posting time.
- TikTok: goes to the account's inbox; the owner finishes the post on the phone.
- A post cut off by closing the app is marked failed and is not repeated by itself, so nothing goes out twice.

## Limits

- Making reels needs this repository's `promo-reel` folder, Node.js, Chrome and ffmpeg. A customer's installed app doesn't have them.
- Every `reels:*` call checks `templateAdmin()` in the main process, not only in the page.

## Hand-made job options

The app does not set these; they are for a `brief.json` written by hand. Normal reels are unchanged without them.

- `modelFile`: a shirt file (GLB) in the job folder to use in place of the app's own one for `model`.
- `photo.items[]`: `exact` (keep the measured box; logos fit inside it, text keeps its own colour), `file` (logo for that spot), `quick` (shorter scene), `arc` (arched text, one layer per letter, height as a share of the panel), `spacing`, `thick`, `edge` (outline colour with `thick`; without it the outline has the text colour), `slant` and `squeeze` (as in the text layer). `side` can also be `left` or `right` for the sleeves. `rotation` turns the text around the middle of its box. `stack: [first, last, height]` sets upright letters one under the other (middle of the first and last letter and the letter height, as shares of the panel's height).
- `photo.recolour` with `color: {from, to}`: shows the colour change after the design is applied.
- `collar`: collar colour.

Tests: `tests/reels.test.ts`. Engine check: `node promo-reel/auto/make.mjs --check`.
