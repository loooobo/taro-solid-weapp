exports.normalizeDefaultExport = function normalizeDefaultExport(source, fallbackName) {
    let normalized = source;
    let hasComponent = false;

    normalized = normalized.replace(
        /export\s+default\s+function\s+([A-Za-z_$][\w$]*)\s*\(/,
        (_, name) => {
            hasComponent = true;
            return `function ${name}(`;
        }
    );

    if (hasComponent) {
        const match = source.match(/export\s+default\s+function\s+([A-Za-z_$][\w$]*)\s*\(/);
        return { source: `${normalized}\nconst component = ${match[1]};` };
    }

    normalized = normalized.replace(/export\s+default\s+([A-Za-z_$][\w$]*);?/, (_, name) => {
        hasComponent = true;
        return `const component = ${name};`;
    });
    if (hasComponent) return { source: normalized };

    normalized = normalized.replace(/export\s+default\s+/, () => {
        hasComponent = true;
        return "const component = ";
    });
    if (hasComponent) return { source: normalized };

    return {
        source: `${normalized}\nconst component = typeof ${fallbackName} !== 'undefined' ? ${fallbackName} : function ${fallbackName}(){ return null };`
    };
};
