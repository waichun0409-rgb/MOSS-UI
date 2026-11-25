# MOSS UI

**MOSS UI INTEGRATION · v0.2.0 · 2026-11-25**

MOSS UI collects independently installable ComfyUI extensions for node appearance, group appearance, Layout Review and Queue timing. Layout Review's generation features need compatible nodes, connections and an available model service.

## Components

| Package | Upstream version | Scope | Install folder |
|---|---|---|---|
| MOSS Node Appearance | 0.6.0 | OUTLOOK Anchor 001 | `ComfyUI-MOSS-Appearance` |
| MOSS Group Appearance | 0.4.0 | OUTLOOK Anchor 001 | `ComfyUI-MOSS-Group-Appearance` |
| MOSS Layout Review | 1.1.4 | Layout incremental release | `moss_layout_review` |
| [MOSS Wall Clock](packages/ComfyUI-MOSS-Wall-Clock/README.md) | 0.1.0 | Graph Engineering Queue timer | `ComfyUI-MOSS-Wall-Clock` |

The original three packages and rollback archives match the [Integration Anchor 001 baseline](https://github.com/waichun0409-rgb/MOSS-UI/tree/v0.1.0) byte for byte.

## Installation

1. Close ComfyUI completely. Back up workflows and any existing installation you plan to replace outside `custom_nodes`.
2. Copy the desired **individual folders** from `packages/` into your active ComfyUI `custom_nodes/` directory. You can install one or more. Do not copy the whole repository or `packages/` itself as a single custom node. Do not keep two versions of the same extension active.
3. For an existing combined RGB/MOSS clock installation, follow the [Wall Clock migration steps](packages/ComfyUI-MOSS-Wall-Clock/README.md) to prevent duplicate node registration.
4. Restart ComfyUI and refresh the frontend. Select a node or group to use its MOSS sidebar. Follow the upstream instructions when connecting Layout Review nodes. An existing workflow with `Graph Engineering/MOSS Wall Clock` opens with the same node type.

## Repository contents

- `packages/`: actual uncompressed, independently installable source packages.
- `archives/`: exact original upstream ZIP files for rollback; do not install these alongside the extracted packages.
- `design-system/`: historical Anchor 002 design guidelines, tokens, prompt templates and component patterns; documentation only, not runtime code.
- `docs/`: install/rollback instructions, workflow reference, license status and validation report.
- [Wall Clock validation](docs/WALL_CLOCK_VALIDATION.md) records the workflow and canvas checks for v0.2.0.
- `VERSION_MANIFEST.json`: provenance, versions, original archive hashes and source-file hashes.
- `SHA256SUMS.txt`: integrity hashes for all other files in this release.
- `tools/`: reproducible static checks and isolated logic smoke tests.
- `LICENSE` / `NOTICE.md`: full GPL v3 text and explicit project license scope; each component includes separate license files.

## Status and publication

MOSS UI original software and documentation are **GPL-3.0-only** to the extent of the contributors’ rights. See [`LICENSE`](LICENSE), [`NOTICE.md`](NOTICE.md) and [`docs/LICENSE_STATUS.md`](docs/LICENSE_STATUS.md) for the new package's dependency review and the historical Anchor 001 licensing record. The workflow reference records structural observations from a private workflow.

繁體中文安裝與回退：[`docs/INSTALLATION_zh-Hant.md`](docs/INSTALLATION_zh-Hant.md)。
