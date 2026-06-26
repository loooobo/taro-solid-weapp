const { normalizeDefaultExport } = require("./utils.cjs");

module.exports = function appLoader(source) {
    const options = this.getOptions();
    const component = normalizeDefaultExport(source, "App");
    const runtimeImports = options.runtimePath.map((item) => `import '${item}';`).join("\n");
    const config = JSON.stringify(options.config ?? {});
    const loaderMeta = options.loaderMeta;

    return `${runtimeImports}
import { window } from '@taro-solid-weapp/runtime';
import { ${loaderMeta.creator} } from '${loaderMeta.creatorLocation}';
${component.source}
var config = ${config};
window.__taroAppConfig = config;
// Use globalThis.App so a user-defined function named App does not shadow the
// mini-program constructor inside the bundled module scope.
var inst = globalThis.App(${loaderMeta.creator}(component, ${loaderMeta.frameworkArgs}));
export default inst;
`;
};
