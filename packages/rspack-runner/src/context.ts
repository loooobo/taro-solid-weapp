import path from "node:path";

export interface MiniCompilerContext {
    cwd: string;
    sourceRoot: string;
    outputRoot: string;
    appEntry: string;
    appConfig: Record<string, any>;
    hot: boolean;
    pages: string[];
    filesConfig: Map<string, Record<string, any>>;
    nativeComponents: Map<string, Record<string, string>>;
    commonChunks: string[];
    fileType: {
        templ: ".wxml";
        style: ".wxss";
        config: ".json";
        script: ".js";
        xs: ".wxs";
    };
    getScriptPath(name: string): string;
    getTemplatePath(name: string): string;
    getConfigPath(name: string): string;
}

export function createMiniCompilerContext(options: {
    cwd: string;
    sourceRoot?: string;
    outputRoot?: string;
    appConfig: Record<string, any>;
    hot?: boolean;
}): MiniCompilerContext {
    const sourceRoot = path.resolve(options.cwd, options.sourceRoot ?? "src");
    const outputRoot = path.resolve(options.cwd, options.outputRoot ?? "dist");
    const pages = options.appConfig.pages ?? [];

    return {
        cwd: options.cwd,
        sourceRoot,
        outputRoot,
        appEntry: path.join(sourceRoot, "app.tsx"),
        appConfig: options.appConfig,
        hot: options.hot ?? false,
        pages,
        filesConfig: new Map(),
        nativeComponents: new Map(),
        commonChunks: [],
        fileType: {
            templ: ".wxml",
            style: ".wxss",
            config: ".json",
            script: ".js",
            xs: ".wxs"
        },
        getScriptPath(name) {
            return path.join(outputRoot, `${name}.js`);
        },
        getTemplatePath(name) {
            return path.join(outputRoot, `${name}.wxml`);
        },
        getConfigPath(name) {
            return path.join(outputRoot, `${name}.json`);
        }
    };
}
