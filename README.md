# Salon Kit by Wisprart (PWA)

An installable, local-first salon poster editor from Wisprart. It includes 12 editable 4:5 posters with original illustration layers, fixed original paper colours, editable copy, and salon identity controls. “The Mane Edit” remains editable example-salon copy inside the templates.

## Included

- **12 editable posters and 253 editable text/price fields.** Salon names, taglines, prices, hours, offers, calls to action, and other copy remain editable.
- **Separate, adjustable image layers with a locked palette.** Original artwork and paper colours stay as designed. In **Layers**, choose **Artwork · movable** to move, scale, rotate, hide, or replace the illustration. Additional artwork and uploaded images stay on separate layers. On **Book Your Chair**, the booking QR is independently replaceable; select **QR code · replaceable** in **Layers** and use **Replace image…** without changing the illustration. Text and image layout remain editable; colour controls are intentionally omitted.
- **Working rotation controls.** Select any text or image layer, then use the Rotate slider, the 15° buttons, the reset button, or the on-canvas rotate handle.
- **Fixed original colours.** Colour-changing controls and theme presets have been removed so the artwork, poster surfaces, and text retain each design’s authored palette. Brand Guidelines now apply only salon name, tagline, and logo; text and image sizing/positioning remain editable.
- **Café-style gallery, category filters, search, editor sidebar, layer list, text/layer controls, image/logo tools, and poster navigation.** Text wraps within its editable box rather than being squashed; select a line to edit it, drag the top-left handle to move it, and use the lower-right handle or width/height fields to resize it.
- Watermark-free **1080 × 1350 PNG** export for one poster and a batch ZIP of all 12 PNGs.
- Local saving, bundled fonts, PWA install support, and offline caching for the app, fonts, separated artwork, original source backgrounds, and thumbnails. No account or remote service is used.

Book Your Chair’s current QR image scans to the sample phone number `tel:+919876543210`; replace it with the salon’s real QR before publishing. Brand Guidelines save on this device until you apply them to one poster or the full collection. Check salon details, contact information, and sample prices before publishing. Clearing site data removes local edits and uploads; export posters to keep a separate copy.

## Flat archive layout

All files in this ZIP are at the root; former asset folders are encoded as filename prefixes, and the app paths are adjusted for this flat layout.

## Run locally

Serve the folder over HTTP or HTTPS (service workers require an HTTP(S) origin):

```bash
python3 -m http.server 8000
```

Open `http://localhost:8000`.

## Publish with GitHub Pages

1. Upload the contents of this folder to the repository root.
2. In **Settings → Pages**, choose **Deploy from a branch** and the repository root.
3. Open the HTTPS site once while online so the service worker can cache the app and artwork.
4. Install from the browser menu. On iPhone/iPad, use Safari **Share → Add to Home Screen**.

The app uses relative paths and works under a repository subpath. Increment `CACHE_NAME` in `service-worker.js` for future releases.

## Bundled fonts

The source poster type is approximated with bundled **Bebas Neue**, **Oswald**, and **Instrument Serif** files under the SIL Open Font License (see `fonts-OFL-Bebas-Neue.txt`, `fonts-OFL-Oswald.txt`, and `fonts-OFL-Instrument-Serif.txt`). Café PWA fonts are retained for the shell and editor.
