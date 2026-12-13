import BrandLogo from './BrandLogo'

export default function PageLoader() {
  return (
    <div className="flex min-h-[55vh] items-center justify-center bg-[var(--hexa-bg)] text-[var(--hexa-text)]">
      <div className="text-center">
        <BrandLogo variant="icon" size="xl" className="mx-auto animate-pulse" />
        <p className="mt-4 text-sm font-medium text-[var(--hexa-muted)]">Loading HEXA Store…</p>
      </div>
    </div>
  )
}
