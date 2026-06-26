import type { TaroElement, TaroEvent } from "@taro-solid-weapp/runtime";

export type WeappStyle = string | Record<string, string | number | null | undefined | false>;
export type WeappEvent<Detail = unknown> = Omit<TaroEvent, "detail"> & { detail: Detail };
export type WeappEventHandler<Detail = unknown> = (event: WeappEvent<Detail>) => unknown;
export type WeappRef = TaroElement | ((element: TaroElement) => void);

interface DataAttributes {
    [name: `data-${string}`]: unknown;
}

interface CatchEventAttributes {
    onCatchTap?: WeappEventHandler;
    catchTap?: WeappEventHandler;
}

export type StandardProps = DataAttributes &
    CatchEventAttributes & {
        id?: string;
        class?: string;
        className?: string;
        style?: WeappStyle;
        children?: unknown;
        key?: string | number;
        hidden?: boolean;
        animation?: Record<string, unknown>;
        dataset?: Record<string, unknown>;
        ref?: WeappRef;
        onTap?: WeappEventHandler;
        onLongPress?: WeappEventHandler;
        onLongTap?: WeappEventHandler;
        onTouchStart?: WeappEventHandler;
        onTouchMove?: WeappEventHandler;
        onTouchEnd?: WeappEventHandler;
        onTouchCancel?: WeappEventHandler;
        onTouchForceChange?: WeappEventHandler;
        onTransitionEnd?: WeappEventHandler;
        onAnimationStart?: WeappEventHandler;
        onAnimationIteration?: WeappEventHandler;
        onAnimationEnd?: WeappEventHandler;
    };

export type ViewProps = StandardProps & {
    hoverClass?: string;
    hoverStopPropagation?: boolean;
    hoverStartTime?: number;
    hoverStayTime?: number;
};

export type TextProps = StandardProps & {
    selectable?: boolean;
    userSelect?: boolean;
    space?: "ensp" | "emsp" | "nbsp";
    decode?: boolean;
};

export type ButtonOpenType =
    | "contact"
    | "share"
    | "getPhoneNumber"
    | "getRealtimePhoneNumber"
    | "getUserInfo"
    | "launchApp"
    | "openSetting"
    | "feedback"
    | "chooseAvatar"
    | "agreePrivacyAuthorization"
    | "getPhoneNumber|agreePrivacyAuthorization"
    | "getRealtimePhoneNumber|agreePrivacyAuthorization"
    | "getUserInfo|agreePrivacyAuthorization";

export type ButtonProps = StandardProps & {
    size?: "default" | "mini";
    type?: "primary" | "default" | "warn";
    plain?: boolean;
    disabled?: boolean;
    loading?: boolean;
    formType?: "submit" | "reset";
    openType?: ButtonOpenType;
    hoverClass?: string;
    hoverStopPropagation?: boolean;
    hoverStartTime?: number;
    hoverStayTime?: number;
    lang?: "en" | "zh_CN" | "zh_TW";
    sessionFrom?: string;
    sendMessageTitle?: string;
    sendMessagePath?: string;
    sendMessageImg?: string;
    appParameter?: string;
    showMessageCard?: boolean;
    onGetUserInfo?: WeappEventHandler<Record<string, unknown>>;
    onContact?: WeappEventHandler<Record<string, unknown>>;
    onGetPhoneNumber?: WeappEventHandler<Record<string, unknown>>;
    onError?: WeappEventHandler<Record<string, unknown>>;
};

export interface InputValueDetail {
    value: string;
}

export interface InputDetail extends InputValueDetail {
    cursor: number;
    keyCode: number;
}

export interface InputFocusDetail extends InputValueDetail {
    height: number;
}

export interface KeyboardHeightChangeDetail {
    height: number;
    duration: number;
}

export type InputProps = StandardProps & {
    value?: string;
    type?: "text" | "number" | "idcard" | "digit" | "safe-password" | "nickname";
    password?: boolean;
    placeholder?: string;
    placeholderStyle?: string;
    placeholderClass?: string;
    disabled?: boolean;
    maxlength?: number;
    cursorSpacing?: number;
    autoFocus?: boolean;
    focus?: boolean;
    confirmType?: "send" | "search" | "next" | "go" | "done";
    confirmHold?: boolean;
    cursor?: number;
    selectionStart?: number;
    selectionEnd?: number;
    adjustPosition?: boolean;
    holdKeyboard?: boolean;
    alwaysEmbed?: boolean;
    safePasswordCertPath?: string;
    safePasswordLength?: number;
    safePasswordTimeStamp?: number;
    safePasswordNonce?: string;
    safePasswordSalt?: string;
    safePasswordCustomHash?: string;
    onInput?: WeappEventHandler<InputDetail>;
    onFocus?: WeappEventHandler<InputFocusDetail>;
    onBlur?: WeappEventHandler<InputValueDetail>;
    onConfirm?: WeappEventHandler<InputValueDetail>;
    onKeyboardHeightChange?: WeappEventHandler<KeyboardHeightChangeDetail>;
};

export interface TextareaBlurDetail extends InputValueDetail {
    cursor: number;
}

export interface TextareaLineChangeDetail {
    height: number;
    heightRpx: number;
    lineCount: number;
}

export type TextareaProps = StandardProps & {
    value?: string;
    placeholder?: string;
    placeholderStyle?: string;
    placeholderClass?: string;
    disabled?: boolean;
    maxlength?: number;
    autoFocus?: boolean;
    focus?: boolean;
    autoHeight?: boolean;
    fixed?: boolean;
    cursorSpacing?: number;
    cursor?: number;
    showConfirmBar?: boolean;
    selectionStart?: number;
    selectionEnd?: number;
    adjustPosition?: boolean;
    holdKeyboard?: boolean;
    disableDefaultPadding?: boolean;
    confirmType?: "send" | "search" | "next" | "go" | "done" | "return";
    confirmHold?: boolean;
    adjustKeyboardTo?: "cursor" | "bottom";
    onFocus?: WeappEventHandler<InputFocusDetail>;
    onBlur?: WeappEventHandler<TextareaBlurDetail>;
    onLineChange?: WeappEventHandler<TextareaLineChangeDetail>;
    onInput?: WeappEventHandler<InputDetail>;
    onConfirm?: WeappEventHandler<InputValueDetail>;
    onKeyboardHeightChange?: WeappEventHandler<KeyboardHeightChangeDetail>;
};

export type ImageMode =
    | "scaleToFill"
    | "aspectFit"
    | "aspectFill"
    | "widthFix"
    | "heightFix"
    | "top"
    | "bottom"
    | "center"
    | "left"
    | "right"
    | "top left"
    | "top right"
    | "bottom left"
    | "bottom right";

export interface ImageLoadDetail {
    height: number | string;
    width: number | string;
}

export interface ImageErrorDetail {
    errMsg: string;
}

export type ImageProps = StandardProps & {
    src?: string;
    mode?: ImageMode;
    webp?: boolean;
    lazyLoad?: boolean;
    showMenuByLongpress?: boolean;
    onLoad?: WeappEventHandler<ImageLoadDetail>;
    onError?: WeappEventHandler<ImageErrorDetail>;
};

export interface ScrollDetail {
    scrollLeft: number;
    scrollTop: number;
    scrollHeight: number;
    scrollWidth: number;
    deltaX: number;
    deltaY: number;
    isDrag?: boolean;
}

export interface ScrollDragDetail {
    scrollLeft: number;
    scrollTop: number;
    velocity: number;
}

export type ScrollViewProps = StandardProps & {
    scrollX?: boolean;
    scrollY?: boolean;
    upperThreshold?: number;
    lowerThreshold?: number;
    scrollTop?: number;
    scrollLeft?: number;
    scrollIntoView?: string;
    scrollWithAnimation?: boolean;
    enableBackToTop?: boolean;
    enableFlex?: boolean;
    scrollAnchoring?: boolean;
    refresherEnabled?: boolean;
    refresherThreshold?: number;
    refresherDefaultStyle?: "black" | "white" | "none";
    refresherBackground?: string;
    refresherTriggered?: boolean;
    enhanced?: boolean;
    bounces?: boolean;
    showScrollbar?: boolean;
    pagingEnabled?: boolean;
    fastDeceleration?: boolean;
    type?: "list" | "custom" | "nested";
    reverse?: boolean;
    usingSticky?: boolean;
    scrollIntoViewAlignment?: "start" | "center" | "end" | "nearest";
    onScroll?: WeappEventHandler<ScrollDetail>;
    onScrollToUpper?: WeappEventHandler;
    onScrollToLower?: WeappEventHandler;
    onDragStart?: WeappEventHandler<ScrollDragDetail>;
    onDragging?: WeappEventHandler<ScrollDragDetail>;
    onDragEnd?: WeappEventHandler<ScrollDragDetail>;
    onRefresherPulling?: WeappEventHandler;
    onRefresherRefresh?: WeappEventHandler;
    onRefresherRestore?: WeappEventHandler;
    onRefresherAbort?: WeappEventHandler;
};

export interface WeappIntrinsicElements {
    [name: string]: any;
    view: ViewProps;
    text: TextProps;
    button: ButtonProps;
    input: InputProps;
    textarea: TextareaProps;
    image: ImageProps;
    "scroll-view": ScrollViewProps;
}
