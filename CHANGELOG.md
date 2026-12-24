# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.1.1] - 2026-12-24

### Security

- Runtime dependency `ws` updated to 8.23.4 (GHSA-37g9-w4hg-h9qr: memory exhaustion through unbounded automatic pong replies).

## [1.1.0] - 2026-12-06

### Added

- Pura diffusers (Home, Plus, Mini, Luxe) found from the Pura cloud account: diffusion on/off, intensity (0-10), night light and its brightness, refill level of each vial.
- Scene trigger _Refill low_, scene actions _Set the diffusion intensity_, _Stop a diffuser_ and _Control the night light_, and the _Pura diffusers_ dashboard widget.
- Sign-in to Pura (AWS Cognito SRP) without extra dependency; descriptions and texts in English, French, German and Spanish.
- Cover image drawn for the integration.

### Changed

- `@gladysassistant/integration-sdk` checked: already at the latest version (0.16.1).

### Removed

- The demo devices, weather provider, scene examples and widget of the template.

[Unreleased]: https://github.com/gboulvin/gladys-pura/compare/v1.1.1...HEAD
[1.1.1]: https://github.com/gboulvin/gladys-pura/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/gboulvin/gladys-pura/releases/tag/v1.1.0
