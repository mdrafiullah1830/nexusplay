# Wolverine V4 Pro 3D experience

Status: in progress. Branch: `codex/wolverine-v4-3d-experience`.

## Phase 0 — environment (complete)

- Existing architecture: Vite 6, TypeScript, Sass, multi-page frontend; .NET backend. Product commerce is in `frontend/src/pages/product.ts` and must remain intact.
- Working tree already contained extensive unrelated changes at start; preserve them and stage only files from this effort.
- Apple Silicon (`arm64`); Python 3.14.8, Node 24.16.0, npm 11.13.0, Git 2.56.0. `frontend/node_modules` exists.
- Blender CLI is absent; no Blender app found in `/Applications`. Safari and Firefox are installed. Chromium/Chrome CLI is absent. Browser automation availability remains to be checked.
- Existing `frontend/wolverine-v4-preview.html` is a photo/SVG scroll concept and does not meet the requested 3D standard.

## Phase 1 — research (in progress)

- Record only externally verified features and visible geometry from official Razer sources; distinguish approximate dimensions inferred from images from published measurements.
- Inspect The Watch's public visual behavior, without copying code or assets.
- Create `docs/3D-ASSET-MANIFEST.md` with source, rights, and verification status.
- Search for licensed Wolverine V4 Pro CAD. If none is usable, generate an original exterior model using Blender Python.

## Phase 2 — modeling (pending)

- Install or access an Apple Silicon Blender build, then run a deterministic background script to produce a `.blend`, component meshes and previews.
- Model only verified exterior and removable elements. Do not invent hidden internals; an exploded view may separate documented faceplate, caps, and rear buttons only.
- Compare front, rear, side, top, perspective, macro, and separated previews against official views; revise before export.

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

- Blender is not installed in the detected paths; investigate installation or existing executable before Phase 2.
- No licensed CAD, official physical dimensions, or teardown rights verified yet. The model's exact tolerances and hidden internals cannot be claimed.
- Browser test tooling and Chromium availability need confirmation.
- Existing unrelated working-tree edits require selective staging and commits.

## Commit log

- None yet. Each verified phase is committed separately; no deployment or push.
