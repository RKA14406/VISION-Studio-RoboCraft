# License and provenance decisions

Phase 0 review on 6 December 2026. This document records the third-party permissions used for this preparation.

## Approved model assets

| Source | Verification evidence | Decision |
| --- | --- | --- |
| [Kenney Furniture Kit 2.0](https://kenney.nl/assets/furniture-kit) | Publisher page and original [pack license](../assets/reference/kenney-furniture/License.txt) specify CC0 1.0. | Selected office and lounge GLBs may be used commercially. Keep the archived notice with the reference files. |
| [Kenney Prototype Kit 1.0](https://kenney.nl/assets/prototype-kit) | Publisher page and original [pack license](../assets/reference/kenney-prototype/License.txt) specify CC0 1.0. | Selected module GLBs and their palette PNG may be used commercially. Keep the case-sensitive texture path beside the models and retain the notice. |
| [Quaternius Animated Robot Pack](https://quaternius.com/packs/animatedrobot.html) | Publisher page, [publisher's Drive license preview](https://drive.google.com/file/d/1Vagl3SNJn-RjpID6GU-O5TzD4qyUYLw1/view) and [Quaternius on Poly Pizza](https://poly.pizza/m/QCm7qe9uNJ) state CC0 1.0. | The downloaded GLB is approved for prototyping and commercial use under CC0. Keep the [preserved notice preview](../assets/reference/quaternius-robot/License-preview.webp) and the version provenance. Raw source and license downloads from Drive were quota-limited. |

CC0 1.0 permits copying, modification and commercial distribution without copyright attribution. Keep the creator names and original notices for provenance. CC0 does not grant trademark or patent rights. [CC0 1.0 deed](https://creativecommons.org/publicdomain/zero/1.0/) · [CC0 legal code](https://creativecommons.org/publicdomain/zero/1.0/legalcode)

## Reference code and demo content

| Reference | Verified status | Reuse treatment |
| --- | --- | --- |
| ai-office | MIT, copyright 2026 Gaurav Mishra. [Pinned license](https://github.com/Gaurav2693/ai-office/blob/028295a272d208f60c4452fcdd843a20729a9228/LICENSE) | Reuse an individually reviewed implementation only with the upstream copyright and MIT permission notice. |
| agent-office | No grant found in the tracked checkout or package manifest. The README credits an MIT upstream. [Pinned README](https://github.com/alfiiinur/agent-office/blob/be8282058452bde1dbfe871e6e7a3a34d35ee4a7/README.md#attribution) | Reference techniques only. Obtain permission or identify a separately licensed upstream before copying. |
| build-your-own-apartment | MIT code, copyright 2026 Louise de Sadeleer. Separate asset and vendor terms apply. [Pinned license](https://github.com/louisedesadeleer/build-your-own-apartment/blob/355d0edc1886b44a5cf08c5ee311252e7f22f5d5/LICENSE) · [Asset notices](https://github.com/louisedesadeleer/build-your-own-apartment/blob/355d0edc1886b44a5cf08c5ee311252e7f22f5d5/ASSET_LICENSE.md) | Eligible code can be used with its notices. Original geometry and animations have separate starter terms. Third-party art, labels, music and branding require their own grants. The bundled Caveat font has a SIL OFL notice and derived shadcn/ui files carry the upstream MIT notice. |
| CozyRoom-3D- | README states MIT, with no standalone license text or copyright notice. No verified model or music provenance. [Pinned README](https://github.com/Chebbi-Ghaith/CozyRoom-3D-/blob/38f9c45e29c3ab61ef617633ce3ae667327b3223/README.md#-license) | Reference techniques only for now. Confirm the scope and proper notice for any code reuse, and clear the rights to any individual asset before copying it. |
| hermes-virtual-office | MIT, copyright 2026 Hermes Virtual Office Contributors. [Pinned license](https://github.com/JuniorXcoder/hermes-virtual-office/blob/1d23350d7df734b551bea52167d02aeaf23158e2/LICENSE) | Preserve the upstream copyright and MIT permission notice with any approved, narrowly scoped code reuse. Leave the backend in the reference checkout. |

Phase 0 imported no application code or models from the five reference repositories. For any later excerpt, record the repository, revision, file path, changes and applicable notice before inclusion. Reference repository licenses and the selected asset licenses do not assign a license to Virtual Company Studio itself.

## Development tooling

The Game Studio and Build Web Apps manifests identify their selected skills as MIT-licensed. The pinned upstream tree did not include standalone license text covering those plugin directories. The selected instruction files are retained locally as development tooling with pinned source provenance. The curated Playwright skill has its own upstream license notice and was reused from the existing installation.

Sources. [Game Studio manifest](https://github.com/openai/plugins/blob/981b02c0c44058b595f3b4180002c3ae3c806d40/plugins/game-studio/.codex-plugin/plugin.json) · [Build Web Apps manifest](https://github.com/openai/plugins/blob/981b02c0c44058b595f3b4180002c3ae3c806d40/plugins/build-web-apps/.codex-plugin/plugin.json) · [Curated Playwright license](https://github.com/openai/skills/blob/49f948faa9258a0c61caceaf225e179651397431/skills/.curated/playwright/LICENSE.txt)
