import { loadMiniProjectConfig, loadPageConfig, loadUserConfig } from "./config.js";
import { createMiniCompilerContext } from "./context.js";
import { runRspack } from "./rspack.js";

export interface BuildOptions {
    cwd?: string;
    config?: string;
    sourceRoot?: string;
    outputRoot?: string;
    watch?: boolean;
    hot?: boolean;
}

export async function build(options: BuildOptions = {}) {
    const cwd = options.cwd ?? process.cwd();
    const appConfig = await loadUserConfig(cwd, options.config ?? "src/app.config.js");
    // Match Taro mini: dev HMR is controlled by WeChat project config in watch mode.
    // `options.hot` stays as an explicit test/debug override.
    const hot = options.hot ?? (await shouldEnableHotReload(cwd, options.watch));
    const ctx = createMiniCompilerContext({
        cwd,
        sourceRoot: options.sourceRoot,
        outputRoot: options.outputRoot,
        appConfig,
        hot
    });

    for (const page of ctx.pages) {
        ctx.filesConfig.set(page, await loadPageConfig(ctx.sourceRoot, page));
    }

    await runRspack(ctx, options.watch);
    return ctx;
}

async function shouldEnableHotReload(cwd: string, watch = false) {
    if (!watch) return false;
    const projectConfig = await loadMiniProjectConfig(cwd);
    return projectConfig.setting?.compileHotReLoad === true;
}

export { createMiniCompilerContext } from "./context.js";
