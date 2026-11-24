# MOSS UI

**MOSS UI INTEGRATION Anchor 001 · v0.1.0 · 2026-11-25**

MOSS UI is a collection of independently installable ComfyUI extensions: node appearance, group appearance, and MOSS Layout Review. A specific image-generation workflow is not required to install the extensions. Layout Review's generation features still need compatible nodes, connections and an available model service.

## Components

| Package | Upstream version | Scope | Install folder |
|---|---|---|---|
| MOSS Node Appearance | 0.6.0 | OUTLOOK Anchor 001 | `ComfyUI-MOSS-Appearance` |
| MOSS Group Appearance | 0.4.0 | OUTLOOK Anchor 001 | `ComfyUI-MOSS-Group-Appearance` |
| MOSS Layout Review | 1.1.4 | Layout incremental release | `moss_layout_review` |

The integration version is only the bundle version. All original upstream files are byte-for-byte copies; newly added licensing files are separate; no runtime behavior, node classes, extension names, stored settings or routes were changed.

## Installation

1. Close ComfyUI completely. Back up workflows and any existing installations of these three folders outside `custom_nodes`.
2. Copy the desired **individual folders** from `packages/` into your active ComfyUI `custom_nodes/` directory. You can install one or more. Do not copy the whole repository or `packages/` itself as a single custom node. Do not keep two versions of the same extension active.
3. Restart ComfyUI and refresh the frontend. Select a node or group and use the corresponding MOSS sidebar. For Layout Review, connect its four custom node classes as needed for your workflow; read the upstream instructions and integration notes first.
4. Test on a duplicate workflow; save and reopen it in both Vue and Classic before moving to production.

## Repository contents

- `packages/`: actual uncompressed, independently installable source packages.
- `archives/`: exact original upstream ZIP files for rollback; do not install these alongside the extracted packages.
- `design-system/`: historical Anchor 002 design guidelines, tokens, prompt templates and component patterns; documentation only, not runtime code.
- `docs/`: install/rollback instructions, workflow reference, license status and validation report.
- `VERSION_MANIFEST.json`: provenance, versions, original archive hashes and source-file hashes.
- `SHA256SUMS.txt`: integrity hashes for all other files in this release.
- `tools/`: reproducible static checks and isolated logic smoke tests.
- `LICENSE` / `NOTICE.md`: full GPL v3 text and explicit project license scope; each component includes separate license files.

## Status and publication

Private-repository release candidate. MOSS UI original software and original documentation: **GPL-3.0-only**, to the extent of the contributors’ rights. See [`LICENSE`](LICENSE), [`NOTICE.md`](NOTICE.md) and [`docs/LICENSE_STATUS.md`](docs/LICENSE_STATUS.md) for scope, historical archives and unresolved third-party provenance. No private workflow is distributed; only structural observations are recorded. Real Desktop and full joint frontend execution remain unverified.

繁體中文安裝與回退：[`docs/INSTALLATION_zh-Hant.md`](docs/INSTALLATION_zh-Hant.md)。
