#!/usr/bin/env node
/**
 * 在 CHANGELOG.md 顶部插入一个新的版本块。
 *
 * 用法：node scripts/prepend-changelog.mjs <version> <date> <body-file> [section-title]
 * 示例：node scripts/prepend-changelog.mjs 2026.11.24.1 2026-11-24 /tmp/notes.md "📝 变更"
 *
 * 若 CHANGELOG.md 中存在 `## [Unreleased]` 段落，其正文会一并并入新版本块（排在本次发布说明之后），
 * 新块插在 Unreleased 段之后，并把 Unreleased 清空，留给下次继续累积。
 *
 * 使用 .mjs 而非 .ts，是为了让 CI 在未安装依赖时也能直接运行。
 */

import { existsSync, readFileSync, writeFileSync } from 'node:fs'

const CHANGELOG_FILE = 'CHANGELOG.md'
const UNRELEASED_HEADING = /^## \[Unreleased\]\s*$/m
const NEXT_HEADING = /^## \[/m
const [version, date, bodyFile, section = '📝 变更'] = process.argv.slice(2)

if (!version || !date || !bodyFile) {
  console.error('用法：node scripts/prepend-changelog.mjs <version> <date> <body-file> [section-title]')
  process.exit(1)
}
if (!existsSync(bodyFile)) {
  console.error(`找不到发布说明文件：${bodyFile}`)
  process.exit(1)
}

const body = readFileSync(bodyFile, 'utf8').trim()

/** 发布说明自己带了 `###` 小节时不再套一层小节标题。 */
const hasOwnSections = /^#{2,3}\s/m.test(body)

/** 去掉段落末尾的 `---` 分隔线（后续会重新生成）。 */
function stripRule(text) {
  return text.replace(/\n-{3,}\s*$/, '').trim()
}

/** 组装版本块：发布说明是一节，Unreleased 正文自带小节，直接接在后面。 */
function buildBlock(releaseNotes, unreleasedBody) {
  const sections = []
  if (releaseNotes) {
    sections.push(hasOwnSections ? releaseNotes : `### ${section}\n\n${releaseNotes}`)
  }
  if (unreleasedBody) sections.push(unreleasedBody)
  if (sections.length === 0) sections.push(`### ${section}\n\n- 无详细说明`)

  return [
    `## [${version}] - ${date}`,
    '',
    sections.join('\n\n'),
    '',
    '---',
    '',
  ].join('\n')
}

if (!existsSync(CHANGELOG_FILE)) {
  writeFileSync(CHANGELOG_FILE, `# Changelog\n\n${buildBlock(body, '')}`)
  console.log(`已创建 ${CHANGELOG_FILE} 并写入 ${version}`)
  process.exit(0)
}

const content = readFileSync(CHANGELOG_FILE, 'utf8')
const unreleasedMatch = content.match(UNRELEASED_HEADING)

if (!unreleasedMatch) {
  const block = buildBlock(body, '')
  const index = content.search(NEXT_HEADING)

  if (index === -1) {
    writeFileSync(CHANGELOG_FILE, `${content.trimEnd()}\n\n${block}`)
  } else {
    const head = content.slice(0, index).trimEnd()
    writeFileSync(CHANGELOG_FILE, `${head}\n\n${block}\n${content.slice(index)}`)
  }

  console.log(`已插入版本块 ${version}`)
  process.exit(0)
}

// 取出 Unreleased 正文（到下一个版本标题之前）
const headingStart = unreleasedMatch.index
const bodyStart = headingStart + unreleasedMatch[0].length
const rest = content.slice(bodyStart)
const nextIndex = rest.search(NEXT_HEADING)
const bodyEnd = nextIndex === -1 ? content.length : bodyStart + nextIndex
const unreleasedBody = stripRule(content.slice(bodyStart, bodyEnd))

const block = buildBlock(body, unreleasedBody)
const head = `${content.slice(0, headingStart)}## [Unreleased]\n\n`
const tail = content.slice(bodyEnd)
writeFileSync(CHANGELOG_FILE, `${head}${block}\n${tail}`)

console.log(
  unreleasedBody
    ? `已插入版本块 ${version}（并入 Unreleased 内容 ${unreleasedBody.length} 字符，Unreleased 已清空）`
    : `已插入版本块 ${version}（Unreleased 为空）`,
)
