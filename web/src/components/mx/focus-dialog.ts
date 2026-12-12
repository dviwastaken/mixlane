/**
 * Focus the dialog itself when it opens instead of its first control: that control often carries a tooltip,
 * which would open at once and swallow the first Escape.
 */
export function focusDialog(e: Event) {
  e.preventDefault()
  ;(e.currentTarget as HTMLElement).focus()
}
