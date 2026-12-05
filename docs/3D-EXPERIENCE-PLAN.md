# Wolverine V4 Pro 3D experience

Status: public 3D study deployed; production product experience remains under visual review. Branch: `codex/wolverine-v4-3d-experience`.

## Phase 0 — environment (complete)

- Existing architecture: Vite 6, TypeScript, Sass, multi-page frontend; .NET backend. Product commerce is in `frontend/src/pages/product.ts` and must remain intact.
- Working tree already contained extensive unrelated changes at start; preserve them and stage only files from this effort.
- Apple Silicon (`arm64`); Python 3.14.8, Node 24.16.0, npm 11.13.0, Git 2.56.0. `frontend/node_modules` exists.
- Blender CLI was initially absent; no Blender app found in `/Applications`. Safari and Firefox are installed. Chromium/Chrome CLI and local Playwright/Puppeteer packages are absent. The ChatGPT in-app browser was available for read-only reference inspection; local browser testing remains a Phase 7 task.
- Existing `frontend/wolverine-v4-preview.html` is a photo/SVG scroll concept and does not meet the requested 3D standard.

## Phase 1 — research (complete to available evidence)

- Recorded verified features and visible geometry from Razer's product page, newsroom, gallery, and master guide. A follow-up found approximate overall dimensions (156.7 × 105.7 × 65 mm) on Razer's Brazil technical specifications; no dimensioned drawing or detailed control measurements are published there.
- Inspected The Watch in the browser: centered reveal, scale and orbit/macro transitions, horizontal component separation, labels, and inspection affordance. No code or assets copied.
- Created `docs/3D-ASSET-MANIFEST.md` with source, rights, and verification status.
- Searched for licensed Wolverine V4 Pro CAD; none with verifiable rights was found. Proceed with an original Blender exterior model.

## Phase 2 — modeling (iterated prototype; visual gate failed)

- Ran official Apple Silicon Blender 5.3 from its locally cached disk image in background mode. `tools/model_wolverine_v4.py` reproducibly saved an editable `.blend`, a GLB, and seven preview views under `artifacts/wolverine-v4-prototype/`.
- The GLB structurally contains 138 independently named nodes and nine materials, and is 1.7 MB. Faceplate, thumbstick caps, and four rear buttons are separate named components. The faceplate has actual control openings.
- Inspected front, rear, side, perspective, macro, and exploded previews against official photography. The shell side profile, rear housing, trigger/bumper geometry, grip finish, and transparent under-faceplate layer remain materially inaccurate. The first GLB had no image textures because Blender's procedural noise did not export.
- A second background Blender run produced an editable `.blend`, a normal-map texture, desktop/mobile GLBs and all seven revised previews in `artifacts/wolverine-v4-revised/`. It adds contoured shell rings, molded underplate, rear grip panels and individually named rear buttons. The rear shading artifact was corrected. The shape and finish still differ substantially from official photography, especially the shell and trigger contours. This remains a **prototype**, not an approved production model.
- A third run in `artifacts/wolverine-v4-dimensioned/` adjusted the exterior envelope to Razer's approximate published dimensions without scaling circular controls. Blender measured 3.728 × 2.5307 × 1.5456 scene units, yielding width/length 0.6788 and height/length 0.4146 versus official ratios 0.6745 and 0.4148. The overall envelope is close, but local surface detail and component placements are still approximations.
- The dimensioned model now supplies the feature branch's desktop/mobile public GLBs and poster. Browser smoke testing loaded both assets without console errors; they measure 2,174,184 and 1,866,924 bytes. The seven previews remain in the editable artifact folder.
- Need a licensed production-quality CAD/mesh or dimensioned multi-view reference/physical scan to reach the requested photorealistic accuracy without inventing unseen geometry.

## Phase 3 — graphics (technical export verified; visual gate failed)

- Exported GLB desktop/mobile variants at 2,173,364 and 1,867,144 bytes. Desktop has 145 named nodes, 10 PBR materials and one original 256×256 micro-normal image; mobile removes small detail geometry and has 65 nodes.
- Added Three.js PMREM studio environment and controlled lights. In browser, the exported faceplate normal/UV combination rendered too bright; the scene now uses a calibrated PBR faceplate material. Meshopt/Draco compression is not yet necessary to meet the 5–10 MB target; texture/mesh fidelity is the binding constraint.

## Phase 4 — animation (implemented and browser checked; visual polish remains)

- Implemented one persistent Three.js scene with GSAP ScrollTrigger controlling reveal, full orbit, macro camera, magnetic faceplate, removable caps/rear buttons, and reassembly. Browser forward/reverse checks showed monotonic progress and correct active copy. A previous text crossfade overlap was removed.
- The exploded composition and exact alignment still need a higher fidelity source model and visual approval.

## Phase 5 — integration (code complete; live commerce verification pending)

- The product page conditionally loads the 3D section only for a Razer product named Wolverine V4 Pro. Existing product data remains the source for price, stock, cart and checkout; no commerce values were invented. The reusable `ProductScene` class and assets load on demand.
- No Wolverine V4 Pro record is present in the local seed catalog or the public production catalog API: `GET https://api.ctrlzonebd.com/api/products` returned 22 items on 2026-12-04, with no Wolverine entry. End-to-end commerce behavior for that SKU cannot yet be exercised. A local QA page mounts the experience without creating a fake catalog entry. Existing unrelated edits in `product.ts` were excluded from the feature commit. Do not create a saleable SKU until the store supplies its own price and stock state.

## Phase 6 — optimization (implemented; device targets unverified)

- Added a mobile geometry variant, lazy scene creation, pause outside the viewport, adaptive pixel ratio, pagehide disposal, reduced-motion and non-WebGL poster/editorial fallback. The current GLBs measure 2,174,184 desktop bytes and 1,866,924 mobile bytes. Vite's lazy Three.js chunk is about 754 KB uncompressed / 206 KB gzip.
- In-app browser measurements on the development server showed desktop scene-ready time of about 1.5–2.3 s and mobile about 1.0 s, with local/cached asset transfers. Observed frame intervals varied from 16.7 to 30.3 ms while the browser was in the background. One desktop pass measured 22.5 ms (~44 FPS); one mobile pass measured 16.7 ms (~60 FPS). A later desktop pass measured only ~1.0 ms CPU time for `renderer.render` but a 30.3 ms frame interval, so browser scheduling may dominate. Adaptive resolution now uses render CPU time rather than background frame cadence. These numbers are not a hardware-wide FPS guarantee or a GPU benchmark.
- GPU timing, cold network loading, and representative low-end mobile devices remain unverified.

## Phase 7 — verification (partial; visual accuracy gate failed)

- `npm run build` passes with a non-failing Vite chunk-size warning. The in-app browser loaded the desktop and mobile GLBs with no console errors. Reveal, detail, component separation and reverse-scroll checkpoints were visually inspected at 1280×720 and 390×844. Mobile clipping and text overlap found in the first pass were fixed and rechecked.
- Safari/WebKit, dedicated Chromium, production commerce data, reduced-motion emulation, screenshot artifact files and loading-time benchmark are still outstanding. A Safari check was attempted, then stopped when the user changed control of the app. Current imagery is visibly short of the requested photorealistic standard, so no production sign-off is claimed.

## Current blockers and decisions

- Blender was absent from installed applications; the official Apple Silicon image was mounted from Homebrew's local cache and its CLI was executed successfully.
- No licensed CAD, detailed dimensional drawing, or complete unobstructed rear/side/under-faceplate references were verified. Official approximate overall dimensions are now recorded, but they alone do not resolve the photorealistic accuracy gate.
- The dimensioned prototype is now available as a clearly labeled, noindex [public 3D study](https://ctrlzonebd.com/wolverine-v4-3d.html). Do not present it as an approved photorealistic product model or saleable listing.
- In-app browser testing was available. Safari/WebKit and a dedicated Chromium run are still unverified.
- Existing unrelated working-tree edits require selective staging and commits.

## Commit log

- Phase 0: `f895089` — environment audit and execution plan.
- Phase 1: `ee165fa` — verified references and asset rights.
- Phase 2: no verified-phase commit. `f9a4a6f` retains the explicitly nonproduction prototype for review and iteration.
- Phase 2 iteration: `55ab28e` — revised editable model, exports and seven previews; still WIP because visual gate failed.
- Phases 3–6 implementation checkpoint: `fa3951c` — WebGL scene, scroll timeline, conditional commerce integration, mobile assets and fallbacks; WIP because visual and live commerce gates remain open.
- Phase 2 dimensional calibration: `5226a35` — official overall dimensions, measured model envelope, rebuilt previews and GLBs; still WIP because local detail is approximate.

## Live release — 2026-12-04

- User authorized a live update. Prepared a clean worktree from production `main` to exclude unrelated local changes. Release commit `cde554e` contains only 11 scoped frontend files.
- PR [#10](https://github.com/mdrafiullah1830/nexusplay/pull/10) passed GitHub frontend and backend build/test jobs and was squash-merged as `aee08c8`.
- The [public study](https://ctrlzonebd.com/wolverine-v4-3d.html) and desktop GLB returned HTTP 200. Live browser loaded the 2,174,184-byte desktop asset and 1,866,924-byte mobile asset with no console errors. Forward progress reached 0.909, then reversed to 0 with the expected reassembly/reveal copy.
- The store still has no verified Wolverine V4 Pro price or stock record. The standalone page links to the existing catalog and states that product availability is pending; the product-page integration activates only when the real SKU is listed. Visual fidelity and device performance targets remain unapproved.

## Follow-up — 2026-12-06

- Rechecked official product sources and searched for a licensed Wolverine V4 Pro CAD/scan or detailed multi-view reference; no reusable asset with verified rights was found. The production catalog API again returned 22 products and no Wolverine SKU. Online prices from other retailers cannot establish CTRLZONEBD's price or stock.
- Fixed the first-frame poster overlap: render the loaded scene once before revealing the canvas, then hide the poster without an opacity fade. Paused the continuous render loop after 60 idle frames; scrolling, resize and visibility resume it.
- `npm run build` passed. In-app browser QA showed a clean first frame, no console errors, forward progress to 0.727 with component copy, and reverse progress to 0 with reveal copy.
- Safari testing was interrupted when app control changed. Dedicated Chromium, physical mobile FPS, reduced-motion emulation and production commerce tests remain open. The public 3D study must retain its prototype label; the photorealistic model gate remains unmet.
- PR [#11](https://github.com/mdrafiullah1830/nexusplay/pull/11) passed frontend and backend checks and was squash-merged to `main` as `3498448`. The live page returned HTTP 200 with the new asset hashes. Live in-app browser loaded `data-scene-status=ready`, showed poster opacity 0, advanced to reassembly, reversed to reveal/progress 0, and reported no console errors.

## Component-name follow-up — 2026-12-06

- Added scroll-synchronized names for the magnetic faceplate, both removable thumbstick caps, and rear buttons M3–M6. The annotation engine projects each named mesh to screen on desktop and uses a compact two-column index on mobile. Labels appear only while the corresponding components are separated and hide during reassembly.
- Turned the controller to its rear during the final component-inspection section so rear-button labels refer to visible parts. Matched all seven annotation names against both desktop and mobile GLB node lists. Front/rear labels and reverse scroll were inspected in the in-app browser at desktop and 390×844 mobile viewport; no console errors were reported.
- PR [#12](https://github.com/mdrafiullah1830/nexusplay/pull/12) passed the commerce build workflow and was squash-merged to `main` as `4d9929a`. The live page returned HTTP 200 with the new JS/CSS asset hashes. Live browser confirmed faceplate/cap labels at scroll progress 0.727, rear M3–M6 labels at 0.845, and no labels after reversing to progress 0; no console errors were reported.
