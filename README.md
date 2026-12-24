# Mise-En-Place 2

A React housing-block layout study exported from the current Bloklayout canvas.

## Run locally

```sh
npm install
npm run dev
```

Create a production build with:

```sh
npm run build
```

## Current baseline

- `src/App.jsx` contains the complete generator, audits, candidate ranking, and user interface.
- `src/main.jsx` mounts the React application.
- `src/index.css` enables Tailwind CSS.
- Vite, Tailwind CSS, and PostCSS configuration files are included for a standalone local setup.
- The canvas YAML frontmatter is intentionally omitted from `src/App.jsx`.
- `docs/setback-stacks-and-modular-architecture.md` records the proposed vertical-stack, flexible-depth, scoring, and modular-source design. It is a design sketch, not implemented generator behavior.

The preserved generator baseline passed 225 source-level and UI-equivalent checks: 67 dedicated joined-corridor checks and 158 earlier regression checks. The verified L-60 Supplier corridor search still has a different top ring with zero apartments and seven hard failures, so whole-layout feasibility is false. These checks are not a separate browser benchmark or a certified Bbl/NEN assessment.

## Scope and limitations

The Dutch Bbl checks are indicative rules of thumb, not a certified Bbl or NEN assessment. Exact per-level polygon outlines, deterministic search, source-ring daylight, continuous stairs, and explicitly audited Supplier corridor connector junctions are supported in the current baseline. Other positive-area overlaps remain rejected. Flexible depths and vertical unit stacks are not yet enabled; the default placement method and legacy-method removal remain deferred.
