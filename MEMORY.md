# Solid WeApp Rspack Lite Memory

更新时间：2026-05-13

## 当前目标

构建一个独立仓库的 Solid + 微信小程序 + Rspack 精简版，不接入现有 `taro build/create-app`。第一阶段只交付基础 DOM/BOM、事件、属性、ref、Solid universal JSX、mini app/page/component 装配和 WeApp WXML/JSON/WXS 产物。

明确不做：CSS pipeline、分包、HMR、多平台、多框架、Portal、插件生态、现有 Taro CLI/create-app adapter。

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
  - `Current/hooks/document/page instances` 已挂到 `globalThis`，解决 app/page bundle 各打一份 runtime 后状态不共享的问题。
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
- 示例应用已实现：
  - `Hello Solid WeApp`
  - signal 更新
  - `onTap` 事件
  - ref 命令式访问
  - 简单列表渲染
  - `project.config.json` 指向 `dist/`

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
- mock 执行生成的 `dist/app.js + pages/index/index.js`，可收集文本：
  - `Hello Solid WeApp`
  - `count: 0`
  - `signal/event/ref`

## 当前已知坑位

- 微信小程序页面实际渲染依赖 `base.wxml` 非递归展开；普通递归模板会只显示第一层 root view。
- `app.js` 与 `page.js` 在当前构建模式下会各自打包 runtime，必须通过 `globalThis` 共享 `Current/document/hooks/instances`。
- Solid 默认入口在非浏览器环境可能走 server 行为，runner 里必须 alias 到 `solid-js/dist/solid.js`。
- 微信开发者工具打开 `dist` 时，Windows 上删除目录可能 `EBUSY`，runner 不能用整目录 clean。
- 当前模板最大深度暂定 16 层，后续需要变成可配置或复用 Taro 更完整的 non-recursive template 策略。

## 待实现功能

优先级 P0：

- 在微信开发者工具里手工验证最新 `dist`：
  - 初次渲染完整内容。
  - 点击按钮后 count 更新。
  - ref 写入属性后不破坏更新。
  - 页面生命周期可用。
- 修正/确认 WXML 事件绑定：
  - 当前统一绑定 `bindtap/bindinput/bindchange` 到 `eh`。
  - 需要根据属性名和事件名生成更完整映射。
- 完善 `setProp`：
  - boolean attr
  - property vs attribute
  - class/className
  - style object/string
  - dataset 序列化
  - event name 大小写和 `catch` 语义。
- 完善模板组件属性映射：
  - `view/text/button/input/image/scroll-view` 目前只是最小属性。
  - 需要补常见 WeApp 组件属性透传。

优先级 P1：

- 接入 component loader 到 runner 的 native/custom component 收集链路。
- 输出 `custom-wrapper`，仅在实际使用时生成。
- 建立更接近 Taro 的 compiler context：
  - `fileType`
  - `filesConfig`
  - `nativeComponents`
  - `commonChunks`
  - `getScriptPath/getTemplatePath/getConfigPath`
- 构建集成测试断言 dist 文件：
  - `app.js/app.json`
  - `pages/index/index.js/.wxml/.json`
  - `base.wxml`
  - `utils.wxs`
  - `custom-wrapper` 条件输出。
- 运行时集成测试继续补：
  - 嵌套组件更新
  - 列表增删重排
  - 页面 `onShow/onHide/onReady/onUnload`
  - `createComponentConfig`

优先级 P2：

- 更保守地从 Taro runtime/template 继续提取：
  - `eventSource`
  - `Current` router 细节
  - page/component instance merge
  - custom wrapper cache
  - non-recursive template 辅助组件
- 支持 JS/TS 配置更多格式和错误提示。
- watch 模式下补 asset 增量重发与日志。
- 输出更小 bundle：
  - shared runtime chunk 策略
  - external/require 策略评估
  - 裁剪未使用的 Solid/Taro 逻辑。

暂不做但要保留边界：

- CSS pipeline
- 分包
- HMR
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
