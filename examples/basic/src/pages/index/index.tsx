import { createSignal } from 'solid-js'
import type { TaroElement } from '@taro-solid-weapp/runtime'

export default function Index() {
  const [count, setCount] = createSignal(0)
  let boxRef: TaroElement | undefined

  const touchRef = () => {
    boxRef?.setAttribute('data-ref-ready', 'yes')
    setCount(count() + 1)
  }

  return (
    <view class="page" ref={boxRef}>
      <text>Hello Solid WeApp</text>
      <button onTap={touchRef}>count: {count()}</button>
      <view>
        {['signal', 'event', 'ref'].map((item) => <text>{item}</text>)}
      </view>
    </view>
  )
}
