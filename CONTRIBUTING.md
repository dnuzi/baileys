# Contributing to @dnuzi/baileys

Thank you for your interest in contributing to **@dnuzi/baileys**! Contributions of all kinds — bug reports, feature requests, documentation improvements, and pull requests — are welcome.

## Getting Started

### Prerequisites
- **Node.js** `>= 18.0.0` (Node 20+ recommended)
- **Git**
- **FFmpeg** & **ffprobe** (only required for testing VoIP calls and Sticker Audio conversion)

### Local Setup

```bash
git clone https://github.com/dnuzi/baileys.git
cd baileys
```

No `npm install` build step is required for core development — `@dnuzi/baileys` ships with zero required runtime bloat and runs directly as native ES Modules (`"type": "module"`).

## Project Structure

```text
src/
├── binary/          # WhatsApp binary node encoding/decoding & JID helpers
├── foundation/      # Cache, logger, performance modes, command engine, builders
├── signal/          # Signal protocol encryption & sender keys
├── socket/          # Socket layers (core, chats, groups, messages, builder)
├── socket-client/   # WebSocket transport
├── utils/           # Auth stores, media, sticker audio/react, view-once, sync
├── voip/            # Audio/video calling engine
└── wam/             # WhatsApp analytics metrics definitions
WAProto/             # Protocol Buffer definitions & types
scripts/             # Benchmark scripts
```

## Making Changes

1. **Fork** the repository and create a branch from `main`:
   ```bash
   git checkout -b feat/your-feature-name
   ```
2. Keep changes **focused, minimal, and consistent** with existing code style:
   - Use ES module syntax (`import` / `export`).
   - Avoid adding new required runtime dependencies. Optional tools (like `ffmpeg`) should be resolved gracefully at runtime with clear error messages.
   - Respect `performanceMode` (especially `'nano'` mode — avoid unnecessary background timers or unbounded caches).
3. **Verify your changes** before opening a PR:
   ```bash
   # Verify module imports cleanly
   node --input-type=module -e "import * as b from './src/index.js'; console.log('Exports:', Object.keys(b).length)"

   # Run performance benchmarks
   npm run benchmark
   ```
4. **Commit** using [Conventional Commits](https://www.conventionalcommits.org/):
   - `feat:` new feature
   - `fix:` bug fix
   - `docs:` documentation update
   - `perf:` performance improvement
   - `refactor:` code refactoring
   - `chore:` maintenance, tooling, releases

## Submitting a Pull Request

- Describe **what** changed and **why**.
- Reference any related issue (`Fixes #123`).
- Include any relevant reproduction steps or test output.

## Questions & Support

- Open a [GitHub Issue](https://github.com/dnuzi/baileys/issues) for bugs or feature requests.
- Use [GitHub Discussions](https://github.com/dnuzi/baileys/discussions) for questions and community showcase.
- Website: [www.dnuz.top](https://www.dnuz.top)
