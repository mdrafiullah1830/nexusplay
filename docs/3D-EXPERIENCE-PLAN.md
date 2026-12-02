# Wolverine V4 Pro 3D experience

Status: in progress. Branch: `codex/wolverine-v4-3d-experience`.

## Phase 0 — environment (complete)

- Existing architecture: Vite 6, TypeScript, Sass, multi-page frontend; .NET backend. Product commerce is in `frontend/src/pages/product.ts` and must remain intact.
- Working tree already contained extensive unrelated changes at start; preserve them and stage only files from this effort.
- Apple Silicon (`arm64`); Python 3.14.8, Node 24.16.0, npm 11.13.0, Git 2.56.0. `frontend/node_modules` exists.
- Blender CLI was initially absent; no Blender app found in `/Applications`. Safari and Firefox are installed. Chromium/Chrome CLI and local Playwright/Puppeteer packages are absent. The ChatGPT in-app browser was available for read-only reference inspection; local browser testing remains a Phase 7 task.
- Existing `frontend/wolverine-v4-preview.html` is a photo/SVG scroll concept and does not meet the requested 3D standard.

## Phase 1 — research (complete to available evidence)

- Recorded verified features and visible geometry from Razer's product page, newsroom, gallery, and master guide. Published precision dimensions were not found.
- Inspected The Watch in the browser: centered reveal, scale and orbit/macro transitions, horizontal component separation, labels, and inspection affordance. No code or assets copied.
- Created `docs/3D-ASSET-MANIFEST.md` with source, rights, and verification status.
- Searched for licensed Wolverine V4 Pro CAD; none with verifiable rights was found. Proceed with an original Blender exterior model.

## Phase 2 — modeling (prototype built; visual gate failed)

- Ran official Apple Silicon Blender 5.3 from its locally cached disk image in background mode. `tools/model_wolverine_v4.py` reproducibly saved an editable `.blend`, a GLB, and seven preview views under `artifacts/wolverine-v4-prototype/`.
- The GLB structurally contains 138 independently named nodes and nine materials, and is 1.7 MB. Faceplate, thumbstick caps, and four rear buttons are separate named components. The faceplate has actual control openings.
- Inspected front, rear, side, perspective, macro, and exploded previews against official photography. The shell side profile, rear housing, trigger/bumper geometry, grip finish, and transparent under-faceplate layer remain materially inaccurate. Current GLB has no image textures; procedural Blender noise did not export. This is **not** an approved production model and is not in `frontend/public`.
- Need a licensed production-quality CAD/mesh or a dimensioned multi-view reference/physical scan to reach the requested photorealistic accuracy without inventing unseen geometry. Continue detailed remodeling only after that asset gap is resolved.

## Phase 3 — graphics (pending)

- Export GLB desktop/mobile variants; inspect mesh names, materials, normals, and size.
- Use PBR materials and controlled environment lighting. Compress geometry and textures where quality permits.

## Phase 4 — animation (pending)

- Build one persistent scene with reversible scroll-bound camera and component transforms; no prerecorded primary presentation.
- Sequence reveal, orbit, macro details, documented separation, inspection, and reassembly with synchronized copy.

## Phase 5 — integration (pending)

- Attach the dedicated experience only to the verified Wolverine product page. Preserve price, stock, quantity, cart, checkout, navigation, SEO, and responsive commerce layout.
- Keep the scene controller reusable for future product assets and lazy-load on demand.

## Phase 6 — optimization (pending)

- Measure asset bytes, loading time, and FPS. Add adaptive pixel ratio, pause/dispose behavior, reduced-motion mode, and non-WebGL fallback.

## Phase 7 — verification (pending)

- Build, inspect browser screenshots at major scroll checkpoints, verify reverse scrolling and commerce behavior, and test desktop/mobile on available engines.
- Record actual measured FPS, size, and load time. Do not report target metrics as achieved without measurement.

## Current blockers and decisions

- Blender was absent from installed applications; the official Apple Silicon image was mounted from Homebrew's local cache and its CLI was executed successfully.
- No licensed CAD, official physical dimensions, or complete unobstructed rear/side/under-faceplate references were verified. This blocks the stated photorealistic accuracy gate for the original procedural model.
- The prototype GLB has no exported texture images and its rear/side/exploded previews are visibly below production quality. Do not integrate it as the primary experience.
- Browser test tooling and Chromium availability need confirmation.
- Existing unrelated working-tree edits require selective staging and commits.

## Commit log

- Phase 0: `f895089` — environment audit and execution plan.
- Phase 1: `ee165fa` — verified references and asset rights.
- Phase 2: no verified-phase commit. `f9a4a6f` retains the explicitly nonproduction prototype for review and iteration.
