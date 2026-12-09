/**
 * 内置 CHANGELOG 解析
 *
 * 构建时通过 `?raw` 把仓库根目录的 CHANGELOG.md 打进本体，更新后的新本体自带对应版本的更新说明，
 * 不需要联网读取。
 */
import changelogRaw from '../../CHANGELOG.md?raw'
import { compareVersion } from '@/lib/update/version'

export interface ChangelogEntry {
  version: string
  date: string
  /** 该版本标题下的 markdown 正文（不含标题行与分隔线）。 */
  body: string
}

/** 版本号段数不固定（上游 1.13.1 / 本仓库 2026.12.05.1），所以只要求两段以上数字。 */
const VERSION_HEADING = /^## \[(\d+(?:\.\d+)+)\](?:\s*-\s*(.+))?\s*$/
/** 未发布段落不属于任何版本，遇到时结束当前条目，避免内容串到上一个版本里。 */
const UNRELEASED_HEADING = /^##\s*\[?unreleased\]?\s*$/i

let cachedEntries: ChangelogEntry[] | null = null

export function getChangelogEntries(): ChangelogEntry[] {
  if (cachedEntries) return cachedEntries

  const entries: ChangelogEntry[] = []
  let current: { version: string; date: string; lines: string[] } | null = null

  const flush = () => {
    if (!current) return
    const body = current.lines.join('\n').replace(/\n-{3,}\s*$/, '').trim()
    entries.push({ version: current.version, date: current.date, body })
  }

  for (const line of changelogRaw.split(/\r?\n/)) {
    const match = line.match(VERSION_HEADING)
    if (match) {
      flush()
      current = { version: match[1], date: (match[2] ?? '').trim(), lines: [] }
    } else if (UNRELEASED_HEADING.test(line)) {
      flush()
      current = null
    } else if (current && !/^-{3,}\s*$/.test(line)) {
      current.lines.push(line)
    }
  }
  flush()

  cachedEntries = entries
  return entries
}

export { compareVersion }

/** 返回 (fromVersion, toVersion] 区间内的更新说明，新版本在前。 */
export function getChangelogBetween(fromVersion: string, toVersion: string): ChangelogEntry[] {
  return getChangelogEntries().filter((entry) => {
    return compareVersion(entry.version, fromVersion) > 0 && compareVersion(entry.version, toVersion) <= 0
  })
}
