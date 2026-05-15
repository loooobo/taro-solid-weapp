import { createSignal, For, Show } from 'solid-js'
import type { TaroElement } from '@taro-solid-weapp/runtime'
import { createMutable } from 'solid-js/store'

export default function Index() {
  const [count, setCount] = createSignal(0)
  let boxRef: TaroElement | undefined

  const touchRef = () => {
    boxRef?.setAttribute('data-ref-ready', 'yes')
    setCount(count() + 1)
  }

  const s = createMutable({
    list: ['signal', 'event', 'ref']
  })

  return (
    <view class="page" ref={boxRef}>
      <text>Hello Solid WeApp</text>
      <button onTap={()=> s.list.pop()}>test</button>
      <button onTap={()=> s.list.push('new item')}>test</button>

      {/* <view>count:{count()}</view> */}
      <Test show={count() % 2 === 0}/>
      <view>
        <For each={s.list}>{(item) => <text>{item}</text>}</For>
      </view>
    </view>
  )
}

function Test(props:{show:boolean}) {
  return (
   <Show when={props.show}>
      <text>test</text>
    </Show>
  )
}
