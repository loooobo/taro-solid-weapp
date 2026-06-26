const { normalizeDefaultExport } = require("./utils.cjs");

module.exports = function componentLoader(source) {
    const options = this.getOptions();
    const component = normalizeDefaultExport(source, options.fallbackName || "ComponentImpl");

    return `import { createComponentConfig } from '@taro-solid-weapp/runtime';
${component.source}
var inst = globalThis.Component(createComponentConfig(component, '${options.name}', { root: { cn: [] } }));
export default component;
`;
};
