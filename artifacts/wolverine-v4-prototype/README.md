# Wolverine V4 Pro model study — not production ready

This is an original procedural exterior study generated with `tools/model_wolverine_v4.py`. It is intentionally outside `frontend/public` and is not used by the storefront.

- `wolverine-v4-pro.blend`: editable Blender 5.3 scene.
- `wolverine-v4-pro.glb`: 1.7 MB real-time export with named exterior components.
- `previews/`: front, rear, side, top, perspective, macro, and documented exterior separation renders.

The official Razer photos and guide were used as visual references only and are not included. The current model fails the production visual gate, especially at the rear, side, and beneath the removed faceplate. See `docs/3D-EXPERIENCE-PLAN.md` for unresolved work.

Rebuild with Apple Silicon Blender 5.3:

```sh
blender -b --factory-startup -t 6 --python tools/model_wolverine_v4.py -- --output artifacts/wolverine-v4-prototype
```
