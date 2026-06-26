import { Current, MiniInstance, RuntimeComponent } from "./current.js";
import { eventHandler, MiniDataNode } from "./dom.js";
import { hooks } from "./hooks.js";
import { PAGE_INIT, perf } from "./perf.js";

const globalInstancesKey = "__solidWeappPageInstances";
const globalIdKey = "__solidWeappIdSeed";
const shared = globalThis as typeof globalThis & {
    [globalInstancesKey]?: Map<string, MiniInstance>;
    [globalIdKey]?: number;
};
const instances = (shared[globalInstancesKey] ??= new Map<string, MiniInstance>());
shared[globalIdKey] ??= 0;

type LifecycleFn = (this: MiniInstance, ...args: unknown[]) => unknown;
type PageConfigData = { root: { cn: MiniDataNode[] } };
type MiniLifecycleImpl = {
    app: [string, string, string];
    page: [string, string, string, string, string, string[], string[]];
    component: [string, string];
};
type PageObject = MiniInstance & {
    data: PageConfigData;
    config: Record<string, unknown>;
    eh: typeof eventHandler;
};
type ComponentObject = {
    data: PageConfigData;
    methods: { eh: typeof eventHandler };
    [key: string]: unknown;
};

// Instance ids must advance globally because app/page/component entries can be
// evaluated independently in the mini-program runtime.
function nextId() {
    shared[globalIdKey] = (shared[globalIdKey] ?? 0) + 1;
    return shared[globalIdKey];
}

export function injectPageInstance(inst: MiniInstance, id: string) {
    const prev = instances.get(id);
    hooks.call("mergePageInstance", prev, inst);
    instances.set(id, inst);
}

export function getPageInstance(id: string) {
    return instances.get(id);
}

export function removePageInstance(id: string) {
    instances.delete(id);
}

export function stringify(obj?: Record<string, unknown>) {
    if (!obj) return "";
    const value = Object.keys(obj)
        .map((key) => `${key}=${obj[key]}`)
        .join("&");
    return value ? `?${value}` : "";
}

export function getPath(id: string, options?: Record<string, unknown>) {
    const idx = id.indexOf("?");
    return `${idx > -1 ? id.slice(0, idx) : id}${stringify(options)}`;
}

export function safeExecute(path: string, lifecycle: string, ...args: unknown[]) {
    const instance = instances.get(path);
    if (!instance) return undefined;
    const func = hooks.call("getLifecycle", instance, lifecycle);
    if (Array.isArray(func)) return func.map((fn) => callLifecycle(fn, instance, args))[0];
    if (typeof func === "function") return callLifecycle(func, instance, args);
    return undefined;
}

export function createPageConfig(
    component: RuntimeComponent,
    pageName = `page_${nextId()}`,
    data: PageConfigData = { root: { cn: [] } },
    pageConfig: Record<string, unknown> = {}
) {
    const [ONLOAD, ONUNLOAD, ONREADY, ONSHOW, ONHIDE, LIFECYCLES, SIDE_EFFECT_LIFECYCLES] =
        getMiniLifecycleImpl().page;
    let loaded = Promise.resolve();
    let resolveLoaded = () => {};

    const config: PageObject = {
        data,
        config: pageConfig,
        [ONLOAD](this: MiniInstance, options: Record<string, unknown> = {}, cb?: () => void) {
            loaded = new Promise<void>((resolve) => {
                resolveLoaded = resolve;
            });
            perf.start(PAGE_INIT);
            Current.page = this;
            this.config = pageConfig;
            const uniqueOptions = { ...options, $taroTimestamp: Date.now() };
            const path = getPath(pageName, uniqueOptions);
            this.$taroPath = path;
            this.$taroParams = uniqueOptions;
            Current.router = { params: uniqueOptions, path: `/${pageName}`, $taroPath: path };
            // createSolidApp owns the actual Solid render root; page config only
            // supplies the mini page ctx so root.performUpdate can call setData.
            Current.app?.mount?.(
                component,
                path,
                () => {
                    const inst = getPageInstance(path);
                    if (inst) Object.assign(inst, component);
                    safeExecute(path, "onLoad", uniqueOptions);
                    resolveLoaded();
                    perf.stop(PAGE_INIT);
                    cb?.();
                },
                this
            );
        },
        [ONUNLOAD](this: MiniInstance) {
            const path = this.$taroPath;
            if (!path) return;
            safeExecute(path, "onUnload");
            Current.app?.unmount?.(path, () => removePageInstance(path));
        },
        [ONREADY](this: MiniInstance) {
            loaded.then(() =>
                this.$taroPath ? safeExecute(this.$taroPath, "onReady") : undefined
            );
        },
        [ONSHOW](this: MiniInstance, options: Record<string, unknown> = {}) {
            loaded.then(() => {
                Current.page = this;
                if (this.$taroPath) safeExecute(this.$taroPath, "onShow", options);
            });
        },
        [ONHIDE](this: MiniInstance) {
            if (this.$taroPath) safeExecute(this.$taroPath, "onHide");
            if (Current.page === this) Current.page = null;
        },
        eh: eventHandler
    };

    for (const lifecycle of LIFECYCLES as string[]) {
        config[lifecycle] = function (this: MiniInstance, ...args: unknown[]) {
            if (!this.$taroPath) return undefined;
            return safeExecute(this.$taroPath, lifecycle, ...args);
        };
    }

    for (const lifecycle of SIDE_EFFECT_LIFECYCLES as string[]) {
        if (
            component?.[lifecycle] ||
            pageConfig?.[lifecycle.replace(/^on/, "enable") as keyof typeof pageConfig]
        ) {
            config[lifecycle] = function (this: MiniInstance, ...args: unknown[]) {
                if (!this.$taroPath) return undefined;
                return safeExecute(this.$taroPath, lifecycle, ...args);
            };
        }
    }

    hooks.call("modifyPageObject", config);
    return config;
}

export function createComponentConfig(
    component: RuntimeComponent,
    componentName = `component_${nextId()}`,
    data: PageConfigData = { root: { cn: [] } }
) {
    const [ATTACHED, DETACHED] = getMiniLifecycleImpl().component;
    const config: ComponentObject = {
        data,
        [ATTACHED](this: MiniInstance) {
            const path = getPath(componentName, { id: this.getPageId?.() ?? nextId() });
            this.$taroPath = path;
            Current.app?.mount?.(component, path, undefined, this);
        },
        [DETACHED](this: MiniInstance) {
            Current.app?.unmount?.(this.$taroPath ?? componentName);
        },
        methods: { eh: eventHandler }
    };
    return config;
}

function getMiniLifecycleImpl() {
    return hooks.call<MiniLifecycleImpl>("getMiniLifecycleImpl")!;
}

function callLifecycle(func: unknown, instance: MiniInstance, args: unknown[]) {
    return (func as LifecycleFn).apply(instance, args);
}
