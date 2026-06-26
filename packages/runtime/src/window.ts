import { document } from "./dom.js";

type ContextAction = "init" | "restore" | "recover" | "destroy";

export const window = {
    document,
    navigator: { userAgent: "solid-weapp" },
    location: { href: "", pathname: "" },
    history: { length: 0 },
    __taroAppConfig: {},
    trigger(_action: ContextAction, _path: string) {}
};

export const taroWindowProvider = window;
