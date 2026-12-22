# Mise-En-Place 2

A significant React update of the Mise-En-Place housing-block layout study, exported from the current Bloklayout canvas.

## Run locally

```sh
npm install
npm run dev
```

Create a production build with:

```sh
npm run build
```

## Project structure

- `src/App.jsx` contains the complete generator, audits, candidate ranking, and user interface.
- `src/main.jsx` mounts the React application.
- `src/index.css` enables Tailwind CSS.
- Vite, Tailwind CSS, and PostCSS configuration files are included for a standalone local setup.

The canvas YAML frontmatter is intentionally omitted from `src/App.jsx`. No Grasshopper files are included in this repository.

## Scope and limitations

The Dutch Bbl checks are indicative rules of thumb, not a certified Bbl or NEN assessment. Arbitrary-angle wings are generated independently. Disjoint and point-connected wings are supported, but automatic angled connectors, mitered joints, and polygon unions are not implemented. Positive-area wing overlaps are rejected with a measured reason.
