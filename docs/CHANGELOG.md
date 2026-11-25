# Changelog

## v0.2.0 — Wall Clock migration — 2026-11-25

- Add the independent MOSS Wall Clock v0.1.0 package for `Graph Engineering/MOSS Wall Clock`, including existing workflow node `#6118`.
- Keep the original RGB Wall Clock available alongside the extracted node and document the upgrade for a combined RGB/MOSS installation.
- Preserve Integration Anchor 001 at `v0.1.0`, the original archives and the three existing source packages.

## v0.1.0 — Integration Anchor 001 — 2026-11-25

- Establish the first unified release baseline without changing the three upstream component versions.
- Add GPL-3.0-only license text and explicit scope at repository and component levels; retain all original upstream bytes and archives.
- Document pending third-party provenance and private-repository release gate.
- Regenerate manifest and SHA-256 checks; re-run static verification.

## 0.1.0-integration — 2026-11-24

- Complete three-component source assembly from user-provided original ZIPs, replacing earlier incomplete staging packages.
- Preserve OUTLOOK 001 node v0.6.0 and group v0.4.0; preserve Layout v1.1.4.
- No code changes, API changes, forced workflow binding, runtime installer side effects, or version bumps to component packages.
- Add installation, rollback, provenance, licensing status and static/isolated verification. Historical design documents are non-runtime references.
- The source workflow is examined structurally, not included or modified.
