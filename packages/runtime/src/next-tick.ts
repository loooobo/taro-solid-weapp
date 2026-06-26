export function nextTick(cb?: () => void) {
    const promise = Promise.resolve();
    if (cb) promise.then(cb);
    return promise;
}
