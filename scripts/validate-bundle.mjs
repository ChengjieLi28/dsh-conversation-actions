#!/usr/bin/env node
/**
 * Read-only pre-install validator for a local DSH plugin bundle (DSH 0.2.2-rc.5).
 * It checks the package manifest, bundle patch, compatibility, display metadata,
 * detail document, icon, and the plain-JS Client artifact WITHOUT installing,
 * using only the DSH libraries shipped inside DSH Desktop's app.asar.
 *
 * Run with Desktop's bundled Node (see RESEARCH-packaging.md §5):
 *   $env:DSH_DESKTOP_NODE_EXECUTABLE = $env:DSH_NODE_EXECUTABLE
 *   & "$env:DSH_DESKTOP_NODE_EXECUTABLE"   # not a shell; use runtime\bin\node.cmd:
 *   & 'D:\DSH\resources\runtime\bin\node.cmd' 'D:\workspace\...\validate-bundle.mjs' 'D:\workspace\...\my-bundle'
 *
 * Exit code 0 = every check passed; 1 = at least one FAIL.
 * It only reads files; it never writes to the profile or the bundle.
 */
import { existsSync, readdirSync, readFileSync, statSync, realpathSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'

// Resolve the @deepseek-ai package directory of the running DSH installation.
// `DSH_INSTALL_DIR` points at .../node_modules/@deepseek-ai/dsh (the CLI package).
// Without it, fall back to the author's Desktop layout: .../app.asar/dsh/node_modules/@deepseek-ai.
const ASAR_NM = process.env.DSH_INSTALL_DIR !== undefined && process.env.DSH_INSTALL_DIR !== ''
  ? resolve(process.env.DSH_INSTALL_DIR, '..')
  : 'D:/DSH/resources/app.asar/dsh/node_modules/@deepseek-ai'
if (!existsSync(join(ASAR_NM, 'dsh-app-boot', 'lib', 'index.js'))) {
  console.error(`cannot find DSH packages under "${ASAR_NM}"; set DSH_INSTALL_DIR to <DSH install>/node_modules/@deepseek-ai/dsh`)
  process.exit(1)
}
const pkgRoot = resolve(process.argv[2] ?? '')
if (!process.argv[2] || !existsSync(join(pkgRoot, 'package.json'))) {
  console.error('usage: node validate-bundle.mjs <bundle-directory>')
  process.exit(1)
}

const appBoot = await import(pathToFileURL(`${ASAR_NM}/dsh-app-boot/lib/index.js`).href)
const detailLib = await import(pathToFileURL(`${ASAR_NM}/dsh-plugin-detail/lib/index.js`).href)

const results = []
const pass = (id, message) => results.push({ level: 'PASS', id, message })
const warn = (id, message) => results.push({ level: 'WARN', id, message })
const fail = (id, message) => results.push({ level: 'FAIL', id, message })

const LANG_ID = /^[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*$/
const ICON_TYPES = new Map([[".svg", "image/svg+xml"], [".png", "image/png"], [".jpg", "image/jpeg"], [".jpeg", "image/jpeg"], [".webp", "image/webp"]])
const IMAGE_TYPES = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.avif', '.svg'])
const MAX_ICON_BYTES = 256 * 1024
const MAX_DOC_BYTES = 1024 * 1024

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'))
const inside = (root, file) => {
  const rel = resolve(file).slice(resolve(root).length)
  return resolve(file).startsWith(resolve(root) + sep) || rel === ''
}

// ---- manifest -------------------------------------------------------------
let pkg
try { pkg = readJson(join(pkgRoot, 'package.json')) } catch (error) {
  console.error(`FAIL package.json: ${error.message}`)
  process.exit(1)
}
if (typeof pkg !== 'object' || pkg === null || Array.isArray(pkg)) { console.error('FAIL package.json: not a JSON object'); process.exit(1) }
pass('package.json', 'parsed as a JSON object')

const name = pkg.name
const scoped = typeof name === 'string' && name.startsWith('@')
const bare = typeof name === 'string' && (scoped
  ? name.split('/').length === 2 && name.split('/').every(Boolean)
  : name.length > 0 && !name.includes('/') && !name.includes(':'))
if (bare) pass('manifest.name', `bare package specifier ${name}`)
else fail('manifest.name', 'name must be a bare package specifier (scoped @scope/name or unscoped, no subpath/colon)')
if (typeof name === 'string' && /^[a-z0-9._@/-]+$/.test(name)) pass('manifest.name.lowercase', 'characters are npm-safe')
else warn('manifest.name.lowercase', 'name should be lowercase URL-safe npm characters')

if (typeof pkg.version === 'string' && /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(pkg.version)) pass('manifest.version', `semver-looking version ${pkg.version}`)
else fail('manifest.version', 'version should be a non-empty semantic version string')

if (pkg.type === 'module') pass('manifest.type', 'type "module" (ESM index.js)')
else fail('manifest.type', 'type must be "module" for an ESM index.js Host half')

const exportsField = pkg.exports ?? {}
const exportPath = (sub) => {
  const value = exportsField[sub]
  if (typeof value === 'string') return value
  if (value && typeof value === 'object' && typeof value.default === 'string') return value.default
  return undefined
}
let hostEntry
if (exportPath('.') !== undefined) {
  hostEntry = resolve(pkgRoot, exportPath('.'))
  if (existsSync(hostEntry)) pass('manifest.exports["."]', `${exportPath('.')} exists`)
  else fail('manifest.exports["."]', `${exportPath('.')} does not exist`)
} else fail('manifest.exports["."]', 'exports["."] must name the Host half entry (index.js)')
if (exportPath('./client') !== undefined) {
  const clientEntry = resolve(pkgRoot, exportPath('./client'))
  if (existsSync(clientEntry)) pass('manifest.exports["./client"]', `${exportPath('./client')} exists`)
  else fail('manifest.exports["./client"]', `${exportPath('./client')} does not exist`)
} else fail('manifest.exports["./client"]', 'exports["./client"] is required for a Client plugin')

const sharesLocale = Object.keys(exportsField).some((key) => key === './locale/*.json' || key.startsWith('./locale/'))
if (sharesLocale) pass('manifest.exports.locale', 'exports ./locale/*.json')
else fail('manifest.exports.locale', 'exports "./locale/*.json" is required for display metadata')

const iconDecl = typeof pkg.icon === 'string' ? pkg.icon : undefined
const iconExport = exportPath('./icon')
const iconFile = iconDecl !== undefined ? resolve(pkgRoot, iconDecl) : iconExport !== undefined ? resolve(pkgRoot, iconExport) : undefined

// ---- compatibility --------------------------------------------------------
const compatibility = appBoot.evaluatePluginCompatibility(pkg)
if (compatibility === undefined) pass('compatibility', `accepted by dsh ${appBoot.getDshRuntimeVersion()} (engines.dsh or DSH peers)`)
else fail('compatibility', `refused by dsh ${compatibility.runtimeVersion}: ${JSON.stringify(compatibility.requirements)}`)

// ---- bundle patch ---------------------------------------------------------
let rows = []
if (pkg.dsh?.bundle === undefined) fail('manifest.dsh.bundle', 'dsh.bundle.patch is required (the package must be a bundle)')
else {
  try {
    const files = appBoot.bundlePatchPaths(pkgRoot, pkg.dsh.bundle)
    for (const file of files) {
      if (!existsSync(file)) { fail('patch.exists', `${file} does not exist`); continue }
      const patches = appBoot.loadOverlayPatches('dsh', file)
      if (!Array.isArray(patches)) fail('patch.yaml', `${file} did not parse to a patch list`)
      for (const patch of patches) rows.push(...(Array.isArray(patch.insert) ? patch.insert : []))
    }
    pass('patch.yaml', `${rows.length} inserted row(s)`)
  } catch (error) {
    fail('patch.yaml', String(error.message ?? error))
  }
}
const ids = rows.map((row) => row.id)
if (rows.length > 0) pass('patch.rows', 'at least one inserted Host row')
else fail('patch.rows', 'the patch must insert the Host row (client-modules attaches the browser half only to a Loader row)')
if (ids.some((id) => typeof id !== 'string' || id.trim() === '')) fail('patch.rows.id', 'every inserted row needs a non-empty id')
else if (new Set(ids).size !== ids.length) fail('patch.rows.id', `duplicate row id(s): ${ids.join(', ')}`)
else pass('patch.rows.id', `unique ids: ${ids.join(', ')}`)
const clientRow = rows.find((row) => row.name === name)
if (clientRow) pass('patch.rows.name', `Host row name equals the bare package name (${name}); the Client half attaches to it`)
else fail('patch.rows.name', `no inserted row has name === package name; a subpath/path row does not receive the package's Client half`)
if (rows.some((row) => row.name !== name)) warn('patch.rows.name', 'rows not named after the package are allowed for Host-only plugins, but read locale/icon from their own specifier')
for (const row of rows) {
  if (row.config !== undefined && (typeof row.config !== 'object' || row.config === null || Array.isArray(row.config))) fail('patch.rows.config', `row ${String(row.id)} config must be a mapping`)
}

// ---- dsh.client -----------------------------------------------------------
let hasClient = false
if (pkg.dsh?.client === undefined) fail('manifest.dsh.client', 'dsh.client is required for a browser Client plugin')
else {
  hasClient = true
  const client = pkg.dsh.client
  if (client.platform === 'web') pass('dsh.client.platform', 'web (the Web consumer selects this)')
  else fail('dsh.client.platform', 'must be exactly "web"')
  for (const field of ['inject', 'external']) {
    if (client[field] === undefined) continue
    if (Array.isArray(client[field]) && client[field].every((item) => typeof item === 'string')) pass(`dsh.client.${field}`, `${client[field].length} package name(s)`)
    else fail(`dsh.client.${field}`, `${field} must be an array of strings`)
  }
  if (client.immediately !== undefined && typeof client.immediately !== 'boolean') fail('dsh.client.immediately', 'must be a boolean')
}

// ---- locales --------------------------------------------------------------
const localeDir = join(pkgRoot, 'locale')
let en = {}
if (!existsSync(join(localeDir, 'en.json'))) fail('locale/en.json', 'locale/en.json is required (discovery entry for display metadata)')
else {
  try { en = readJson(join(localeDir, 'en.json')) } catch (error) { fail('locale/en.json', `invalid JSON: ${error.message}`) }
  const meta = en?.meta
  if (typeof meta !== 'object' || meta === null) fail('locale/en.json meta', 'missing "meta" object')
  else {
    for (const field of ['title', 'description']) {
      if (typeof meta[field] === 'string' && meta[field].trim() !== '') pass(`locale/en.json meta.${field}`, meta[field])
      else fail(`locale/en.json meta.${field}`, `${field} must be a non-empty string`)
    }
    if (meta.detail !== undefined && (typeof meta.detail !== 'string' || meta.detail.trim() === '')) fail('locale/en.json meta.detail', 'must be a non-empty string')
  }
}
const locales = existsSync(localeDir) ? readdirSync(localeDir).filter((file) => file.endsWith('.json')) : []
for (const file of locales) {
  const language = file.slice(0, -5)
  if (!LANG_ID.test(language)) fail('locale.name', `${file}: language id filenames only`)
  try {
    const parsed = readJson(join(localeDir, file))
    const meta = parsed?.meta
    if (typeof meta !== 'object' || meta === null) fail('locale.shape', `${file}: missing meta object`)
    else for (const field of ['title', 'description', 'detail']) {
      if (meta[field] !== undefined && (typeof meta[field] !== 'string' || meta[field].trim() === '')) fail('locale.shape', `${file}: meta.${field} must be a non-empty string`)
    }
  } catch (error) { fail('locale.json', `${file}: ${error.message}`) }
}
if (locales.length > 0) pass('locale.files', locales.join(', '))
if (existsSync(join(localeDir, 'zh.json'))) pass('locale.zh', 'user-language locale/zh.json present')
else warn('locale.zh', 'no locale/zh.json; the Chinese title/description fall back to English')

// ---- detail document + feature image -------------------------------------
if (typeof en?.meta?.detail === 'string') {
  try {
    const files = detailLib.localFiles(pkgRoot, String(pkg.version))
    const controller = new AbortController()
    const document = await detailLib.readPackageDocument(files, '', detailLib.languageChain('en'), MAX_DOC_BYTES, controller.signal)
    if (document === undefined) fail('detail.document', 'locale/en.json meta.detail names no readable document')
    else if (document.origin !== 'locale') warn('detail.document', 'no meta.detail document; falling back to README')
    else {
      pass('detail.document', `${document.path} (locale, ${document.markdown.length} chars)`)
      const images = [...document.markdown.matchAll(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)]
      if (images.length === 1) pass('detail.images', 'exactly one feature image')
      else fail('detail.images', `docs/DETAIL.md must contain exactly one image line; found ${images.length}`)
      for (const [, alt, destination] of images) {
        if (alt.trim() === '') fail('detail.image.alt', 'image alternative text must be meaningful')
        const image = detailLib.detailImage(document.path, destination)
        if (image === undefined) { fail('detail.image.path', `${destination}: unsupported/malformed image destination`); continue }
        const file = join(pkgRoot, image.path)
        if (!existsSync(file)) { fail('detail.image.path', `${image.path} does not exist`); continue }
        pass('detail.image.path', image.path)
        if (image.mediaType === 'image/svg+xml') {
          const svg = readFileSync(file, 'utf8')
          if (/viewBox="0 0 640 300"/u.test(svg)) pass('detail.image.canvas', '640 x 300 viewBox')
          else fail('detail.image.canvas', 'preview must use width="640" height="300" viewBox="0 0 640 300"')
          for (const banned of ['<script', '<style', '<text', '<foreignObject', '<image', ' on[a-z]+=']) {
            if (svg.includes(banned)) fail('detail.image.selfcontained', `preview contains forbidden ${banned}`)
          }
        }
        if (statSync(file).size > 5 * 1024 * 1024) fail('detail.image.size', `${image.path} exceeds the 5 MiB Host limit`)
      }
    }
  } catch (error) { fail('detail.document', String(error.message ?? error)) }
} else {
  if (existsSync(join(pkgRoot, 'README.md'))) warn('detail.document', 'no meta.detail; the bundle page falls back to README.md')
  else warn('detail.document', 'no meta.detail and no README.md; the bundle page shows no long description')
}

// ---- icon -----------------------------------------------------------------
if (iconFile === undefined) fail('icon', 'declare package.json "icon" or export "./icon" (SVG preferred)')
else if (!existsSync(iconFile)) fail('icon', `${iconFile} does not exist`)
else if (!inside(pkgRoot, iconFile)) fail('icon', 'icon must stay inside the package')
else {
  const size = statSync(iconFile).size
  const ext = iconFile.toLowerCase().match(/\.[a-z]+$/)?.[0] ?? ''
  if (!ICON_TYPES.has(ext)) fail('icon.format', `unsupported icon type ${ext}`)
  else pass('icon.format', `${ICON_TYPES.get(ext)}, ${size} bytes`)
  if (size > MAX_ICON_BYTES) fail('icon.size', 'icon exceeds 256 KiB')
  if (existsSync(iconFile) && ext === '.svg') {
    const svg = readFileSync(iconFile, 'utf8')
    if (/width="36"\s+height="36"\s+viewBox="0 0 36 36"/u.test(svg)) pass('icon.canvas', '36 x 36 viewBox')
    else warn('icon.canvas', 'artwork.md asks for width="36" height="36" viewBox="0 0 36 36"')
    for (const banned of ['<script', '<style', '<image', '<foreignObject', ' on[a-z]+=']) {
      if (svg.includes(banned)) fail('icon.selfcontained', `icon contains forbidden ${banned}`)
    }
    if (!/<svg[\s>]/u.test(svg)) fail('icon.decode', 'not an SVG document')
  }
}

// ---- files ----------------------------------------------------------------
const files = Array.isArray(pkg.files) ? pkg.files : []
for (const required of ['index.js', 'client.js', 'cordis.patch.yml', 'locale']) {
  if (files.some((entry) => entry === required || entry.startsWith(required))) pass('manifest.files', `lists ${required}`)
  else warn('manifest.files', `add ${required} to files (needed for npm/packed installs; a linked local install is not filtered)`)
}
if (iconFile !== undefined && !files.some((entry) => entry.endsWith('.svg') || entry.startsWith('assets') || entry.startsWith('icon'))) warn('manifest.files', 'add the icon file to files')
if (typeof en?.meta?.detail === 'string' && !files.includes('docs')) warn('manifest.files', 'add the detail document directory "docs" to files')

// ---- Client artifact ------------------------------------------------------
if (hasClient) {
  const clientRel = exportPath('./client')
  const clientFile = clientRel === undefined ? undefined : resolve(pkgRoot, clientRel)
  if (clientFile !== undefined && existsSync(clientFile)) {
    const source = readFileSync(clientFile, 'utf8')
    if (/window\.__ModuleLoader__\.load\s*\(/u.test(source)) pass('client.loader', 'registers through window.__ModuleLoader__.load')
    else fail('client.loader', 'Client artifact must call window.__ModuleLoader__.load({ id, factory })')
    if (new RegExp(`id\\s*:\\s*['"\`]${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}['"\`]`, 'u').test(source)) pass('client.id', `factory id equals package name (${name})`)
    else fail('client.id', `factory id must equal the package name "${name}"`)
    if (!/factory\s*\(/u.test(source)) fail('client.factory', 'the artifact must register a factory(require)')
    if (/^\s*(import|export)\s/mu.test(source)) fail('client.classic', 'client.js is served as a classic script; no ESM import/export')
    else pass('client.classic', 'no top-level import/export')
  }
}
if (hostEntry !== undefined) {
  const hostSource = readFileSync(hostEntry, 'utf8')
  if (/export\s+(async\s+)?function\s+apply\b/u.test(hostSource) || /export\s+default\s+class\b/u.test(hostSource)) pass('host.export', 'exports apply() or a default service class')
  else fail('host.export', 'index.js must export function apply(ctx, config) {} (or a service class default export)')
}

// ---- report ---------------------------------------------------------------
const width = Math.max(...results.map((r) => r.level.length))
for (const r of results) console.log(`${r.level.padEnd(width)}  ${r.id.padEnd(28)} ${r.message}`)
const failed = results.filter((r) => r.level === 'FAIL').length
const warned = results.filter((r) => r.level === 'WARN').length
console.log(`\n${failed === 0 ? 'OK' : 'FAILED'}: ${results.length - failed - warned} passed, ${warned} warning(s), ${failed} failure(s)`)
process.exit(failed === 0 ? 0 : 1)
