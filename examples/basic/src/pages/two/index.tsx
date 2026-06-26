import type { TaroElement } from "@taro-solid-weapp/runtime";
import { createSignal, For } from "solid-js";
import { createMutable } from "solid-js/store";
import Test from "../Test2";

export default function Index() {
    const [count, setCount] = createSignal(0);
    let boxRef: TaroElement | undefined;

    const s = createMutable({
        list: ["signal", "event", "ref"]
    });

    return (
        <view class="page" ref={boxRef}>
            <text>Hello Solid WeApp</text>
            <button onTap={() => s.list.pop()}>test1</button>
            <button onTap={() => s.list.push("new item")}>test2</button>
            <button onTap={() => wx.navigateTo({ url: "/pages/two/index" })}>234567方法</button>

            {/* <view>count:{count()}</view> */}
            <Test show={count() % 2 === 0} />
            <view>
                <For each={s.list}>{(item) => <text>{item}</text>}</For>
            </view>
        </view>
    );
}
