import { getCurrentInstance, type TaroElement } from "@taro-solid-weapp/runtime";
import { createSignal, For, Show } from "solid-js";
import { createMutable } from "solid-js/store";
import "./index.css";

export default function Index(props: any) {
    // const pages = getCurrentPages();
    const currentInstance = getCurrentInstance();
    // const pageInstance = getPageInstance();
    console.log(currentInstance);
    
    const [count, setCount] = createSignal(0);
    let boxRef: TaroElement | undefined;

    const s = createMutable({
        list: ["signal", "event", "ref"]
    });

    return (
        <view class="page min-h-[12rem] bg-slate-100 px-4" ref={boxRef}>
            <text class="page-title text-lg font-semibold text-slate-800">Hello Solid WeApp</text>
            <button onTap={() => s.list.pop()}>test1</button>
            <button onTap={() => s.list.push("new item")}>test2</button>
            <button onTap={() => wx.navigateTo({ url: "/pages/two/index" })}>test131</button>
            <textarea></textarea>

            {/* <view>count:{count()}</view> */}
            <Test show={count() % 2 === 0} />
            <view>
                <For each={s.list}>{(item) => <text>{item}</text>}</For>
            </view>
        </view>
    );
}

function Test(props: { show: boolean }) {
    return (
        <Show when={props.show}>
            <text>test</text>
        </Show>
    );
}
