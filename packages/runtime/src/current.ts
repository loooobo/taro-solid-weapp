export interface CurrentState {
    app: RuntimeApp | null;
    page: MiniInstance | null;
    router: CurrentRouter | null;
}

export interface RuntimeComponent {
    (props?: Record<string, unknown>): unknown;
    [key: string]: unknown;
}

export interface RuntimeApp {
    mount(component: RuntimeComponent, id: string, cb?: () => void, mpCtx?: MiniInstance): void;
    unmount(id: string, cb?: () => void): void;
    [key: string]: unknown;
}

export interface MiniInstance {
    data?: Record<string, unknown>;
    config?: Record<string, unknown>;
    setData?: (data: Record<string, unknown>, cb?: () => void) => void;
    getPageId?: () => string | number;
    $taroPath?: string;
    $taroParams?: Record<string, unknown>;
    [key: string]: unknown;
}

export interface CurrentRouter {
    params: Record<string, unknown>;
    path: string;
    $taroPath: string;
}

const globalKey = "__solidWeappCurrent";
const shared = globalThis as typeof globalThis & { [globalKey]?: CurrentState };

// App and pages are separate Rspack entries today, so module-level state would
// be duplicated. Keep Current on globalThis until a shared runtime chunk exists.
export const Current: CurrentState = (shared[globalKey] ??= {
    app: null,
    page: null,
    router: null
});

export function getCurrentInstance() {
    return {
        app: Current.app,
        page: Current.page,
        router: Current.router
    };
}
