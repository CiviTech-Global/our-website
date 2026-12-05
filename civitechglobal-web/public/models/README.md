# 3D models

- `src/rayan_logo_3d.src.glb` — original Blender export (2.2 MB, untouched source).
- `rayan_logo_3d.glb` — optimized build artifact (~345 KB). Regenerate with:

  ```
  npm run optimize:model
  ```

  The script runs `gltf-transform optimize` (weld, simplify, prune, meshopt
  compression, WebP texture compression) from the source file above.

## Loading note (milestone M1)

The optimized GLB uses `EXT_meshopt_compression`. `GLTFLoader` must be given a
meshopt decoder before `load()`:

```ts
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

gltfLoader.setMeshoptDecoder(MeshoptDecoder);
```
