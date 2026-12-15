# Open-Source Data Grid Design System

A headless, enterprise-grade data grid component library for **React** and **Vue**, optimized for large datasets. Built with TypeScript, Zustand, Tailwind CSS, and Vite.

[![CI](https://github.com/ZineddineBk09/Open-Source-Data-Grid-Design-System/actions/workflows/ci.yml/badge.svg)](https://github.com/ZineddineBk09/Open-Source-Data-Grid-Design-System/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/@zineddinebk/grid-react?label=npm)](https://www.npmjs.com/package/@zineddinebk/grid-react)

**Live demo:** [GitHub Pages](https://zineddinebk09.github.io/Open-Source-Data-Grid-Design-System/) · **Storybook:** [Component docs](https://zineddinebk09.github.io/Open-Source-Data-Grid-Design-System/storybook/) · **Source:** [GitHub](https://github.com/ZineddineBk09/Open-Source-Data-Grid-Design-System)

## npm packages

| Package | npm |
|---------|-----|
| `@zineddinebk/grid-react` | [npm](https://www.npmjs.com/package/@zineddinebk/grid-react) |
| `@zineddinebk/grid-vue` | [npm](https://www.npmjs.com/package/@zineddinebk/grid-vue) |
| `@zineddinebk/grid-core` | [npm](https://www.npmjs.com/package/@zineddinebk/grid-core) |
| `@zineddinebk/grid-tailwind-preset` | [npm](https://www.npmjs.com/package/@zineddinebk/grid-tailwind-preset) |

```bash
pnpm add @zineddinebk/grid-react @zineddinebk/grid-tailwind-preset
```

## Screenshots

| Light mode + sort | Dark mode + selection |
|---|---|
| ![Grid light mode](./apps/demo/public/screenshots/grid-light.png) | ![Grid dark mode](./apps/demo/public/screenshots/grid-dark.png) |

| Column filters | Virtual scroll (100k rows) |
|---|---|
| ![Column filters](./apps/demo/public/screenshots/column-filters.png) | ![Virtual scroll](./apps/demo/public/screenshots/virtual-scroll.png) |

| Column pinning | Tree data |
|---|---|
| ![Pinned columns](./apps/demo/public/screenshots/pinned-column.png) | ![Tree data](./apps/demo/public/screenshots/expandable-hierarchy.png) |

## Why This Project

Publishing a shared design system demonstrates a commitment to **UI consistency**, **reducing duplicated work**, and writing **maintainable, performant code**. This grid handles the patterns found in intensive internal applications — virtual scrolling, multi-column sort, grouping, tree data, pinning, inline editing with undo/redo, server-side mode, and keyboard navigation — in a reusable, framework-agnostic architecture.

## Features

| Feature | Description |
|---------|-------------|
| Virtual scrolling | Render 100k+ rows smoothly with scaled scroll metrics beyond browser height limits |
| Typed column filters | Per-column operators (`contains`, `equals`, `gt`/`lt`, `gte`/`lte`, `in`) with typed number/date/enum inputs |
| Sorting & grouping | Multi-column Shift-click sort, hierarchical grouping, and rollup aggregations (`sum`/`avg`/`min`/`max`/`count`) |
| Tree data | Recursive tree filtering/sorting with expandable nested rows (`getSubRows`) |
| Column controls | Pin left/right, visibility chooser, header action menu, drag/keyboard reorder, and `GridViewState` presets |
| Row selection | Single/multi select, Shift-click range selection, and sticky selection column |
| Inline & batch editing | Double-click or Enter editing with validation, dirty-cell state, Save/Discard batch commits, and undo/redo |
| Clipboard & detail panels | TSV copy/paste (`Ctrl/Cmd+C` & `Ctrl/Cmd+V`), Shift-arrow cell range selection, and expandable detail panels |
| Server-side mode | Manual pagination/sort/filter, error overlay with retry, and `onExport` hook |
| CSV & JSON export | Sanitized formula-safe CSV export (configurable delimiter) and `exportToJson` |
| i18n, RTL & theming | `labels` dictionary, RTL logical CSS properties (`dir="rtl"`), and `theme` CSS variables |
| Accessibility & auditability | `aria-activedescendant`, ARIA row/col indices, pointer resize, and `onAuditEvent` hooks |
| Figma Code Connect | `DataGrid.figma.tsx` template for design parity |

## Architecture

```mermaid
flowchart TB
  subgraph apps [Apps]
    Storybook[apps/storybook]
    Demo[apps/demo]
  end

  subgraph packages [Packages]
    Core["@zineddinebk/grid-core"]
    ReactPkg["@zineddinebk/grid-react"]
    VuePkg["@zineddinebk/grid-vue"]
    Tailwind["@zineddinebk/grid-tailwind-preset"]
  end

  Storybook --> ReactPkg
  Storybook --> VuePkg
  Demo --> ReactPkg
  ReactPkg --> Core
  VuePkg --> Core
  ReactPkg --> Tailwind
  VuePkg --> Tailwind
```

**Headless core, styled adapters.** All grid behavior lives in `@zineddinebk/grid-core` (Zustand store + pure pipeline functions). React and Vue packages are thin bindings with DOM rendering and accessibility.

## Tech Stack

- **React 19** + **Vue 3** wrapper components
- **TypeScript** (strict mode)
- **Zustand** for sort/filter/selection state
- **Tailwind CSS 4** with shared design tokens
- **Vite 6** for fast bundling
- **Storybook 8** for component documentation
- **Vitest** + **Playwright** for unit and e2e tests
- **Changesets** for npm releases under `@zineddinebk/*`
- **pnpm + Turborepo** monorepo

## Quick Start

### Install (from npm, after publish)

```bash
pnpm add @zineddinebk/grid-react @zineddinebk/grid-tailwind-preset
```

### Local development

```bash
git clone https://github.com/ZineddineBk09/Open-Source-Data-Grid-Design-System.git
cd Open-Source-Data-Grid-Design-System
pnpm install
pnpm build
pnpm storybook
```

### React

```tsx
import { DataGrid } from '@zineddinebk/grid-react';
import '@zineddinebk/grid-react/styles.css';

const columns = [
  { id: 'name', accessorKey: 'name', header: 'Name', enableSorting: true },
  { id: 'email', accessorKey: 'email', header: 'Email' },
  { id: 'department', accessorKey: 'department', header: 'Department', enableGrouping: true },
];

<DataGrid
  data={employees}
  columns={columns}
  getRowId={(row) => row.id}
  enableRowSelection
  enableGlobalFilter
  showColumnFilters
  enableColumnResizing
  height={500}
  onCellEdit={(rowId, columnId, value) => updateCell(rowId, columnId, value)}
/>
```

### Vue

```vue
<script setup>
import { DataGrid } from '@zineddinebk/grid-vue';
import '@zineddinebk/grid-vue/styles.css';
</script>

<template>
  <DataGrid
    :data="employees"
    :columns="columns"
    :get-row-id="(row) => row.id"
    :enable-row-selection="true"
    :show-column-filters="true"
    :height="500"
    @cell-edit="handleCellEdit"
  />
</template>
```

## Bundle size

Run `pnpm bundle-size` after building. Approximate gzipped sizes (vs alternatives):

| Package | Gzip (KB) |
|---------|-----------|
| `@zineddinebk/grid-core` | 13.00 |
| `@zineddinebk/grid-react` | 12.34 |
| `@zineddinebk/grid-vue` | 10.87 |
| `@zineddinebk/grid-tailwind-preset` | 1.75 |
| `@tanstack/react-table` (headless only) | ~14 |
| AG Grid Community (minimal) | ~180+ |

## Monorepo Structure

```
├── apps/
│   ├── storybook/       # Storybook docs + showcase stories
│   └── demo/            # Landing page + live demo (GitHub Pages)
├── packages/
│   ├── core/            # @zineddinebk/grid-core — headless engine
│   ├── react/           # @zineddinebk/grid-react — React components
│   ├── vue/             # @zineddinebk/grid-vue — Vue components
│   └── tailwind-preset/ # @zineddinebk/grid-tailwind-preset — design tokens
├── e2e/                 # Playwright tests
└── scripts/             # bundle-size, screenshot guide
```

## Scripts

| Command | Description |
|---------|-------------|
| `pnpm build` | Build all packages |
| `pnpm dev` | Watch mode for all packages |
| `pnpm storybook` | Launch Storybook on `:6006` |
| `pnpm test` | Run Vitest tests |
| `pnpm e2e` | Run Playwright e2e against demo |
| `pnpm typecheck` | TypeScript check across monorepo |
| `pnpm bundle-size` | Gzipped size report |
| `pnpm lint` | ESLint all packages |

## Deploy to GitHub Pages

Push to `main` triggers `.github/workflows/deploy-demo.yml`, which builds the demo + Storybook and publishes to GitHub Pages.

**One-time repo setup:**

1. GitHub → **Settings** → **Pages** → Source: **GitHub Actions**
2. Push to `main` — first deploy may take 2–3 minutes
3. Live at `https://zineddinebk09.github.io/Open-Source-Data-Grid-Design-System/`

See [DEPLOY.md](./DEPLOY.md) for full publish steps including git commands.

## Publishing to npm

Packages publish under `@zineddinebk/grid-*` via [Changesets](https://github.com/changesets/changesets). npm scopes must be **lowercase** (`@zineddinebk`), even though your GitHub username is `ZineddineBk09`.

Each package `package.json` includes a `repository` field pointing at this GitHub repo (with `directory` for monorepo packages). **GitHub shows linked npm packages on the repo sidebar only after a publish that includes that metadata** — the initial `0.1.0` release did not.

```bash
pnpm changeset          # describe your change
pnpm version-packages   # bump versions
pnpm release            # build + publish (CI on main with NPM_TOKEN)
```

### Link npm packages to this GitHub repo

1. **Connect accounts** — [npm Settings → Connected Accounts → GitHub](https://www.npmjs.com/settings/~account/connections) → connect your `ZineddineBk09` GitHub account.
2. **Republish with metadata** — publish `0.1.1` (or newer) so npm includes the `repository` field:
   ```bash
   pnpm build
   pnpm changeset publish --otp=XXXXXX
   git push origin main --tags
   ```
3. **Wait for indexing** — packages usually appear under the repo **Packages** section within a few hours. Check: [github.com/ZineddineBk09/Open-Source-Data-Grid-Design-System](https://github.com/ZineddineBk09/Open-Source-Data-Grid-Design-System) → right sidebar → **Packages**.

If packages still do not appear after 24h, open any package on npm → **Settings** (package maintainer) → confirm the linked repository URL matches this repo.

## Performance

The virtual scroll stress test story renders **100,000 rows** with smooth scrolling. The data pipeline (filter → group → sort → paginate) runs as pure functions in `@zineddinebk/grid-core`, keeping framework adapters lightweight.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for development setup and guidelines.

## License

[MIT](LICENSE)
