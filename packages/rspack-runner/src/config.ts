import fs from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

export async function loadUserConfig(cwd: string, file: string) {
  const configPath = path.resolve(cwd, file)
  const mod = await import(`${pathToFileURL(configPath).href}?t=${Date.now()}`)
  return mod.default ?? mod
}

export async function loadPageConfig(sourceRoot: string, page: string) {
  const base = path.join(sourceRoot, page)
  for (const ext of ['.config.js', '.config.mjs', '.config.cjs']) {
    const file = `${base}${ext}`
    try {
      await fs.access(file)
      const mod = await import(`${pathToFileURL(file).href}?t=${Date.now()}`)
      return mod.default ?? mod
    } catch {
      // keep looking
    }
  }
  return {}
}
