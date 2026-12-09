/**
 * 更新完成提示
 *
 * 本体版本比上次运行的版本新时（自动更新或手动更新），首次启动自动弹窗告诉用户已更新，
 * 并列出这期间每个版本的 CHANGELOG。
 */
declare const __PLUGIN_VERSION__: string

import { createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { logger } from '@/index'
import { store } from '@/lib/store'
import { compareVersion, getChangelogBetween } from '@/lib/changelog'
import { isValidVersion } from '@/lib/update/version'
import { UpdateNotesModal } from '@/components/ui/UpdateNotesModal'

/** 等面板与客户端首屏渲染完再弹，避免和客户端启动动画抢焦点。 */
const SHOW_DELAY_MS = 2_000
/** 跳过很多版本时只展示最近的几个，避免弹窗过长。 */
const MAX_VERSIONS = 6
const MODAL_CLOSE_ANIMATION_MS = 240

const CONTAINER_ID = 'sona-update-notes-root'
/** 引导器读不到本地版本时的占位版本号，不能当作真实版本参与比较 */
const UNKNOWN_VERSION = '0.0.0'
/** 跨本体实例的全局标记：回退加载等情况下可能有两份本体代码，弹窗只允许出现一次。 */
const SHOWN_FLAG = '__SONA_UPDATE_NOTES_SHOWN__'

interface RuntimeInfo {
  /** 实际运行的版本 */
  version: string
  /** 是否由自动更新加载（远程包或 IndexedDB 缓存包），否则为本地安装版本 */
  autoUpdated: boolean
  /** 随插件安装的本地版本，自动更新的起点 */
  installedVersion: string
}

let container: HTMLDivElement | null = null
let root: Root | null = null

/**
 * 读取冻结引导器写入的运行信息。
 * dev 模式直接加载源码时没有引导器，按本地安装处理。
 */
function readRuntime(): RuntimeInfo {
  const info = window.__SONA_BOOTSTRAP__
  const version = info?.runningVersion ?? __PLUGIN_VERSION__
  return {
    version,
    autoUpdated: info !== undefined && info.source !== 'local',
    installedVersion: info?.localVersion ?? version,
  }
}

/**
 * 推断上一次运行的版本。
 *
 * lastSeenVersion 是后加的记录；从更早版本自动更新上来时还没有它，
 * 此时用随插件安装的本地版本作为起点（自动更新一定是从它开始的）。
 */
function resolvePreviousVersion(runtime: RuntimeInfo): string | null {
  const lastSeen = store.get('lastSeenVersion')
  if (lastSeen && isValidVersion(lastSeen) && lastSeen !== UNKNOWN_VERSION) return lastSeen

  if (runtime.autoUpdated && runtime.installedVersion !== UNKNOWN_VERSION && compareVersion(runtime.version, runtime.installedVersion) > 0) {
    return runtime.installedVersion
  }
  return null
}

export function maybeShowUpdateNotes() {
  const runtime = readRuntime()
  const currentVersion = runtime.version
  if (!isValidVersion(currentVersion) || currentVersion === UNKNOWN_VERSION) return

  const previousVersion = resolvePreviousVersion(runtime)
  store.set('lastSeenVersion', currentVersion)

  if (!previousVersion || compareVersion(currentVersion, previousVersion) <= 0) return

  const entries = getChangelogBetween(previousVersion, currentVersion).slice(0, MAX_VERSIONS)
  logger.info(
    `[UpdateNotes] v${previousVersion} → v${currentVersion}（${runtime.autoUpdated ? '自动更新' : '手动更新'}），共 ${entries.length} 个版本的更新说明`,
  )

  window.setTimeout(() => show({ previousVersion, currentVersion, autoUpdated: runtime.autoUpdated, entries }), SHOW_DELAY_MS)
}

function show(props: Omit<Parameters<typeof UpdateNotesModal>[0], 'open' | 'onClose'>) {
  const flags = window as unknown as Record<string, boolean | undefined>
  if (flags[SHOWN_FLAG] || document.getElementById(CONTAINER_ID)) return
  flags[SHOWN_FLAG] = true

  if (!container) {
    container = document.createElement('div')
    container.id = CONTAINER_ID
    document.body.appendChild(container)
    root = createRoot(container)
  }

  const close = () => {
    root?.render(createElement(UpdateNotesModal, { ...props, open: false, onClose: close }))
    window.setTimeout(() => {
      root?.unmount()
      container?.remove()
      root = null
      container = null
    }, MODAL_CLOSE_ANIMATION_MS)
  }

  root!.render(createElement(UpdateNotesModal, { ...props, open: true, onClose: close }))
}
