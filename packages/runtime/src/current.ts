export interface CurrentState {
  app: any
  page: any
  router: any
}

const globalKey = '__solidWeappCurrent'
const shared = globalThis as typeof globalThis & { [globalKey]?: CurrentState }

// App and pages are separate Rspack entries today, so module-level state would
// be duplicated. Keep Current on globalThis until a shared runtime chunk exists.
export const Current: CurrentState = shared[globalKey] ??= {
  app: null,
  page: null,
  router: null
}

export function getCurrentInstance() {
  return {
    app: Current.app,
    page: Current.page,
    router: Current.router
  }
}
