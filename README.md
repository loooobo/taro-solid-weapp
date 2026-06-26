# Solid WeApp Rspack Lite

An independent npm-workspaces prototype for a trimmed Solid + WeChat Mini Program stack. It does not use `taro build`, `create-app`, webpack5 compatibility mode, subpackages, Portal, or multi-platform branches.

## Packages

- `@taro-solid-weapp/runtime`: minimal mini DOM/BOM, event bridge, `createPageConfig`, `createComponentConfig`, `Current`, hooks, perf, and `nextTick`.
- `@taro-solid-weapp/solid`: Solid adapter, `createSolidApp`, loader metadata, and the universal JSX reconciler target.
- `@taro-solid-weapp/weapp`: WeApp file type metadata, runtime lifecycle initialization, base WXML and WXS template emitter.
- `@taro-solid-weapp/rspack-runner`: native Rspack mini runner with app/page loaders, compiler context, config collection, and asset emission.
- `@examples/basic`: hello world mini app with signal update, event handling, ref access, list rendering, CSS, and Tailwind CSS v3.

## Scripts

```sh
npm install
npm run build
npm test
npm run typecheck
```

`npm run build` writes the example output to `examples/basic/dist`.

For watch mode:

```sh
npm run dev
```

Open `examples/basic` in WeChat DevTools. The project config points `miniprogramRoot` at `dist/`.

In watch mode, mini HMR follows Taro's WeChat behavior: it is enabled only when `setting.compileHotReLoad` is `true` in `project.private.config.json` or `project.config.json`.

## Runner Config

The runner can discover `solid-weapp.config.js`, `solid-weapp.config.mjs`, or `solid-weapp.config.cjs` from the project root. Use it for incremental Rspack customization while the runner keeps mini-program-critical fields such as entries, output filenames, runtime/common chunks, Solid aliases, and app/page loaders under internal control.

```js
// solid-weapp.config.cjs
module.exports = {
    sourceRoot: "src",
    outputRoot: "dist",
    rspack({ rspack, sourceRoot, watch }) {
        return {
            resolve: {
                alias: {
                    "@": sourceRoot
                }
            },
            plugins: [
                new rspack.DefinePlugin({
                    __DEV__: JSON.stringify(watch)
                })
            ]
        };
    }
};
```

The CLI also accepts an explicit config path:

```sh
solid-weapp-rspack --config solid-weapp.config.cjs
```

## Dependency Layout

- Keep repository-wide development tools in the workspace root, such as TypeScript, Vitest, and shared CLI entrypoints.
- Keep published package runtime requirements in the owning package. For example, `@taro-solid-weapp/rspack-runner` owns its Rspack and Babel toolchain because the build pipeline executes from that package.
- Keep consumer-only app dependencies in the example package. `@examples/basic` keeps `solid-js` and `tailwindcss` because they model what a real mini app installs.
- Use peer dependencies only for capabilities the consumer is expected to provide, such as `tailwindcss` for the runner.

## CSS And Tailwind CSS v3

Import plain CSS from the owning entry:

```ts
// src/app.tsx -> dist/common.wxss
import "./app.css";

// src/pages/index/index.tsx -> dist/pages/index/index.wxss
import "./index.css";
```

Tailwind CSS v3 uses the conventional global entry and config:

```css
/* src/app.css */
@tailwind base;
@tailwind components;
@tailwind utilities;
```

```js
// tailwind.config.cjs
module.exports = {
    content: ["./src/**/*.{ts,tsx}"],
    corePlugins: { preflight: false }
};
```

The runner keeps `dist/app.wxss` stable with `@import "common.wxss";` and writes app-level CSS to `dist/common.wxss`. This prevents app style updates from making WeChat DevTools treat `app.wxss` as changed. The runner registers `weapp-tailwindcss` when both `src/app.css` and a `tailwind.config.*` file exist. Tailwind generation and mini-program class escaping are handled by that plugin; do not register the Tailwind PostCSS plugin as a second generator. Units remain unchanged, so Tailwind's default `rem` output stays as `rem`.

In watch mode, changes to source class names and `tailwind.config.*` are reflected in `common.wxss` without restarting `npm run dev`, while unchanged style assets are not rewritten.

The first CSS pass supports plain `.css` only. Sass, Less, CSS Modules, and runtime style injection are not included.

## Current Scope

Supported in this first pass:

- WeChat mini program output: `app.js`, `app.json`, page `.js/.wxml/.json`, `base.wxml`, `utils.wxs`.
- Solid universal JSX transform via upstream `babel-plugin-jsx-dom-expressions` with `generate: "universal"`, `uniqueTransform: true`, and `moduleName: "@taro-solid-weapp/solid/reconciler"`.
- Basic `document` / `window`, element creation, attributes, dataset, events, bubbling, `ref`, and imperative element access.
- Plain CSS imports with app styles isolated in `common.wxss`, page-aligned `.wxss` output, and Tailwind CSS v3 via `weapp-tailwindcss`.

Explicitly deferred:

- CSS preprocessors/modules, subpackages, Portal, multi-platform emitters, multi-framework support, broader plugin ecosystem integration, and current Taro CLI/create-app adapters.
