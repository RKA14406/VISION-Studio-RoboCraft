# Approved 3D asset manifest

## Phase 2 runtime selection

The six templates extend the Phase 1 procedural geometry, furniture, displays, and robot model. All room accents, signage, charts, furniture, threshold strips, and preview outlines are built locally. The upstream reference asset bytes and licenses below are preserved. See the [Phase 2 inventory](PHASE_2.md) for each template's furnishings.

## Phase 1 runtime selection

The runtime builds original geometry for the two room shells, lounge, workstation, plants, port and VISION robot. Local canvas textures supply the signs, technical displays, drafting grid and lighting gradients. Seeded in-memory textures supply wood, fabric and stone grain. The asset references below stay available for future modeling. Their source bytes and notices are preserved.

| Asset | Phase 1 use | License and conversion |
| --- | --- | --- |
| Quaternius `animated-robot.glb` | Browser rig and furniture-fit probe | CC0 1.0, original published GLB preserved. The runtime uses the original VISION model instead. |
| Kenney Furniture and Prototype kits | Scale and layout reference inventory | CC0 1.0, original GLBs and palette remain in `assets/reference/`. |
| Room meshes, props, Pip, signage, screen graphics and generated textures | Runtime and authored in `src/scene/` | Original Phase 1 work. Generated locally with Three.js and Canvas 2D. No conversions or external downloads at runtime. |

See [Phase 1 handoff](PHASE_1.md) for the Quaternius playback results and the rationale for Pip's procedural model.

Inventory verified on 6 December 2026. These are local reference assets for Virtual Company Studio. The set contains **35 GLBs and one shared PNG**, totaling **688,694 bytes** before license files. Use the paths below relative to `assets/reference/`. Keep the selected models and original notices at these paths during development. Source, license and conversion requirements apply to every entry in the corresponding table.

| Provenance | Files kept | Model and texture bytes | Acquisition and conversion |
| --- | ---: | ---: | --- |
| [Kenney Furniture Kit 2.0](https://kenney.nl/assets/furniture-kit), CC0 1.0 | 25 GLBs | 229,948 | Publisher ZIP acquired and checked. Retained native GLB bytes. |
| [Kenney Prototype Kit 1.0](https://kenney.nl/assets/prototype-kit), CC0 1.0 | 9 GLBs + 1 PNG | 57,722 | Publisher ZIP acquired and checked. Retained native GLBs and required shared texture with its original relative path. |
| [Quaternius Animated Robot Pack](https://quaternius.com/packs/animatedrobot.html) via [Quaternius on Poly Pizza](https://poly.pizza/m/QCm7qe9uNJ), CC0 1.0 | 1 GLB | 401,024 | Acquired the published glTF 2.0 binary. Its existing FBX2glTF conversion was performed by the distributor. No local re-export. |

### Acquisition evidence

| Payload | Bytes | SHA-256 |
| --- | ---: | --- |
| Furniture Kit 2.0 publisher ZIP | 5,130,729 | `e67652d0932cee41683f74711c03d3e192a2af9979ef8e6b237711f5482d46b0` |
| Prototype Kit 1.0 publisher ZIP | 2,961,396 | `213b522fb12bcc9b9ac66c4f7581f7c74623293272212e40a70c39936ad3da95` |
| Quaternius robot GLB via Poly Pizza | 401,024 | `54f1a6999cca701cdc2f8fb67bcd9a283e1154cb80cac356f031bed7c2e74cbe` |

The publisher ZIPs were staged for inspection. The project keeps selected original entries and their [Furniture Kit notice](../assets/reference/kenney-furniture/License.txt) and [Prototype Kit notice](../assets/reference/kenney-prototype/License.txt). The robot GLB matches the asset in a separately published consumer repository byte for byte. That match corroborates the distributed GLB identity. The publisher's original FBX, Blend and raw notice bytes could not be retrieved from Drive due to its download quota. The publisher's original notice was accessible as a preview and is preserved as [License-preview.webp](../assets/reference/quaternius-robot/License-preview.webp). [Direct Poly Pizza GLB](https://static.poly.pizza/7d95dbce-8c73-489b-8298-f430b1f0dbdf.glb) · [Independent GLB copy](https://github.com/danvanderboom/Aetherium/blob/5763cd52114a9f8ec69285a2c289a97ef09726a4/samples/unity/Aphelion/Assets/ThirdParty/Quaternius/custodian-animated-robot.glb) · [Publisher's source folder](https://drive.google.com/drive/folders/18MU0RtRu9G6SU6uSZ_zMQFmVkRlB4zH5?usp=sharing) · [License decisions](LICENSES.md)

## Furniture Kit

| File under `kenney-furniture/` | Format | Bytes | Intended use |
| --- | --- | ---: | --- |
| `desk.glb` | GLB | 15,048 | Standard office workstation |
| `deskCorner.glb` | GLB | 17,984 | Engineering corner workstation |
| `chairDesk.glb` | GLB | 39,016 | Workstation seating |
| `chairModernCushion.glb` | GLB | 7,376 | Meeting and reception seating |
| `computerScreen.glb` | GLB | 6,404 | Desktop monitor |
| `computerKeyboard.glb` | GLB | 3,476 | Desk input prop |
| `computerMouse.glb` | GLB | 5,868 | Desk input prop |
| `laptop.glb` | GLB | 5,540 | Portable workstation |
| `pottedPlant.glb` | GLB | 7,576 | Lobby and room corners |
| `plantSmall1.glb` | GLB | 8,224 | Desk and shelf accent |
| `plantSmall3.glb` | GLB | 8,424 | Reception accent |
| `loungeSofa.glb` | GLB | 9,644 | Breakout couch |
| `loungeChair.glb` | GLB | 9,648 | Breakout seating |
| `tableCoffee.glb` | GLB | 8,256 | Lounge coffee table |
| `table.glb` | GLB | 8,196 | Conference table |
| `tableRound.glb` | GLB | 6,444 | Hub conversation table |
| `bookcaseOpenLow.glb` | GLB | 11,520 | Low storage divider |
| `cabinetBedDrawerTable.glb` | GLB | 12,200 | Side storage reference |
| `rugRectangle.glb` | GLB | 3,188 | Lounge zoning |
| `lampRoundFloor.glb` | GLB | 6,600 | Lounge fixture |
| `lampRoundTable.glb` | GLB | 6,604 | Desk fixture |
| `trashcan.glb` | GLB | 6,452 | Workstation accessory |
| `wallWindow.glb` | GLB | 10,744 | Diorama window reference |
| `doorwayOpen.glb` | GLB | 3,256 | Interior doorway reference |
| `floorFull.glb` | GLB | 2,260 | Interior floor tile reference |

## Prototype Kit

| File under `kenney-prototype/` | Format | Bytes | Intended use |
| --- | --- | ---: | --- |
| `Textures/colormap.png` | PNG | 8,706 | Shared palette texture for Prototype Kit models |
| `floor-square.glb` | GLB | 2,340 | Room grid and floor scale |
| `floor-thick.glb` | GLB | 2,852 | Modular slab |
| `floor-thick-corner-rounded.glb` | GLB | 3,500 | Rounded foundation |
| `wall-low.glb` | GLB | 2,860 | Cutaway wall |
| `wall-corner-low.glb` | GLB | 3,452 | Cutaway corner transition |
| `wall-doorway.glb` | GLB | 13,676 | Standard connection opening |
| `wall-doorway-wide.glb` | GLB | 13,696 | Hub portal opening |
| `wall-window-cutout-medium.glb` | GLB | 4,124 | Window opening |
| `indicator-special-arrow.glb` | GLB | 2,516 | Connector direction marker |

## Animated Robot

| File under `quaternius-robot/` | Format | Bytes | Intended use |
| --- | --- | ---: | --- |
| `animated-robot.glb` | GLB | 401,024 | Shared miniature robot rig |

## Robot rig and clips

`quaternius-robot/animated-robot.glb` has two skins and 14 named animations. The table shows sampler spans to the nearest millisecond. Every name carries the exact GLB prefix `RobotArmature|Robot_`. Keep the original names and bind activity states through a separate lookup. Use Idle and Walking as loop candidates. Treat Sitting and Standing as transition candidates and confirm their playback and target poses in the Phase 1 visual check.

| Clip suffix | Seconds | Studio use |
| --- | ---: | --- |
| Dance | 3.333 | Optional celebration |
| Death | 0.958 | Preserved source clip |
| Idle | 3.333 | Idle loop candidate |
| Jump | 0.708 | Preserved source clip |
| No | 1.667 | Optional gesture |
| Punch | 0.833 | Preserved source clip |
| Running | 0.958 | Preserved locomotion clip |
| Sitting | 0.417 | Sit transition candidate |
| Standing | 0.417 | Stand transition candidate |
| ThumbsUp | 1.583 | Optional completion gesture |
| Walking | 0.958 | Walking loop candidate |
| WalkJump | 0.833 | Preserved source clip |
| Wave | 1.833 | Optional greeting |
| Yes | 1.667 | Optional agreement gesture |

Use idle or a held seated pose for work and meetings until a suitable dedicated clip exists. The published model has no named typing clip. Keep procedural posing separate so authored clips remain available.

## Validation and runtime handling

Khronos glTF Validator reported zero errors across 35 GLBs. The 34 Kenney models also had zero warnings. The robot had four warnings across its two skinned meshes for non-root placement and local transforms. Verify bind pose, orientation, crossfades and independent clones under the target Three.js version before shipping. Clip equivalence to the creator's unavailable FBX and Blend sources remains unverified.

The nine Prototype Kit models resolve `Textures/colormap.png` relative to their model URLs. The other selected GLBs are self-contained. The original reference bytes are suitable for integration tests and measured import. If a runtime build needs a self-contained Prototype Kit GLB, create a derived copy that embeds the palette and keep its upstream counterpart. Plan asset normalization around consistent world units, mesh pivots, neutral material variants, and explicit floor and seat offsets. Validate any derived model's visuals and animation before replacing a runtime copy. [Khronos glTF Validator](https://github.com/KhronosGroup/glTF-Validator)

