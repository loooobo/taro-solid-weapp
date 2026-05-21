# Solid WeApp Rspack Lite

An independent npm-workspaces prototype for a trimmed Solid + WeChat Mini Program stack. It does not use `taro build`, `create-app`, webpack5 compatibility mode, CSS processing, subpackages, Portal, or multi-platform branches.

## Packages

- `@taro-solid-weapp/runtime`: minimal mini DOM/BOM, event bridge, `createPageConfig`, `createComponentConfig`, `Current`, hooks, perf, and `nextTick`.
- `@taro-solid-weapp/solid`: Solid adapter, `createSolidApp`, loader metadata, and the universal JSX reconciler target.
- `@taro-solid-weapp/weapp`: WeApp file type metadata, runtime lifecycle initialization, base WXML and WXS template emitter.
- `@taro-solid-weapp/rspack-runner`: native Rspack mini runner with app/page loaders, compiler context, config collection, and asset emission.
- `@examples/basic`: hello world mini app with signal update, event handling, ref access, and list rendering.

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

## Current Scope

Supported in this first pass:

- WeChat mini program output: `app.js`, `app.json`, page `.js/.wxml/.json`, `base.wxml`, `utils.wxs`.
- Solid universal JSX transform via upstream `babel-plugin-jsx-dom-expressions` with `generate: "universal"`, `uniqueTransform: true`, and `moduleName: "@taro-solid-weapp/solid/reconciler"`.
- Basic `document` / `window`, element creation, attributes, dataset, events, bubbling, `ref`, and imperative element access.

Explicitly deferred:

- CSS pipeline, subpackages, Portal, multi-platform emitters, multi-framework support, plugin ecosystem integration, and current Taro CLI/create-app adapters.
