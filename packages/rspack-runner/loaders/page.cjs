const { normalizeDefaultExport } = require("./utils.cjs");

module.exports = function pageLoader(source) {
    const options = this.getOptions();
    const normalizedResource = this.resourcePath.replace(/\\/g, "/");
    const pageName =
        options.name ||
        Object.keys(options.pages || {}).find(
            (item) =>
                normalizedResource.endsWith(`${item}.tsx`) ||
                normalizedResource.endsWith(`${item}.ts`) ||
                normalizedResource.endsWith(`${item}.jsx`) ||
                normalizedResource.endsWith(`${item}.js`)
        );
    const pageConfig = options.config || (options.pages && options.pages[pageName]) || {};
    if (typeof options.loaderMeta?.modifyConfig === "function") {
        options.loaderMeta.modifyConfig(pageConfig, source);
    }
    const component = normalizeDefaultExport(source, options.fallbackName || "PageComponent");
    const config = JSON.stringify(pageConfig);

    return `import { createPageConfig } from '@taro-solid-weapp/runtime';
${component.source}
var config = ${config};
var taroOption = createPageConfig(component, '${pageName}', { root: { cn: [] } }, config || {});
// Match the App loader: Page is a mini-program global, not the page component.
var inst = globalThis.Page(taroOption);
export default component;
`;
};
