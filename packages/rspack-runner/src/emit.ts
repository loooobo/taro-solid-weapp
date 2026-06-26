import { Template } from "@taro-solid-weapp/weapp";
import fs from "node:fs/promises";
import path from "node:path";
import type { MiniCompilerContext } from "./context.js";

export async function emitMiniAssets(ctx: MiniCompilerContext) {
    const template = new Template();
    await fs.mkdir(ctx.outputRoot, { recursive: true });

    await writeFileIfChanged(path.join(ctx.outputRoot, "base.wxml"), template.buildBaseTemplate());
    await writeFileIfChanged(path.join(ctx.outputRoot, "utils.wxs"), template.buildUtilsWxs());
    await writeFileIfChanged(
        path.join(ctx.outputRoot, "app.json"),
        JSON.stringify(ctx.appConfig, null, 2)
    );

    for (const page of ctx.pages) {
        const dir = path.join(ctx.outputRoot, path.dirname(page));
        await fs.mkdir(dir, { recursive: true });
        const pageConfig = ctx.filesConfig.get(page) ?? {};
        await writeFileIfChanged(
            ctx.getTemplatePath(page),
            template.buildPageTemplate(relativeTemplatePath(page))
        );
        await writeFileIfChanged(
            ctx.getConfigPath(page),
            template.buildPageJson({ name: page }, pageConfig)
        );
    }
}

async function writeFileIfChanged(file: string, content: string) {
    try {
        // Avoid touching stable JSON/WXML/WXS files during watch rebuilds; DevTools
        // may interpret unrelated mtime changes as a broader mini-program refresh.
        if ((await fs.readFile(file, "utf8")) === content) return;
    } catch {
        // Missing files are expected on the first build.
    }
    await fs.writeFile(file, content);
}

function relativeTemplatePath(page: string) {
    const depth = page.split("/").length - 1;
    return `${"../".repeat(depth)}base.wxml`;
}
