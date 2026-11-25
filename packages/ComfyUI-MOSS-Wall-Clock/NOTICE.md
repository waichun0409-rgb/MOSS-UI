# MOSS Wall Clock source and license notice

Copyright (c) 2026 MOSS UI contributors, to the extent of their respective rights. Project maintainer: `waichun0409-rgb`. Original contributions are licensed under `GPL-3.0-only`. See [LICENSE](LICENSE).

The starting implementation was the local Graph Engineering `ComfyUI-RGB-WallClock` extension. Its MOSS stylesheet and queue observer were carried forward byte for byte. The MOSS entry point retains the existing node and widget identifiers and adapts the original clock display without importing or registering its RGB counterpart. The inspected local clock sources contained no separate license, vendor bundle, or third-party attribution headers.

The package uses the running ComfyUI server and the installed ComfyUI frontend (GPL v3), which exposes LiteGraph. ComfyUI supplies the aiohttp runtime. The tested aiohttp 3.13.3 distribution identifies its licenses as `Apache-2.0 AND MIT`, including its bundled llhttp component. The stylesheet references system fonts by name. This directory ships no font files, images, CDN resources, third-party JavaScript or Markdown renderer dependencies. Mermaid, marked and DOMPurify remain in the separate My Markdown extension.

Upstream references for the host dependencies: [ComfyUI license](https://github.com/Comfy-Org/ComfyUI/blob/master/LICENSE), [ComfyUI frontend license](https://github.com/Comfy-Org/ComfyUI_frontend/blob/main/LICENSE), [aiohttp license](https://github.com/aio-libs/aiohttp/blob/master/LICENSE.txt).
