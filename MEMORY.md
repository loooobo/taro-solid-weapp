# Solid WeApp Rspack Lite Memory

更新时间：2026-06-11

## 当前目标

构建一个独立仓库的 Solid + 微信小程序 + Rspack 精简版，不接入现有 `taro build/create-app`。当前已交付基础 DOM/BOM、事件、属性、ref、Solid universal JSX、mini app/page 装配、WeApp WXML/JSON/WXS 产物，以及基础 CSS/Tailwind CSS v3 管线。

明确不做：native/custom component、CSS 预处理器/CSS Modules、分包、多平台、多框架、Portal、通用插件生态、现有 Taro CLI/create-app adapter。

参考taro源码：`D:\taro-solid-weapp\.taro`

## 当前进度

- 已建立 npm workspaces 独立仓库。
- 已拆出最小包：
    - `@taro-solid-weapp/runtime`
    - `@taro-solid-weapp/solid`
    - `@taro-solid-weapp/weapp`
    - `@taro-solid-weapp/rspack-runner`
    - `@examples/basic`
- `runtime` 已实现：
    - `document/window` 最小 provider。
    - `TaroNode/TaroElement/TaroRootElement/TaroText`。
    - `createPageConfig/createComponentConfig`。
    - `Current/getCurrentInstance`。
    - `hooks/perf/nextTick` 最小实现。
    - 事件派发、冒泡、`stopPropagation`、mini `eventHandler` 桥接。
    - `Current/hooks/document/page instances` 已挂到 `globalThis`，作为跨 bundle / 未来分包场景的状态共享防御。
    - `createComponentConfig` 已有最小 attached/detached 桥接，detached 会使用 attached 时记录的 `$taroPath` 做成对 unmount。
- `solid` 已实现：
    - `getLoaderMeta()`，兼容 `creator/createSolidApp/creatorLocation/frameworkArgs`。
    - `createSolidApp()`。
    - universal JSX reconciler 目标：`createElement/createTextNode/insert/insertNode/setProp/spread/use/createComponent/mergeProps/effect/memo/render/dispose`。
    - Rspack alias 将 `solid-js` 固定到 `solid-js/dist/solid.js`，避免 server build 行为导致 signal effect 不更新。
    - 跨 bundle 节点判断改成鸭子类型，避免动态数组节点被当成 `[object Object]` 文本。
- `weapp` 已实现：
    - `program` fileType/globalObject/runtimePath。
    - runtime lifecycle 初始化。
    - `base.wxml/utils.wxs/page.wxml/page.json` emitter。
    - WXML 已改成 `node_0` 到 `node_15` 的非递归模板，解决微信 WXML 自递归只展开第一层的问题。
- `rspack-runner` 已实现：
    - app/pages entry 注册。
    - app/page loader。
    - loaderMeta 注入。
    - app/page config 收集。
    - WXML/JSON/WXS asset emit。
    - `output.clean=false`，避免微信开发者工具占用 `dist` 时 Windows 报 `EBUSY`。
    - app/page shared runtime chunk：`runtime.js` + `common.js`，入口脚本通过小程序同步静态 `require` 加载公共 chunk，避免 app/page 各自内联 runtime、solid adapter、solid-js。
    - 构建后会 patch 入口脚本，插入 `require("./runtime.js")` / `require("./common.js")` 及页面相对路径 preload；chunk 产物使用 Taro 对齐的 `webpackJsonp` 形态，避免依赖微信开发者工具无法可靠收集的动态 require。
    - `MiniCompilerContext.commonChunks` 会从 Rspack stats 写入实际公共 chunk 名，当前示例为 `["runtime", "common"]`。
    - watch/dev 模式会读取微信项目配置的 `setting.compileHotReLoad`，与 Taro mini 侧一致地让微信开发者工具处理页面热重载；不启用 Rspack `HotModuleReplacementPlugin`，也不注入页面模块缓存清理，避免生成额外全局更新信号触发全量刷新。
    - Rspack 原生 CSS 支持：页面入口导入 `.css` 后按入口名输出 `.wxss`；应用级样式输出到 `common.wxss`，`app.wxss` 固定为 `@import "common.wxss";`，避免其变化触发小程序全量重新编译。
    - 当存在 `src/app.css` 与 `tailwind.config.*` 时固定启用 `weapp-tailwindcss@4.9.2`，支持 Tailwind CSS v3 生成及 JS/WXSS 类名同步转义；不启用 `rem2rpx`。
    - watch 模式会显式监听 Tailwind 配置和源码目录，并将 compilation 中变化后的 WXSS asset 写回磁盘；写入前比较内容，避免稳定的 `app.wxss` 被重复触碰。
- 示例应用已实现：
    - `Hello Solid WeApp`
    - signal 更新
    - `onTap` 事件
    - ref 命令式访问
    - 简单列表渲染
    - `app.css` 与页面 CSS 输出
    - Tailwind CSS v3 普通工具类和任意值类
    - `project.config.json` 指向 `dist/`
- P0 代码侧已补齐：
    - WXML 常见事件统一绑定到 `eh`，runtime 会忽略真实小程序祖先冒泡产生的重复回调。
    - Solid JSX `setProp` 支持 class/className、style object/string、dataset、boolean attr、短横线属性转 camelCase、事件名大小写归一和 `catch/onCatch` 阻止冒泡语义。
    - `view/text/button/input/textarea/image/scroll-view` 已补常见 WeApp 属性透传。

## 已验证

当前通过：

```sh
npm test
npm run typecheck
npm run build:example
```

测试覆盖：

- Babel universal JSX transform 快照方向：
    - `generate: "universal"`
    - `uniqueTransform: true`
    - `moduleName: "@taro-solid-weapp/solid/reconciler"`
    - 小程序组件名映射和 ref 变换。
- runtime DOM/事件：
    - `document.createElement`
    - `appendChild`
    - `setAttribute`
    - `dataset`
    - 事件派发、冒泡、阻止冒泡
    - mini event payload 到 DOM event 的桥接。
- Solid app/page bridge：
    - `createSolidApp + createPageConfig`
    - page `onLoad`
    - signal 更新触发 root `setData`
    - tap 事件触发 signal 更新。
    - Solid 函数组件可在 page 内渲染，props 可携带 signal 派生值并随事件更新。
    - signal 驱动的列表 append/remove/reorder 后，最终 mini data 文本顺序正确。
    - page `onUnload` 后会清理实例和 page root，旧节点事件不再写旧页面 `setData`。
- Rspack runner 构建集成：
    - 断言 `app.js/app.json/runtime.js/common.js/base.wxml/utils.wxs` 与页面 `.js/.json/.wxml` 均存在。
    - 断言 page `.json` 合并页面配置，page `.wxml` 正确引用相对路径 `base.wxml`。
    - 断言 `dist/runtime.js` 与 `dist/common.js` 存在。
    - 断言 `app.js` 使用 `require("./runtime.js")` 并静态 preload `require("./common.js")`，嵌套页面使用 `require("../../runtime.js")` 并静态 preload `require("../../common.js")`。
    - 断言公共 chunk/page chunk 使用 `wx["webpackJsonp"]`，runtime 保留 `chunkLoadingGlobal.push`。
    - 断言 HMR 开启时页面入口不注入缓存清理，runtime 不包含 Rspack hot-update 支持；普通 build 即使 `compileHotReLoad: true` 也不启用 HMR。
    - 断言 `solid-js` 与 runtime 模块进入 `common.js`，不再同时内联到 app/page。
    - mock 执行生成的公共 chunk + app/page 入口后，tap 事件可更新到 `count: 1`。
    - 多页面构建已覆盖：两个 page entry、各自 `.json/.wxml/.js`、页面配置合并、`app.json.pages` 顺序、公共 chunk 静态 preload、两个 Page mock onLoad 后 root data 相互独立。
    - CSS/Tailwind 构建已覆盖：固定的 `app.wxss`、应用级 `common.wxss`、页面 `.wxss`、普通 CSS、Tailwind v3 工具类、任意值转义及保留 `rem`。
    - Tailwind watch 已覆盖：TSX 新增工具类、`tailwind.config.*` safelist 变化均会在同一 dev 进程内更新 `common.wxss`，同时保持 `app.wxss` 内容和修改时间不变。
- 页面/组件运行时集成：
    - page `onLoad/onReady/onShow/onHide/onUnload` 顺序与卸载清理已覆盖。
    - `createComponentConfig` 最小 attached/detached 已覆盖：attached 可挂载 Solid 组件并 setData，detached 调用同一 `$taroPath` unmount。
- mock 执行生成的 `dist/app.js + pages/index/index.js`，可收集文本：
    - `Hello Solid WeApp`
    - `count: 0`
    - `signal/event/ref`

示例构建当前输出形态：

```text
examples/basic/dist/app.js
examples/basic/dist/runtime.js
examples/basic/dist/common.js
examples/basic/dist/pages/index/index.js
```

## 当前已知坑位

- 微信小程序页面实际渲染依赖 `base.wxml` 非递归展开；普通递归模板会只显示第一层 root view。
- 主包 app/page 已通过 Rspack `runtime.js + common.js` 共享公共模块；`globalThis` 状态共享仍保留，防御未来分包、独立 bundle 或外部化 require 场景。
- 小程序公共 chunk 入口依赖同步静态 `require`，但 chunk 注册形态对齐 Taro 的 `webpackJsonp`。微信开发者工具不会可靠收集 Rspack 生成的动态 require，因此 runner 保持稳定文件名 `[name].js`，并在 app/page 入口做静态 require patch；暂不使用 hash 文件名。
- Solid 默认入口在非浏览器环境可能走 server 行为，runner 里必须 alias 到 `solid-js/dist/solid.js`。
- 微信开发者工具打开 `dist` 时，Windows 上删除目录可能 `EBUSY`，runner 不能用整目录 clean。
- 当前模板最大深度暂定 16 层，后续需要变成可配置或复用 Taro 更完整的 non-recursive template 策略。
- Tailwind CSS v3 约定全局入口为 `src/app.css`，配置为项目根目录的 `tailwind.config.*`；runner 不注册 Tailwind PostCSS 插件，生成由 `weapp-tailwindcss@4.9.2` 接管。
- 当前 CSS 仅支持普通 `.css`；Sass、Less、CSS Modules、资源 URL 细节和生产压缩尚未接入。

## 待实现功能

优先级 P1：

- 建立更接近 Taro 的 compiler context：
    - `fileType`
    - `filesConfig`
    - `commonChunks` 已有基础写入，后续需要接入更完整的使用方。
    - `getScriptPath/getTemplatePath/getConfigPath`
- 构建集成测试断言 dist 文件：
    - 已覆盖单页/多页公共 chunk、app/page JS require 路径、mock 执行、app/page JSON/WXML、`base.wxml`、`utils.wxs`。
    - 后续继续补 app/page runner 的错误提示、配置格式和 watch 边界，不做 native/custom component 产物断言。
- 运行时集成测试继续补：
    - 更多 page lifecycle / unload 清理边界。
    - `ref`、事件和动态 children 组合场景。

优先级 P2：

- 更保守地从 Taro runtime/template 继续提取：
    - `eventSource`
    - `Current` router 细节
    - page/component instance merge
    - non-recursive template 辅助组件
- 支持 JS/TS 配置更多格式和错误提示。
- watch 模式下补 asset 增量重发与日志。
- 输出更小 bundle：
    - external/require 策略评估
    - 裁剪未使用的 Solid/Taro 逻辑。

暂不做但要保留边界：

- CSS 预处理器、CSS Modules 和可配置样式插件链
- native/custom component：
    - component loader 到 runner 的收集链路
    - 页面/组件 `usingComponents` 构建输出
    - `custom-wrapper` 条件输出与 cache
    - 更完整的 `createComponentConfig` properties/observers/relations
- 分包
- Portal
- 多平台
- 多框架
- Taro CLI/create-app adapter
- 插件生态对接

## 常用命令

```sh
npm install
npm run build:packages
npm test
npm run typecheck
npm run build:example
npm run dev
```

示例输出目录：

```text
examples/basic/dist
```

微信开发者工具打开：

```text
examples/basic
```

`project.config.json` 已设置 `miniprogramRoot: "dist/"`。
