# Project Guardrails

## Architecture Boundaries
- `src/core/`: Pure TypeScript ONLY. NO Svelte imports, NO browser globals (`window`, `localStorage`, `document`), NO Digimon-specific terms.
- `src/game/`: Pure TypeScript + Zod. Game rules, data catalogs, combat, and digivolution predicates. NO UI imports.
- `src/ui/`: Svelte 5 (Runes) + Tailwind CSS. Keep components thin; dispatch actions to the game controller instead of embedding math in `.svelte` files.

## Engineering Rules
- **No `Math.random()`:** Always use the seeded PRNG from `src/core/rng.ts`.
- **Offline safety:** Clamp offline delta times to prevent system clock abuse.
- **Verification:** Run `npm run check && npx tsc -p tsconfig.app.json --noEmit && npm run test` after any change in `src/core/` or `src/game/`.
- **Workflow:** Propose the files and types you will change before writing multi-file edits. Keep changes scoped to the active task or GitHub issue.

## Command Safety
- Allowed without confirmation: `npm run *`, `npx tsc *`, `npx vitest *`, `npx tsx *`, `git status`, `git diff`, `gh issue *`.
- Never run: `git push --force`, `git reset --hard`, `rm -rf` outside `dist/`, or commands modifying files outside the repository.
