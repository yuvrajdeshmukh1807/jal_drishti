/** First stop for keyboard users: jumps past the navigation to the page's content. Hidden until focused. */
export function SkipLink() {
  return (
    <a
      href="#main"
      className="sr-only rounded-md bg-forest-900 px-4 py-2.5 text-sm font-semibold text-sand-50 outline-none focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[70] focus-visible:ring-2 focus-visible:ring-water-300"
    >
      Skip to main content
    </a>
  )
}
