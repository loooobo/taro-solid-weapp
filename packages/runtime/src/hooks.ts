export type HookCallback = (...args: unknown[]) => unknown;

class Hooks {
    private readonly taps = new Map<string, HookCallback[]>();

    tap(name: string, cb: HookCallback) {
        const list = this.taps.get(name) ?? [];
        list.push(cb);
        this.taps.set(name, list);
    }

    call<T = unknown>(name: string, ...args: unknown[]) {
        const list = this.taps.get(name);
        if (!list?.length) return undefined;
        let result: unknown;
        for (const cb of list) {
            const next = cb(...args);
            if (next !== undefined) result = next;
        }
        return result as T | undefined;
    }

    clear() {
        this.taps.clear();
    }
}

const globalKey = "__solidWeappHooks";
const shared = globalThis as typeof globalThis & { [globalKey]?: Hooks };

// Hooks must be shared by app.js and page.js bundles; otherwise page loaders
// would not see lifecycle hooks registered during app startup.
export const hooks = (shared[globalKey] ??= new Hooks());

hooks.tap("getMiniLifecycleImpl", () => ({
    app: ["onLaunch", "onShow", "onHide"],
    page: [
        "onLoad",
        "onUnload",
        "onReady",
        "onShow",
        "onHide",
        [],
        ["onShareAppMessage", "onShareTimeline"]
    ],
    component: ["attached", "detached"]
}));

hooks.tap("getLifecycle", (instance, lifecycle) => {
    if (!isRecord(instance) || typeof lifecycle !== "string") return undefined;
    return instance[lifecycle];
});

function isRecord(value: unknown): value is Record<string, unknown> {
    return !!value && typeof value === "object";
}
