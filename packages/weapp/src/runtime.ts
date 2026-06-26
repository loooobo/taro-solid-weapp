import { hooks } from "@taro-solid-weapp/runtime";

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

export {};
