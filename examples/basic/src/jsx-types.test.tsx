import type { TaroElement } from "@taro-solid-weapp/runtime";

let elementRef: TaroElement | undefined;

const validElements = (
    <view
        id="root"
        class="page"
        className="page-alias"
        style={{ backgroundColor: "red", opacity: 0.5 }}
        dataset={{ itemId: 1 }}
        data-item-id={1}
        ref={elementRef}
        hoverClass="active"
        hoverStopPropagation
        onTap={(event) => event.stopPropagation()}
        onCatchTap={(event) => event.preventDefault()}>
        <text selectable userSelect space="nbsp" decode>
            typed text
        </text>
        <button
            size="mini"
            type="primary"
            formType="submit"
            openType="getPhoneNumber"
            lang="zh_CN"
            ref={(element) => element.setAttribute("data-ready", true)}>
            submit
        </button>
        <input
            type="safe-password"
            value="value"
            maxlength={20}
            confirmType="done"
            onInput={(event) => event.detail.value}
            onFocus={(event) => event.detail.height}
            onKeyboardHeightChange={(event) => event.detail.duration}
        />
        <textarea
            value="value"
            maxlength={140}
            autoHeight
            disableDefaultPadding
            confirmType="return"
            adjustKeyboardTo="cursor"
            onFocus={(event) => event.detail.height}
            onBlur={(event) => event.detail.cursor}
            onLineChange={(event) => event.detail.lineCount}
            onInput={(event) => event.detail.value}
            onKeyboardHeightChange={(event) => event.detail.duration}
        />
        <image
            src="logo.png"
            mode="aspectFit"
            lazyLoad
            onLoad={(event) => event.detail.width}
            onError={(event) => event.detail.errMsg}
        />
        <scroll-view
            scrollY
            upperThreshold={20}
            refresherDefaultStyle="black"
            type="list"
            scrollIntoViewAlignment="nearest"
            onScroll={(event) => event.detail.scrollTop}
            onDragEnd={(event) => event.detail.velocity}
        />
        <custom-element arbitrary="value" />
    </view>
);

void validElements;

// @ts-expect-error button size only accepts the supported WeApp values
const invalidButtonSize = <button size="large" />;
// @ts-expect-error text does not support button-only properties
const invalidTextProperty = <text openType="share" />;
// @ts-expect-error maxlength must be numeric
const invalidInputMaxlength = <input maxlength="20" />;
// @ts-expect-error textarea maxlength must be numeric
const invalidTextareaMaxlength = <textarea maxlength="140" />;
// @ts-expect-error textarea confirmType only accepts supported keyboard actions
const invalidTextareaConfirmType = <textarea confirmType="submit" />;
// @ts-expect-error textarea keyboard alignment only accepts cursor or bottom
const invalidTextareaKeyboardAlignment = <textarea adjustKeyboardTo="center" />;
// @ts-expect-error image mode must be a supported WeApp mode
const invalidImageMode = <image mode="cover" />;
// @ts-expect-error scroll-view thresholds must be numeric
const invalidScrollThreshold = <scroll-view upperThreshold="20" />;

void invalidButtonSize;
void invalidTextProperty;
void invalidInputMaxlength;
void invalidTextareaMaxlength;
void invalidTextareaConfirmType;
void invalidTextareaKeyboardAlignment;
void invalidImageMode;
void invalidScrollThreshold;
