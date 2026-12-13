import hexaIcon from '../assets/hexa-icon.png'
import hexaFullLogo from '../assets/hexa-logo-1.png'

const ICON_SIZES = {
  xs: 'h-6 w-6',
  sm: 'h-7 w-7',
  md: 'h-9 w-9',
  lg: 'h-11 w-11',
  xl: 'h-14 w-14',
}

/**
 * Reusable HEXA Store brand logo component.
 * - `icon`: crisp cropped emblem only (works on light & dark backgrounds)
 * - `mark`: emblem + gradient HEXA and theme-aware suffix (default "STORE")
 * - `full`: original stacked HEXA STORE logo image (best on light/white surfaces)
 */
export default function BrandLogo({
  variant = 'mark',
  size = 'md',
  suffix = 'STORE',
  showSuffix = true,
  className = '',
  iconClassName = '',
  textClassName = '',
}) {
  if (variant === 'full') {
    return (
      <img
        src={hexaFullLogo}
        alt="HEXA Store"
        className={`object-contain select-none ${className}`}
      />
    )
  }

  const sizeClass = ICON_SIZES[size] || ICON_SIZES.md

  if (variant === 'icon') {
    return (
      <img
        src={hexaIcon}
        alt="HEXA Store"
        className={`shrink-0 object-contain select-none ${sizeClass} ${iconClassName} ${className}`}
      />
    )
  }

  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <img
        src={hexaIcon}
        alt="HEXA Store"
        className={`shrink-0 object-contain transition-transform duration-150 ease-out group-hover:scale-[1.04] group-active:scale-[0.97] ${sizeClass} ${iconClassName}`}
      />
      <span
        className={`inline-flex items-baseline gap-1.5 font-black tracking-[-0.03em] leading-none ${
          size === 'sm' ? 'text-base' : size === 'lg' ? 'text-[22px]' : 'text-[20px]'
        } ${textClassName}`}
      >
        <span className="bg-gradient-to-r from-sky-500 via-blue-600 to-purple-600 bg-clip-text text-transparent">
          HEXA
        </span>
        {showSuffix && suffix && (
          <span className="text-[var(--hexa-text)] font-extrabold tracking-[-0.02em]">
            {suffix}
          </span>
        )}
      </span>
    </span>
  )
}

export { hexaIcon, hexaFullLogo }
