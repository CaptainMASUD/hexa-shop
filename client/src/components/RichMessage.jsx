import { Link } from 'react-router-dom'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  ArrowRight01Icon,
  CheckmarkCircle02Icon,
  CreditCardIcon,
  GameController01Icon,
  GiftIcon,
  LaptopIcon,
  ShoppingBag01Icon,
  SparklesIcon,
  Tv01Icon,
  Wallet01Icon,
} from '@hugeicons/core-free-icons'

const LINK_PILL_CLASS =
  'inline-flex items-center gap-1 font-semibold text-purple-700 dark:text-purple-300 bg-purple-100/90 dark:bg-purple-950/60 border border-purple-300/80 dark:border-purple-500/40 px-2 py-0.5 rounded-lg shadow-2xs hover:bg-purple-200 dark:hover:bg-purple-900/80 hover:text-purple-900 dark:hover:text-white transition cursor-pointer my-0.5 align-baseline'

const EMOJI_TO_HUGEICON = {
  '✨': SparklesIcon,
  '🎬': Tv01Icon,
  '🎮': GameController01Icon,
  '💻': LaptopIcon,
  '💳': CreditCardIcon,
  '💰': Wallet01Icon,
  '🎁': GiftIcon,
  '🛒': ShoppingBag01Icon,
  '🛍': ShoppingBag01Icon,
  '✅': CheckmarkCircle02Icon,
}

const DECORATIVE_EMOJI_RE = /([\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]\uFE0F?)/gu

function renderTextWithHugeIcons(text) {
  const parts = String(text).split(DECORATIVE_EMOJI_RE)
  return parts.map((part, idx) => {
    if (!part) return null
    const baseChar = part.replace(/\uFE0F/g, '')
    const mappedIcon = EMOJI_TO_HUGEICON[baseChar]
    if (mappedIcon) {
      return (
        <HugeiconsIcon
          key={idx}
          icon={mappedIcon}
          size={13}
          className="inline-block align-[-2px] mr-0.5 text-purple-600 dark:text-purple-300 shrink-0"
        />
      )
    }
    // Hide unmapped decorative bitmap emojis inside chat UI cleanly
    if (/^[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]\uFE0F?$/u.test(part)) {
      return null
    }
    return part
  })
}

function getLinkHugeIcon(url) {
  const lower = String(url || '').toLowerCase()
  if (lower.includes('streaming')) return Tv01Icon
  if (lower.includes('games')) return GameController01Icon
  if (lower.includes('software')) return LaptopIcon
  if (lower.includes('gift-cards')) return CreditCardIcon
  if (lower.includes('/wallet')) return Wallet01Icon
  if (lower.includes('/offers')) return GiftIcon
  if (lower.includes('/checkout') || lower.includes('/products')) return ShoppingBag01Icon
  return null
}

/**
 * Renders AI / Support markdown messages cleanly:
 * - Interactive navigation links [Label](/path) or [Label](https://...)
 * - Nested bold+link combinations like **[Label](/path)** or [**Label**](/path)
 * - Headings (#, ##, ###), bullets (*, -, •), numbered lists, and `inline code`
 */
export default function RichMessage({ content, className = '', onLinkClick }) {
  if (!content) return null

  const lines = String(content).split('\n')

  return (
    <div className={`space-y-1.5 ${className}`}>
      {lines.map((line, lineIdx) => {
        const trimmed = line.trim()
        if (!trimmed) {
          return <div key={lineIdx} className="h-1" />
        }

        if (trimmed === '---' || trimmed === '***') {
          return <hr key={lineIdx} className="my-2 border-gray-200 dark:border-white/10" />
        }

        if (trimmed.startsWith('### ')) {
          return (
            <h4 key={lineIdx} className="font-bold text-[13px] text-gray-900 dark:text-white pt-1">
              {formatInlineMarkdown(trimmed.slice(4), 0, onLinkClick)}
            </h4>
          )
        }

        if (trimmed.startsWith('## ')) {
          return (
            <h3 key={lineIdx} className="font-extrabold text-[13.5px] text-purple-700 dark:text-purple-300 pt-1">
              {formatInlineMarkdown(trimmed.slice(3), 0, onLinkClick)}
            </h3>
          )
        }

        if (trimmed.startsWith('# ')) {
          return (
            <h3 key={lineIdx} className="font-extrabold text-sm text-purple-700 dark:text-purple-300 pt-1">
              {formatInlineMarkdown(trimmed.slice(2), 0, onLinkClick)}
            </h3>
          )
        }

        if (trimmed.startsWith('* ') || trimmed.startsWith('- ') || trimmed.startsWith('• ')) {
          return (
            <div key={lineIdx} className="flex items-start gap-2 ml-1">
              <span className="text-purple-600 dark:text-purple-400 font-bold leading-relaxed shrink-0">•</span>
              <span className="min-w-0 flex-1 leading-relaxed">
                {formatInlineMarkdown(trimmed.replace(/^[*•-]\s+/, ''), 0, onLinkClick)}
              </span>
            </div>
          )
        }

        const numMatch = trimmed.match(/^(\d+)\.\s+(.*)/)
        if (numMatch) {
          return (
            <div key={lineIdx} className="flex items-start gap-2 ml-1">
              <span className="text-purple-600 dark:text-purple-400 font-bold text-[11px] leading-relaxed shrink-0">
                {numMatch[1]}.
              </span>
              <span className="min-w-0 flex-1 leading-relaxed">
                {formatInlineMarkdown(numMatch[2], 0, onLinkClick)}
              </span>
            </div>
          )
        }

        return (
          <p key={lineIdx} className="leading-relaxed">
            {formatInlineMarkdown(line, 0, onLinkClick)}
          </p>
        )
      })}
    </div>
  )
}

export function formatInlineMarkdown(text, depth = 0, onLinkClick) {
  if (!text) return ''
  if (depth > 3) return text

  const tokens = String(text).split(/(\*\*\[[^\]]+\]\([^)\s]+\)\*\*|\[[^\]]+\]\([^)\s]+\)|\*\*.*?\*\*|`[^`]+`)/g)

  return tokens.map((token, i) => {
    if (!token) return null

    // Handle **[Label](url)** cleanly as a bold interactive link pill instead of raw markdown
    const boldLinkMatch = token.match(/^\*\*\[([^\]]+)\]\(([^)\s]+)\)\*\*$/)
    if (boldLinkMatch) {
      return renderLinkToken(boldLinkMatch[1], boldLinkMatch[2], i, depth, onLinkClick, true)
    }

    // Handle [Label](url)
    const linkMatch = token.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/)
    if (linkMatch) {
      return renderLinkToken(linkMatch[1], linkMatch[2], i, depth, onLinkClick, false)
    }

    // Handle **bold text** (recursively parses any links or code inside bold blocks)
    if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
      return (
        <strong key={i} className="font-bold text-gray-900 dark:text-white">
          {formatInlineMarkdown(token.slice(2, -2), depth + 1, onLinkClick)}
        </strong>
      )
    }

    // Handle `inline code`
    if (token.startsWith('`') && token.endsWith('`') && token.length >= 2) {
      return (
        <code
          key={i}
          className="rounded-md bg-purple-100 text-purple-800 border border-purple-200 dark:bg-purple-500/20 dark:text-purple-200 dark:border-purple-500/30 px-1 py-0.5 font-mono text-[11px]"
        >
          {token.slice(1, -1)}
        </code>
      )
    }

    return renderTextWithHugeIcons(token)
  })
}

function renderLinkToken(rawLabel, rawUrl, key, depth, onLinkClick, isBold) {
  const url = String(rawUrl || '').trim()
  const labelContent = formatInlineMarkdown(rawLabel, depth + 1, onLinkClick)
  const linkIcon = getLinkHugeIcon(url)
  const content = (
    <>
      {linkIcon && <HugeiconsIcon icon={linkIcon} size={12} className="inline shrink-0 text-purple-600 dark:text-purple-300" />}
      <span className={isBold ? 'font-bold' : ''}>{labelContent}</span>
      <HugeiconsIcon icon={ArrowRight01Icon} size={11} className="inline shrink-0 text-purple-600 dark:text-purple-400" />
    </>
  )

  if (url.startsWith('/')) {
    return (
      <Link key={key} to={url} onClick={onLinkClick} className={LINK_PILL_CLASS}>
        {content}
      </Link>
    )
  }

  if (url.startsWith('https://') || url.startsWith('http://')) {
    return (
      <a
        key={key}
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        onClick={onLinkClick}
        className={LINK_PILL_CLASS}
      >
        {content}
      </a>
    )
  }

  return `${rawLabel} (${url})`
}
