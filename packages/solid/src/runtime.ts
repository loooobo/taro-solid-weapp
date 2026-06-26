import {
    Current,
    document,
    hooks,
    injectPageInstance,
    MiniInstance,
    PAGE_INIT,
    perf,
    RuntimeApp,
    RuntimeComponent,
    TaroRootElement
} from "@taro-solid-weapp/runtime";
import { batch } from "solid-js/dist/solid.js";
import { dispose, render } from "./reconciler.js";

type SolidComponent = RuntimeComponent;

type MiniLifecycleImpl = {
    app: [string, string, string];
};

export function getLoaderMeta() {
    return {
        importFrameworkStatement: "",
        mockAppStatement: "function App(props) { return null }",
        frameworkArgs: "config",
        creator: "createSolidApp",
        creatorLocation: "@taro-solid-weapp/solid/runtime",
        importFrameworkName: "",
        extraImportForWeb: "",
        execBeforeCreateWebApp: ""
    };
}

export function setReconciler() {
    hooks.tap("batchedEventUpdates", (cb) => {
        if (typeof cb === "function") batch(cb as () => void);
    });
    hooks.tap("mergePageInstance", (prev, next) => {
        if (!isRecord(prev) || !isRecord(next) || "constructor" in prev) return;
        for (const key of Object.keys(prev)) {
            const prevList = Array.isArray(prev[key]) ? prev[key] : [prev[key]];
            const nextList = Array.isArray(next[key]) ? next[key] : next[key] ? [next[key]] : [];
            next[key] = nextList.concat(prevList);
        }
    });
}

export function createSolidApp(App: SolidComponent, config: Record<string, unknown> = {}) {
    setReconciler();

    const mounted = new Map<string, TaroRootElement>();
    const appRoot = document.getElementById<TaroRootElement>("app") ?? document.documentElement;
    const appRef: RuntimeApp = {
        mount(component: RuntimeComponent, id: string, cb?: () => void, mpCtx?: MiniInstance) {
            const root = document.createElement("root") as TaroRootElement;
            root.id = id;
            root.ctx = mpCtx ?? null;
            mounted.set(id, root);
            appRoot.appendChild(root);
            render(() => {
                // Page instances are keyed by the final $taroPath so lifecycle hooks
                // registered during render can be found by createPageConfig.
                injectPageInstance({ id, type: "page" }, id);
                return component({ tid: id });
            }, root);
            root.performUpdate(true, () => {
                perf.stop(PAGE_INIT);
                cb?.();
            });
        },
        unmount(id: string, cb?: () => void) {
            const root = mounted.get(id);
            if (root) {
                dispose(root);
                root.parentNode?.removeChild(root);
                mounted.delete(id);
            }
            batch(() => cb?.());
        }
    };

    render(() => App({ ref: appRef }), appRoot);

    const [ONLAUNCH, ONSHOW, ONHIDE] = hooks.call<MiniLifecycleImpl>("getMiniLifecycleImpl")!.app;
    const appObj = {
        config,
        mount: appRef.mount,
        unmount: appRef.unmount,
        [ONLAUNCH](options?: unknown) {
            triggerAppHook("onLaunch", options);
        },
        [ONSHOW](options?: unknown) {
            triggerAppHook("onShow", options);
        },
        [ONHIDE]() {
            triggerAppHook("onHide");
        },
        onError(error: string) {
            triggerAppHook("onError", error);
        }
    };

    function triggerAppHook(lifecycle: string, ...args: unknown[]) {
        const value = App[lifecycle];
        if (typeof value === "function") value(...args);
    }

    Current.app = appObj;
    return appObj;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return !!value && typeof value === "object";
}
