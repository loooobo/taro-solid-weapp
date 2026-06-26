import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

export async function loadUserConfig(cwd: string, file: string) {
    const configPath = path.resolve(cwd, file);
    const mod = await import(`${pathToFileURL(configPath).href}?t=${Date.now()}`);
    return mod.default ?? mod;
}

export async function loadPageConfig(sourceRoot: string, page: string) {
    const base = path.join(sourceRoot, page);
    for (const ext of [".config.js", ".config.mjs", ".config.cjs"]) {
        const file = `${base}${ext}`;
        try {
            await fs.access(file);
            const mod = await import(`${pathToFileURL(file).href}?t=${Date.now()}`);
            return mod.default ?? mod;
        } catch {
            // keep looking
        }
    }
    return {};
}

export async function loadMiniProjectConfig(cwd: string) {
    // WeChat DevTools stores user-local switches in project.private.config.json.
    // Taro reads the generated project config after merging; for this lite runner,
    // private config gets the same effective priority by being read first.
    for (const file of ["project.private.config.json", "project.config.json"]) {
        try {
            const content = await fs.readFile(path.join(cwd, file), "utf8");
            return JSON.parse(content) as Record<string, any>;
        } catch {
            // Taro treats the mini project config as optional for this behavior.
        }
    }
    return {};
}
