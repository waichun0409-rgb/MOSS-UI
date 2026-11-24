# Validation report — 2026-11-24

## Completed in this integration

| Check | Result |
|---|---|
| Three supplied ZIP CRC / SHA-256 / safe paths | PASS |
| Two upload batches (all four files) | Byte-identical |
| Upstream extraction and per-file byte equality | PASS — 20 files |
| Python AST / JavaScript ES-module syntax | PASS — 13 files |
| Node palette and gradient validation | PASS — 7 presets |
| Title TAG and group TAG validation/normalization | PASS — isolated pure functions |
| Layout routing with fake registry | PASS — 6 switch/method combinations and unrelated graph unchanged |
| Distinct frontend names and metadata keys | Confirmed from sources |
| Source heuristic scan for Windows user profiles, private key markers, and common token formats | No matches in the three original packages; not a full security audit |
| Source workflow JSON and appearance scope structure | Parsed; raw source intentionally excluded |

Run `python -B tools/verify_bundle.py` with Python and Node.js installed to reproduce the source and isolated checks. This command is not an install command, does not contact LM Studio, and does not queue an image generation.

## Not re-tested

- Real ComfyUI frontend startup, Vue and Classic combined rendering, interactions, zoom, save/reopen, and extension conflict behavior.
- Production ComfyUI Desktop with all installed third-party packages.
- LM Studio network and model inference; GPU image sampling; history IndexedDB in a real browser.
- General compatibility across future ComfyUI frontend versions; comprehensive security/third-party licensing audit.

The two appearance upstream README files record prior isolation testing by Codex, but that is not a new runtime test of this assembled bundle. Source files are unchanged to preserve the existing anchors. The package is an integration candidate, not production certification.

## Anchor 001 licensing release — 2026-11-25

Re-ran the complete static and isolated verification after adding licensing files and updating the manifest. All 20 original upstream files and 3 original ZIP archives remain unchanged. Full GPL v3 text is included at the repository and each component level. This is not a third-party rights clearance, public release approval, or new Desktop/GPU certification.
