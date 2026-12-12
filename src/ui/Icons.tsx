import type { ReactNode } from 'react'

const glyphs: Record<string, ReactNode> = {
  observe: <><path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="2.4"/></>,
  operations: <><rect x="5" y="5" width="14" height="16" rx="2"/><path d="M9 3h6v4H9zM9 11h6m-6 4h6"/></>,
  clean: <path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>,
  follow: <><path d="M3 4h6M3 4v6m18 4v6h-6M7 16l10-9m-5 0h5v5"/><circle cx="7" cy="16" r="1.6"/></>,
  clock: <><circle cx="12" cy="12" r="8"/><path d="M12 7v5l3 2"/></>,
  think: <><path d="M9 16c0-2-3-3-3-7a6 6 0 1 1 12 0c0 4-3 5-3 7M9 20h6"/></>,
  walk: <><circle cx="13" cy="5" r="2"/><path d="m8 12 3-3 3 2 3 1m-6-3-1 6-4 4m4-4 4 2 2 4"/></>,
  chat: <path d="M4 4h16v12h-9l-5 4v-4H4zM8 9h8m-8 3h5"/>,
  rest: <path d="M19 15a7.4 7.4 0 0 1-10-10 7.5 7.5 0 1 0 10 10Z"/>,
  alert: <><path d="m12 3 9 16H3zM12 9v4m0 3h.01"/></>,
  strategy: <><circle cx="6" cy="17" r="2"/><circle cx="17" cy="7" r="2"/><path d="M6 15v-4h7l3-3M5 5l3 3m0-3L5 8m10 6 4 4m0-4-4 4"/></>,
  marketing: <><path d="M4 9h5l10-4v14L9 15H4zM6 15l1 5h3l-1-5"/></>,
  support: <><path d="M4 14v-3a8 8 0 0 1 16 0v4c0 4-2 5-6 5"/><rect x="3" y="11" width="4" height="6" rx="1"/><rect x="17" y="11" width="4" height="6" rx="1"/></>,
  finance: <><path d="M4 20h16M6 16v-4m6 4V9m6 7V5"/></>,
  edit: <><path d="m4 20 1-5L16 4l4 4L9 19l-5 1Zm10-14 4 4"/></>,
  folder: <path d="M3 7V5h7l2 3h9v11H3V7Z"/>,
  select: <path d="m5 3 13 9-6 1.4-2.7 5.6L5 3Z" />,
  build: <><path d="m12 3 8 4-8 4-8-4 8-4Zm-8 4v9l8 5 8-5V7M12 11v10" /><path d="m6 2 2 1" /></>,
  focus: <><path d="M8 4H4v4m12-4h4v4M4 16v4h4m12-4v4h-4"/><circle cx="12" cy="12" r="2.5"/></>,
  reset: <><path d="M4 10a8 8 0 1 1 1.5 7M4 4v6h6"/></>,
  layers: <><path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5m-18 4 9 5 9-5"/></>,
  knobs: <><path d="M4 7h6m4 0h6M4 17h10m4 0h2"/><circle cx="12" cy="7" r="2"/><circle cx="16" cy="17" r="2"/></>,
  panel: <><rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M14 5v14"/></>,
  code: <><path d="m8 8-4 4 4 4m8-8 4 4-4 4m-3-11-2 14"/></>,
  hub: <><path d="m3 9 9-5 9 5-9 5-9-5Zm0 0v7l9 5 9-5V9M12 14v7"/></>,
  bot: <><path d="M12 2v3m-9 7v4m18-4v4"/><rect x="5" y="6" width="14" height="13" rx="4"/><path d="M9 11v2m6-2v2m-5 3h4"/></>,
  plus: <path d="M12 5v14M5 12h14"/>,
  minus: <path d="M5 12h14"/>,
  pause: <><path fill="currentColor" stroke="none" d="M6 5h4v14H6zm8 0h4v14h-4z"/></>,
  play: <path fill="currentColor" stroke="none" d="m6 4 14 8-14 8z"/>,
  close: <path d="m6 6 12 12M18 6 6 18"/>,
  orbit: <><ellipse cx="12" cy="12" rx="10" ry="4.2" transform="rotate(-35 12 12)"/><circle cx="12" cy="12" r="2"/></>,
  pan: <><path d="M12 3v18M3 12h18m-12-6 3-3 3 3m-6 12 3 3 3-3M6 9l-3 3 3 3m12-6 3 3-3 3"/></>,
  chevron: <path d="m9 5 7 7-7 7"/>,
  left: <><path d="m8 4-4 4 4 4M4 8h9a7 7 0 0 1 5 12"/></>,
  right: <><path d="m16 4 4 4-4 4m4-4h-9a7 7 0 0 0-5 12"/></>,
  check: <path d="m4 12 5 5L20 6"/>,
}

export function Icon({ name, size = 18 }: { name: keyof typeof glyphs; size?: number }) {
  return <svg className="studio-icon" aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">{glyphs[name]}</svg>
}

export function VisionMark() {
  return <svg aria-hidden="true" className="vision-mark" width="29" height="23" viewBox="0 0 32 25" fill="currentColor"><path d="M0 1h8.2l8.1 13.1L12.1 21 0 1Zm23.7 0H32L17.3 25h-5.6L23.7 1Z"/></svg>
}
