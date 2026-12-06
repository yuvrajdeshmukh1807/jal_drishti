/** Date formatting shared by the dashboard. Months are short and unambiguous ("Sep", not "09"). */

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const LONG_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

const monthIndex = (value: string) => Number(value.slice(5, 7)) - 1

/** "2026-11-28" → "28 Nov 2026" */
export function formatDate(iso: string) {
  return `${Number(iso.slice(8, 10))} ${MONTHS[monthIndex(iso)]} ${iso.slice(0, 4)}`
}

/** "2026-11" → "Nov" */
export function formatMonth(month: string) {
  return MONTHS[monthIndex(month)]
}

/** "2026-11" → "Nov 2026" */
export function formatMonthYear(month: string) {
  return `${MONTHS[monthIndex(month)]} ${month.slice(0, 4)}`
}

/** "2026-11" → "November" */
export function formatLongMonth(month: string) {
  return LONG_MONTHS[monthIndex(month)]
}

/** Today's date in the device's own time zone, as YYYY-MM-DD. */
export function todayIso() {
  const now = new Date()
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000)
  return local.toISOString().slice(0, 10)
}

/** "2026-12-06T16:21:41+00:00" → "6 Dec 2026, 21:51", in the device's own time zone. */
export function formatDateTime(iso: string) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString()
  return `${formatDate(local.slice(0, 10))}, ${local.slice(11, 16)}`
}

