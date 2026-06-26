import fs from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { escape } from "weapp-tailwindcss/escape";
import { loadMiniProjectConfig, loadPageConfig, loadUserConfig } from "./config.js";
import { createMiniCompilerContext } from "./context.js";
import { build } from "./index.js";
import { runRspack } from "./rspack.js";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const require = createRequire(import.meta.url);
const tempRoots: string[] = [];

describe("Rspack mini chunks", () => {
    afterEach(async () => {
        vi.unstubAllGlobals();
        resetRuntimeGlobals();

        await Promise.all(
            tempRoots.splice(0).map((root) => fs.rm(root, { recursive: true, force: true }))
        );
    });

    it("extracts app/page shared modules into mini require chunks", async () => {
        resetRuntimeGlobals();
        const cwd = await createTempProject();
        const ctx = await build({ cwd });
        const dist = path.join(cwd, "dist");

        await expectDistFiles(dist, [
            "app.js",
            "app.json",
            "app.wxss",
            "runtime.js",
            "common.js",
            "common.wxss",
            "base.wxml",
            "utils.wxs",
            "pages/index/index.js",
            "pages/index/index.json",
            "pages/index/index.wxml"
        ]);
        expect(ctx.commonChunks).toEqual(["runtime", "common"]);

        const appJs = await fs.readFile(path.join(dist, "app.js"), "utf8");
        const appWxss = await fs.readFile(path.join(dist, "app.wxss"), "utf8");
        const commonWxss = await fs.readFile(path.join(dist, "common.wxss"), "utf8");
        const appJson = JSON.parse(await fs.readFile(path.join(dist, "app.json"), "utf8"));
        const pageJs = await fs.readFile(path.join(dist, "pages/index/index.js"), "utf8");
        const pageJson = JSON.parse(
            await fs.readFile(path.join(dist, "pages/index/index.json"), "utf8")
        );
        const pageWxml = await fs.readFile(path.join(dist, "pages/index/index.wxml"), "utf8");
        const runtimeJs = await fs.readFile(path.join(dist, "runtime.js"), "utf8");
        const commonJs = await fs.readFile(path.join(dist, "common.js"), "utf8");
        const baseWxml = await fs.readFile(path.join(dist, "base.wxml"), "utf8");
        const utilsWxs = await fs.readFile(path.join(dist, "utils.wxs"), "utf8");

        expect(appJson.pages).toEqual(["pages/index/index"]);
        expect(appWxss).toBe('@import "common.wxss";\n');
        expect(commonWxss).toBe("");
        expect(pageJson).toMatchObject({
            usingComponents: {},
            navigationBarTitleText: "Hello Solid"
        });
        expect(pageWxml).toContain('<import src="../../base.wxml"/>');
        expect(pageWxml).toContain('<template is="taro_tmpl" data="{{root:root}}" />');
        expect(baseWxml).toContain('<template name="taro_tmpl">');
        expect(utilsWxs).toContain("module.exports");
        expect(appJs).toContain('require("./runtime.js");');
        expect(appJs).toContain('require("./common.js");');
        expect(pageJs).toContain('require("../../runtime.js");');
        expect(pageJs).toContain('require("../../common.js");');
        expect(commonJs).toContain('wx["webpackJsonp"]');
        expect(pageJs).toContain('wx["webpackJsonp"]');
        expect(runtimeJs).toContain("chunkLoadingGlobal.push");
        expect(appJs).not.toContain('node_modules/solid-js/dist/solid.js"(');
        expect(pageJs).not.toContain('node_modules/solid-js/dist/solid.js"(');
        expect(commonJs).toContain('node_modules/solid-js/dist/solid.js"(');
        expect(pageJs).toContain('node_modules/solid-js/store/dist/store.js"(');
        expect(pageJs).not.toContain('node_modules/solid-js/store/dist/dev.js"(');
        expect(pageJs).not.toContain("DEV.registerGraph");
        expect(commonJs).toContain('packages/runtime/dist/dom.js"(');

        const appConfigs: any[] = [];
        const pageConfigs: any[] = [];
        vi.stubGlobal("wx", globalThis);
        vi.stubGlobal("App", (config: any) => {
            appConfigs.push(config);
            return config;
        });
        vi.stubGlobal("Page", (config: any) => {
            pageConfigs.push(config);
            return config;
        });

        require(path.join(dist, "app.js"));
        require(path.join(dist, "pages/index/index.js"));

        expect(appConfigs).toHaveLength(1);
        expect(pageConfigs).toHaveLength(1);

        const pageCtx = {
            data: {} as Record<string, unknown>,
            setData: vi.fn((data: Record<string, unknown>, cb?: () => void) => {
                applySetData(pageCtx.data, data);
                cb?.();
            })
        };

        pageConfigs[0].onLoad.call(pageCtx, {});
        await flush();
        let latestRoot: any = pageCtx.data.root;
        expect(collectText(latestRoot).join("")).toContain("Hello Solid WeApp");
        expect(collectText(latestRoot).join("")).toContain("count: 0");
        expect(collectText(latestRoot)).toEqual(expect.arrayContaining(["signal", "event", "ref"]));

        const button = findNode(latestRoot, "button");
        expect(button?.sid).toBeTruthy();

        pageConfigs[0].eh({
            type: "tap",
            currentTarget: { dataset: { sid: button.sid } },
            target: { dataset: { sid: button.sid } }
        });
        await flush();

        latestRoot = pageCtx.data.root;
        expect(collectText(latestRoot).join("")).toContain("count: 1");
        expect(collectText(latestRoot).join("")).toContain("mutable");
    });

    it("builds multiple pages with shared mini chunks and isolated page data", async () => {
        resetRuntimeGlobals();
        const cwd = await createMultiPageProject();
        const ctx = await build({ cwd });
        const dist = path.join(cwd, "dist");

        await expectDistFiles(dist, [
            "app.js",
            "app.json",
            "runtime.js",
            "common.js",
            "base.wxml",
            "utils.wxs",
            "pages/index/index.js",
            "pages/index/index.json",
            "pages/index/index.wxml",
            "pages/detail/detail.js",
            "pages/detail/detail.json",
            "pages/detail/detail.wxml"
        ]);
        expect(ctx.commonChunks).toEqual(["runtime", "common"]);

        const rootJsFiles = (await fs.readdir(dist)).filter((file) => file.endsWith(".js")).sort();
        expect(rootJsFiles).toEqual(["app.js", "common.js", "runtime.js"]);

        const appJs = await fs.readFile(path.join(dist, "app.js"), "utf8");
        const appJson = JSON.parse(await fs.readFile(path.join(dist, "app.json"), "utf8"));
        const indexJs = await fs.readFile(path.join(dist, "pages/index/index.js"), "utf8");
        const detailJs = await fs.readFile(path.join(dist, "pages/detail/detail.js"), "utf8");
        const indexJson = JSON.parse(
            await fs.readFile(path.join(dist, "pages/index/index.json"), "utf8")
        );
        const detailJson = JSON.parse(
            await fs.readFile(path.join(dist, "pages/detail/detail.json"), "utf8")
        );
        const indexWxml = await fs.readFile(path.join(dist, "pages/index/index.wxml"), "utf8");
        const detailWxml = await fs.readFile(path.join(dist, "pages/detail/detail.wxml"), "utf8");
        const runtimeJs = await fs.readFile(path.join(dist, "runtime.js"), "utf8");
        const commonJs = await fs.readFile(path.join(dist, "common.js"), "utf8");

        expect(appJson.pages).toEqual(["pages/index/index", "pages/detail/detail"]);
        expect(indexJson).toMatchObject({
            usingComponents: {},
            navigationBarTitleText: "Index Page"
        });
        expect(detailJson).toMatchObject({
            usingComponents: {},
            navigationBarTitleText: "Detail Page",
            enableShareAppMessage: true
        });
        expect(indexWxml).toContain('<import src="../../base.wxml"/>');
        expect(detailWxml).toContain('<import src="../../base.wxml"/>');
        expect(appJs).toContain('require("./runtime.js");');
        expect(appJs).toContain('require("./common.js");');
        expect(indexJs).toContain('require("../../runtime.js");');
        expect(indexJs).toContain('require("../../common.js");');
        expect(detailJs).toContain('require("../../runtime.js");');
        expect(detailJs).toContain('require("../../common.js");');
        expect(commonJs).toContain('wx["webpackJsonp"]');
        expect(indexJs).toContain('wx["webpackJsonp"]');
        expect(detailJs).toContain('wx["webpackJsonp"]');
        expect(runtimeJs).toContain("chunkLoadingGlobal.push");
        expect(indexJs).not.toContain('node_modules/solid-js/dist/solid.js"(');
        expect(detailJs).not.toContain('node_modules/solid-js/dist/solid.js"(');
        expect(commonJs).toContain('node_modules/solid-js/dist/solid.js"(');
        expect(commonJs).toContain('packages/runtime/dist/dom.js"(');

        const appConfigs: any[] = [];
        const pageConfigs: any[] = [];
        vi.stubGlobal("wx", globalThis);
        vi.stubGlobal("App", (config: any) => {
            appConfigs.push(config);
            return config;
        });
        vi.stubGlobal("Page", (config: any) => {
            pageConfigs.push(config);
            return config;
        });

        require(path.join(dist, "app.js"));
        require(path.join(dist, "pages/index/index.js"));
        require(path.join(dist, "pages/detail/detail.js"));

        expect(appConfigs).toHaveLength(1);
        expect(pageConfigs).toHaveLength(2);

        const indexCtx = miniPageCtx();
        const detailCtx = miniPageCtx();

        pageConfigs[0].onLoad.call(indexCtx, {});
        pageConfigs[1].onLoad.call(detailCtx, {});
        await flush();

        expect(collectText(indexCtx.data.root).join("")).toContain("Index page ready");
        expect(collectText(detailCtx.data.root).join("")).toContain("Detail page ready");
        expect(collectText(indexCtx.data.root).join("")).not.toContain("Detail page ready");
        expect(collectText(detailCtx.data.root).join("")).not.toContain("Index page ready");
    });

    it("emits entry WXSS and transforms Tailwind CSS v3 classes", async () => {
        const cwd = await createCssProject();
        await build({ cwd });
        const dist = path.join(cwd, "dist");

        await expectDistFiles(dist, ["app.wxss", "common.wxss", "pages/index/index.wxss"]);

        const appWxss = await fs.readFile(path.join(dist, "app.wxss"), "utf8");
        const commonWxss = await fs.readFile(path.join(dist, "common.wxss"), "utf8");
        const pageWxss = await fs.readFile(path.join(dist, "pages/index/index.wxss"), "utf8");
        const pageJs = await fs.readFile(path.join(dist, "pages/index/index.js"), "utf8");
        const escapedArbitraryClass = escape("min-h-[12rem]");

        expect(appWxss).toBe('@import "common.wxss";\n');
        expect(commonWxss).toContain(".app-static");
        expect(commonWxss).toContain(".px-4");
        expect(commonWxss).toContain("padding-left: 1rem");
        expect(commonWxss).toContain(`.${escapedArbitraryClass}`);
        expect(commonWxss).toContain("min-height: 12rem");
        expect(commonWxss).not.toContain("rpx");
        expect(pageWxss).toContain(".page-local");
        expect(pageWxss).toContain("color: #123456");
        expect(pageJs).toContain(`page-local ${escapedArbitraryClass} px-4`);
    });

    it("updates Tailwind WXSS when source classes or config change in watch mode", async () => {
        const cwd = await createCssProject();
        const appConfig = await loadUserConfig(cwd, "src/app.config.js");
        const ctx = createMiniCompilerContext({ cwd, appConfig });
        for (const page of ctx.pages) {
            ctx.filesConfig.set(page, await loadPageConfig(ctx.sourceRoot, page));
        }

        const watching = await runRspack(ctx, true);
        const appWxss = path.join(cwd, "dist/app.wxss");
        const commonWxss = path.join(cwd, "dist/common.wxss");
        const pageSource = path.join(cwd, "src/pages/index/index.tsx");
        const tailwindConfig = path.join(cwd, "tailwind.config.cjs");
        const contentGlob = path.join(cwd, "src/**/*.{ts,tsx}").replaceAll(path.sep, "/");

        try {
            await waitForFileContent(appWxss, (content) => content === '@import "common.wxss";\n');
            await waitForFileContent(commonWxss, (content) => content.includes(".px-4"));
            const appWxssMtime = (await fs.stat(appWxss)).mtimeMs;
            await fs.writeFile(
                pageSource,
                `import './index.css'
export default function Index() {
  return <view class="page-local min-h-[12rem] px-4 mt-7">Styled</view>
}
`
            );
            await waitForFileContent(commonWxss, (content) => content.includes(".mt-7"));
            expect((await fs.stat(appWxss)).mtimeMs).toBe(appWxssMtime);

            await fs.writeFile(
                tailwindConfig,
                `module.exports = {
  content: [${JSON.stringify(contentGlob)}],
  safelist: ['pb-9'],
  corePlugins: { preflight: false }
}
`
            );
            await waitForFileContent(commonWxss, (content) => content.includes(".pb-9"));
            expect((await fs.stat(appWxss)).mtimeMs).toBe(appWxssMtime);
        } finally {
            await new Promise<void>((resolve) => watching?.close(() => resolve()));
            await delay(200);
        }
    });

    it("keeps Rspack hot update code out of page and runtime output when hot is enabled", async () => {
        resetRuntimeGlobals();
        const cwd = await createTempProject();
        const ctx = await build({ cwd, hot: true });
        const dist = path.join(cwd, "dist");

        expect(ctx.hot).toBe(true);

        const appJs = await fs.readFile(path.join(dist, "app.js"), "utf8");
        const pageJs = await fs.readFile(path.join(dist, "pages/index/index.js"), "utf8");
        const runtimeJs = await fs.readFile(path.join(dist, "runtime.js"), "utf8");

        expect(appJs).toContain('require("./runtime.js");');
        expect(appJs).toContain('require("./common.js");');
        expect(pageJs).toContain('require("../../runtime.js");');
        expect(pageJs).toContain('require("../../common.js");');
        expect(pageJs).not.toContain("__webpack_require__.c || {};");
        expect(runtimeJs).toContain("miniHMRCallback");
        expect(runtimeJs).not.toContain("hot-update.js");
        expect(runtimeJs).not.toContain("__webpack_require__.hmrC");
    });

    it("keeps HMR disabled for ordinary builds even when compileHotReLoad is true", async () => {
        resetRuntimeGlobals();
        const cwd = await createTempProject({
            projectPrivateConfig: { setting: { compileHotReLoad: true } }
        });
        const ctx = await build({ cwd });
        const pageJs = await fs.readFile(path.join(cwd, "dist/pages/index/index.js"), "utf8");

        expect(ctx.hot).toBe(false);
        expect(pageJs).not.toContain("__webpack_require__.c || {};");
    });

    it("does not rewrite unchanged mini assets on repeated emits", async () => {
        resetRuntimeGlobals();
        const cwd = await createTempProject();
        await build({ cwd });
        const appJson = path.join(cwd, "dist/app.json");
        const firstStat = await fs.stat(appJson);

        await delay(50);
        await build({ cwd });

        const secondStat = await fs.stat(appJson);
        expect(secondStat.mtimeMs).toBe(firstStat.mtimeMs);
    });

    it("prefers project.private.config.json over project.config.json for mini HMR settings", async () => {
        const cwd = await fs.mkdtemp(path.join(repoRoot, ".tmp-rspack-test-"));
        tempRoots.push(cwd);

        await fs.writeFile(
            path.join(cwd, "project.config.json"),
            '{"setting":{"compileHotReLoad":false}}\n'
        );
        await fs.writeFile(
            path.join(cwd, "project.private.config.json"),
            '{"setting":{"compileHotReLoad":true}}\n'
        );

        await expect(loadMiniProjectConfig(cwd)).resolves.toMatchObject({
            setting: { compileHotReLoad: true }
        });
    });

    it("does not inject page HMR cleanup from the page loader", () => {
        const pageLoader = require(path.join(repoRoot, "packages/rspack-runner/loaders/page.cjs"));
        const resourcePath = path.join(repoRoot, "src/pages/index/index.tsx");
        const source = "export default function Index() { return null }";

        const cold = pageLoader.call(loaderContext(resourcePath, false), source);
        const hot = pageLoader.call(loaderContext(resourcePath, true), source);

        expect(cold).not.toContain("__webpack_require__.c || {};");
        expect(hot).not.toContain("__webpack_require__.c || {};");
    });
});

async function createTempProject(options: { projectPrivateConfig?: Record<string, unknown> } = {}) {
    const cwd = await fs.mkdtemp(path.join(repoRoot, ".tmp-rspack-test-"));
    tempRoots.push(cwd);

    await fs.mkdir(path.join(cwd, "src/pages/index"), { recursive: true });
    await fs.writeFile(path.join(cwd, "package.json"), '{"type":"commonjs"}\n');
    if (options.projectPrivateConfig) {
        await fs.writeFile(
            path.join(cwd, "project.private.config.json"),
            `${JSON.stringify(options.projectPrivateConfig, null, 2)}\n`
        );
    }
    await fs.writeFile(
        path.join(cwd, "src/app.config.js"),
        `module.exports = {
  pages: ['pages/index/index']
}
`
    );
    await fs.writeFile(
        path.join(cwd, "src/app.tsx"),
        `export default function App() {
  return null
}
`
    );
    await fs.writeFile(
        path.join(cwd, "src/pages/index/index.tsx"),
        `import { createSignal } from 'solid-js'
import { createMutable } from 'solid-js/store'
import type { TaroElement } from '@taro-solid-weapp/runtime'

export default function Index() {
  const [count, setCount] = createSignal(0)
  const state = createMutable({ items: ['signal', 'event', 'ref'] })
  let boxRef: TaroElement | undefined

  const touchRef = () => {
    boxRef?.setAttribute('data-ref-ready', 'yes')
    state.items.push('mutable')
    setCount(count() + 1)
  }

  return (
    <view class="page" ref={boxRef}>
      <text>Hello Solid WeApp</text>
      <button onTap={touchRef}>count: {count()}</button>
      <view>
        {state.items.map((item) => <text>{item}</text>)}
      </view>
    </view>
  )
}
`
    );
    await fs.writeFile(
        path.join(cwd, "src/pages/index/index.config.js"),
        `module.exports = {
  navigationBarTitleText: 'Hello Solid'
}
`
    );

    return cwd;
}

function loaderContext(resourcePath: string, hot: boolean) {
    return {
        resourcePath,
        getOptions() {
            return {
                pages: {
                    "pages/index/index": {
                        navigationBarTitleText: "Hello Solid"
                    }
                },
                loaderMeta: {},
                hot
            };
        }
    };
}

async function createMultiPageProject() {
    const cwd = await fs.mkdtemp(path.join(repoRoot, ".tmp-rspack-test-"));
    tempRoots.push(cwd);

    await fs.mkdir(path.join(cwd, "src/pages/index"), { recursive: true });
    await fs.mkdir(path.join(cwd, "src/pages/detail"), { recursive: true });
    await fs.writeFile(path.join(cwd, "package.json"), '{"type":"commonjs"}\n');
    await fs.writeFile(
        path.join(cwd, "src/app.config.js"),
        `module.exports = {
  pages: ['pages/index/index', 'pages/detail/detail']
}
`
    );
    await fs.writeFile(
        path.join(cwd, "src/app.tsx"),
        `export default function App() {
  return null
}
`
    );
    await fs.writeFile(
        path.join(cwd, "src/pages/index/index.tsx"),
        `export default function Index() {
  return <view><text>Index page ready</text></view>
}
`
    );
    await fs.writeFile(
        path.join(cwd, "src/pages/index/index.config.js"),
        `module.exports = {
  navigationBarTitleText: 'Index Page'
}
`
    );
    await fs.writeFile(
        path.join(cwd, "src/pages/detail/detail.tsx"),
        `export default function Detail() {
  return <view><text>Detail page ready</text></view>
}
`
    );
    await fs.writeFile(
        path.join(cwd, "src/pages/detail/detail.config.js"),
        `module.exports = {
  navigationBarTitleText: 'Detail Page',
  enableShareAppMessage: true
}
`
    );

    return cwd;
}

function miniPageCtx() {
    return {
        data: {} as Record<string, unknown>,
        setData: vi.fn(function (this: any, data: Record<string, unknown>, cb?: () => void) {
            applySetData(this.data, data);
            cb?.();
        })
    } as any;
}

function applySetData(target: Record<string, unknown>, data: Record<string, unknown>) {
    for (const [path, value] of Object.entries(data)) {
        const tokens = parseDataPath(path);
        if (tokens.length <= 1) {
            target[path] = value;
            continue;
        }

        let current: any = target;
        for (let index = 0; index < tokens.length - 1; index += 1) {
            const token = tokens[index];
            const nextToken = tokens[index + 1];
            current[token] ??= typeof nextToken === "number" ? [] : {};
            current = current[token];
        }
        current[tokens[tokens.length - 1]] = value;
    }
}

function parseDataPath(path: string) {
    const tokens: Array<string | number> = [];
    path.replace(
        /([^[.\]]+)|\[(\d+)\]/g,
        (_match, key: string | undefined, index: string | undefined) => {
            tokens.push(index == null ? key! : Number(index));
            return "";
        }
    );
    return tokens;
}

async function expectDistFiles(dist: string, files: string[]) {
    await Promise.all(
        files.map(async (file) => {
            await expect(fileExists(path.join(dist, file)), file).resolves.toBe(true);
        })
    );
}

async function fileExists(file: string) {
    try {
        await fs.access(file);
        return true;
    } catch {
        return false;
    }
}

function collectText(root: any): string[] {
    if (!root) return [];
    const own = root.nn === "#text" ? [String(root.v)] : [];
    return own.concat(...(root.cn ?? []).map(collectText));
}

function findNode(root: any, name: string): any {
    if (!root) return null;
    if (root.nn === name) return root;
    for (const child of root.cn ?? []) {
        const found = findNode(child, name);
        if (found) return found;
    }
    return null;
}

function flush() {
    return new Promise((resolve) => setTimeout(resolve, 0));
}

async function createCssProject() {
    const cwd = await fs.mkdtemp(path.join(repoRoot, ".tmp-rspack-test-"));
    tempRoots.push(cwd);
    const contentGlob = path.join(cwd, "src/**/*.{ts,tsx}").replaceAll(path.sep, "/");

    await fs.mkdir(path.join(cwd, "src/pages/index"), { recursive: true });
    await fs.writeFile(path.join(cwd, "package.json"), '{"type":"commonjs"}\n');
    await fs.writeFile(
        path.join(cwd, "tailwind.config.cjs"),
        `module.exports = {
  content: [${JSON.stringify(contentGlob)}],
  corePlugins: { preflight: false }
}
`
    );
    await fs.writeFile(
        path.join(cwd, "src/app.config.js"),
        `module.exports = { pages: ['pages/index/index'] }
`
    );
    await fs.writeFile(
        path.join(cwd, "src/app.tsx"),
        `import './app.css'
export default function App() { return null }
`
    );
    await fs.writeFile(
        path.join(cwd, "src/app.css"),
        `@tailwind base;
@tailwind components;
@tailwind utilities;

.app-static { display: block; }
`
    );
    await fs.writeFile(
        path.join(cwd, "src/pages/index/index.tsx"),
        `import './index.css'
export default function Index() {
  return <view class="page-local min-h-[12rem] px-4">Styled</view>
}
`
    );
    await fs.writeFile(
        path.join(cwd, "src/pages/index/index.css"),
        `.page-local { color: #123456; }
`
    );

    return cwd;
}

function delay(ms: number) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForFileContent(
    file: string,
    predicate: (content: string) => boolean,
    timeout = 10_000
) {
    const startedAt = Date.now();
    while (Date.now() - startedAt < timeout) {
        try {
            const content = await fs.readFile(file, "utf8");
            if (predicate(content)) return content;
        } catch {
            // The initial watch build may not have emitted the file yet.
        }
        await delay(50);
    }
    throw new Error(`Timed out waiting for ${file}`);
}

function resetRuntimeGlobals() {
    for (const key of [
        "__solidWeappCurrent",
        "__solidWeappDocument",
        "__solidWeappHooks",
        "__solidWeappPageInstances",
        "__solidWeappIdSeed",
        "webpackJsonp"
    ]) {
        delete (globalThis as Record<string, unknown>)[key];
    }
}
