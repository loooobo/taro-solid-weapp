export interface PageTemplateConfig {
    name: string;
    usingComponents?: Record<string, string>;
}

const commonEvents = [
    "tap",
    "longpress",
    "longtap",
    "touchstart",
    "touchmove",
    "touchend",
    "touchcancel",
    "touchforcechange",
    "transitionend",
    "animationstart",
    "animationiteration",
    "animationend",
    "input",
    "focus",
    "blur",
    "confirm",
    "linechange",
    "keyboardheightchange",
    "change",
    "submit",
    "reset",
    "getuserinfo",
    "contact",
    "getphonenumber",
    "error",
    "load",
    "scroll",
    "scrolltoupper",
    "scrolltolower",
    "dragstart",
    "dragging",
    "dragend",
    "refresherpulling",
    "refresherrefresh",
    "refresherrestore",
    "refresherabort"
];

const componentAttrs: Record<string, string[]> = {
    view: [
        "hidden",
        "animation",
        "hoverClass",
        "hoverStopPropagation",
        "hoverStartTime",
        "hoverStayTime"
    ],
    text: ["hidden", "selectable", "userSelect", "space", "decode"],
    button: [
        "hidden",
        "size",
        "type",
        "plain",
        "disabled",
        "loading",
        "formType",
        "openType",
        "hoverClass",
        "hoverStopPropagation",
        "hoverStartTime",
        "hoverStayTime",
        "lang",
        "sessionFrom",
        "sendMessageTitle",
        "sendMessagePath",
        "sendMessageImg",
        "appParameter",
        "showMessageCard"
    ],
    input: [
        "hidden",
        "value",
        "type",
        "password",
        "placeholder",
        "placeholderStyle",
        "placeholderClass",
        "disabled",
        "maxlength",
        "cursorSpacing",
        "autoFocus",
        "focus",
        "confirmType",
        "confirmHold",
        "cursor",
        "selectionStart",
        "selectionEnd",
        "adjustPosition",
        "holdKeyboard",
        "alwaysEmbed",
        "safePasswordCertPath",
        "safePasswordLength",
        "safePasswordTimeStamp",
        "safePasswordNonce",
        "safePasswordSalt",
        "safePasswordCustomHash"
    ],
    textarea: [
        "hidden",
        "value",
        "placeholder",
        "placeholderStyle",
        "placeholderClass",
        "disabled",
        "maxlength",
        "autoFocus",
        "focus",
        "autoHeight",
        "fixed",
        "cursorSpacing",
        "cursor",
        "showConfirmBar",
        "selectionStart",
        "selectionEnd",
        "adjustPosition",
        "holdKeyboard",
        "disableDefaultPadding",
        "confirmType",
        "confirmHold",
        "adjustKeyboardTo"
    ],
    image: ["hidden", "src", "mode", "webp", "lazyLoad", "showMenuByLongpress"],
    "scroll-view": [
        "hidden",
        "scrollX",
        "scrollY",
        "upperThreshold",
        "lowerThreshold",
        "scrollTop",
        "scrollLeft",
        "scrollIntoView",
        "scrollWithAnimation",
        "enableBackToTop",
        "enableFlex",
        "scrollAnchoring",
        "refresherEnabled",
        "refresherThreshold",
        "refresherDefaultStyle",
        "refresherBackground",
        "refresherTriggered",
        "enhanced",
        "bounces",
        "showScrollbar",
        "pagingEnabled",
        "fastDeceleration",
        "type",
        "reverse",
        "usingSticky",
        "scrollIntoViewAlignment"
    ]
};

export class Template {
    readonly Adapter = {
        if: "wx:if",
        else: "wx:else",
        elseif: "wx:elif",
        for: "wx:for",
        forItem: "wx:for-item",
        forIndex: "wx:for-index",
        key: "wx:key",
        xs: "wxs",
        type: "weapp"
    };

    readonly supportXS = true;
    readonly components = ["view", "text", "button", "input", "textarea", "image", "scroll-view"];
    // WeChat WXML does not reliably expand self-recursive templates. Generate a
    // finite stack of node_N templates, matching Taro's non-recursive direction.
    readonly maxTemplateDepth = 16;

    buildXsTemplate(filePath = "./utils") {
        return `<wxs module="xs" src="${filePath}.wxs" />`;
    }

    buildBaseTemplate() {
        const templates = Array.from({ length: this.maxTemplateDepth }, (_, depth) => {
            const current = `node_${depth}`;
            const next = depth + 1 < this.maxTemplateDepth ? `node_${depth + 1}` : "";
            return this.buildNodeTemplate(current, next);
        }).join("\n");

        return `<template name="taro_tmpl">
  <block wx:for="{{root.cn}}" wx:key="sid">
    <template is="node_0" data="{{i:item}}" />
  </block>
</template>

${templates}
`;
    }

    buildPageTemplate(baseTempPath: string) {
        return `<import src="${baseTempPath}"/>
<template is="taro_tmpl" data="{{root:root}}" />
`;
    }

    buildUtilsWxs() {
        return `function noop(v) { return v }
module.exports = { noop: noop }
`;
    }

    buildPageJson(page: PageTemplateConfig, config: Record<string, unknown>) {
        return JSON.stringify(
            {
                usingComponents: page.usingComponents ?? {},
                ...config
            },
            null,
            2
        );
    }

    private buildNodeTemplate(templateName: string, nextTemplateName: string) {
        const cases = this.components
            .map((name) => this.buildComponentTemplate(name, nextTemplateName))
            .join("\n");
        return `<template name="${templateName}">
  <block wx:if="{{i.nn === '#text'}}">{{i.v}}</block>
${cases}
  <view wx:else ${this.buildAttrs("view")}>
${this.buildChildren(nextTemplateName)}
  </view>
</template>`;
    }

    private buildComponentTemplate(name: string, nextTemplateName: string) {
        const componentSpecificAttrs = componentAttrs[name] ?? [];
        const cleanAttrs = this.buildAttrs(name);
        // The all-attrs branch is only for nodes carrying multiple component attrs.
        const attrs = this.buildAttrs(name, componentSpecificAttrs);
        // Generate narrow single-attr branches so common cases like openType do
        // not pull in unrelated empty hover-class/send-message attrs in DevTools.
        const singleAttrTemplates = componentSpecificAttrs
            .map((attr) =>
                this.buildComponentTemplateVariant(
                    name,
                    `i.ha === '${attr}'`,
                    this.buildAttrs(name, [attr]),
                    nextTemplateName
                )
            )
            .join("");
        const hasComponentAttrs = !!componentSpecificAttrs.length;
        // Nodes without component attrs use a clean branch. WXML does not support
        // omitting an attribute just because its interpolation value is undefined.
        const cleanCondition = hasComponentAttrs ? ` && !i.ha` : "";

        if (name === "text") {
            return `  <text wx:elif="{{i.nn === 'text'${cleanCondition}}}" ${cleanAttrs}>
${this.buildChildren(nextTemplateName)}
  </text>${singleAttrTemplates}${
      hasComponentAttrs
          ? `
  <text wx:elif="{{i.nn === 'text'}}" ${attrs}>
${this.buildChildren(nextTemplateName)}
  </text>`
          : ""
  }`;
        }

        if (isVoidComponent(name)) {
            return `  <${name} wx:elif="{{i.nn === '${name}'${cleanCondition}}}" ${cleanAttrs} />${singleAttrTemplates}${
                hasComponentAttrs
                    ? `
  <${name} wx:elif="{{i.nn === '${name}'}}" ${attrs} />`
                    : ""
            }`;
        }

        return `  <${name} wx:elif="{{i.nn === '${name}'${cleanCondition}}}" ${cleanAttrs}>
${this.buildChildren(nextTemplateName)}
  </${name}>${singleAttrTemplates}${
      hasComponentAttrs
          ? `
  <${name} wx:elif="{{i.nn === '${name}'}}" ${attrs}>
${this.buildChildren(nextTemplateName)}
  </${name}>`
          : ""
  }`;
    }

    // Helper for the narrow branches keyed by i.ha, e.g. openType -> only
    // open-type instead of the full button prop surface.
    private buildComponentTemplateVariant(
        name: string,
        condition: string,
        attrs: string,
        nextTemplateName: string
    ) {
        if (isVoidComponent(name)) {
            return `
  <${name} wx:elif="{{i.nn === '${name}' && ${condition}}}" ${attrs} />`;
        }

        return `
  <${name} wx:elif="{{i.nn === '${name}' && ${condition}}}" ${attrs}>
${this.buildChildren(nextTemplateName)}
  </${name}>`;
    }

    private buildAttrs(name: string, attrsToInclude: string[] = []) {
        const attrs = [
            'id="{{i.uid || i.sid}}"',
            'data-sid="{{i.sid}}"',
            'class="{{i.cl}}"',
            'style="{{i.st}}"',
            ...this.buildComponentAttrs(attrsToInclude),
            ...commonEvents.map((event) => `bind${event}="eh"`)
        ];
        return attrs.join(" ");
    }

    private buildComponentAttrs(attrs: string[]) {
        return attrs.map((attr) => `${toWeappAttr(attr)}="{{i.${attr}}}"`);
    }

    private buildChildren(nextTemplateName: string) {
        if (!nextTemplateName) return '    <block wx:for="{{i.cn}}" wx:key="sid"></block>';
        return `    <block wx:for="{{i.cn}}" wx:key="sid">
      <template is="${nextTemplateName}" data="{{i:item}}" />
    </block>`;
    }
}

function toWeappAttr(name: string) {
    return name.replace(/[A-Z]/g, (char) => `-${char.toLowerCase()}`);
}

function isVoidComponent(name: string) {
    return name === "input" || name === "textarea" || name === "image";
}
