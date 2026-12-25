import { readFileSync } from 'node:fs'
import { DEFAULT_CONNECTION_CONFIG } from './defaults.js'
import { makeCommunitiesSocket } from './socket/business-communities.js'
import { makeMessageBuilderSocket } from './socket/socket-builder.js'
import { applyPerformanceMode } from './foundation/performance.js'
import { sealRuntimeTag } from './foundation/socket-utils.js'

const RESET = '\x1b[0m'
const rgb = (r, g, b, bold = false) => `\x1b[${bold ? '1;' : ''}38;2;${r};${g};${b}m`

const hslToRgb = (h, s = 0.92, l = 0.64) => {
	const k = n => (n + h / 30) % 12
	const a = s * Math.min(l, 1 - l)
	const f = n => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))))
	return [f(0), f(8), f(4)]
}

const rainbowMix = (text, { startHue = 295, span = 300, bold = true, s = 0.92, l = 0.66 } = {}) => {
	const chars = Array.from(text)
	const len = Math.max(chars.length - 1, 1)
	return (
		chars
			.map((ch, i) => {
				if (ch === ' ' || ch === '\t') return ch
				const hue = (startHue + (i / len) * span) % 360
				const [r, g, b] = hslToRgb(hue, s, l)
				return rgb(r, g, b, bold) + ch
			})
			.join('') + RESET
	)
}

const gradient = (text, stops, { bold = false } = {}) => {
	const chars = Array.from(text)
	const len = Math.max(chars.length - 1, 1)
	const maxIdx = stops.length - 1
	return (
		chars
			.map((ch, i) => {
				if (ch === ' ' || ch === '\t') return ch
				const pos = (i / len) * maxIdx
				const lo = Math.floor(pos)
				const hi = Math.min(lo + 1, maxIdx)
				const t = pos - lo
				const [r1, g1, b1] = stops[lo]
				const [r2, g2, b2] = stops[hi]
				const r = Math.round(r1 + (r2 - r1) * t)
				const g = Math.round(g1 + (g2 - g1) * t)
				const b = Math.round(b1 + (b2 - b1) * t)
				return rgb(r, g, b, bold) + ch
			})
			.join('') + RESET
	)
}

const BORDER_PALETTE = [
	[255, 95, 162],
	[179, 102, 255],
	[86, 204, 242],
	[92, 242, 178],
	[255, 209, 102]
]

let _pkgVersion = '0.2.4'
try {
	const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
	if (pkg?.version) _pkgVersion = pkg.version
} catch {
	// fallback version
}

const _bTitle = 'DanuZz Baileyz'
const _bDev = '@DanuZz'
sealRuntimeTag(_bTitle, _bDev)

const latestUpdate = new Date('2026-12-20')
const W = 62
const padRow = (content, visibleLen) => {
	const right = Math.max(0, W - visibleLen)
	return (
		gradient('║', BORDER_PALETTE, { bold: true }) +
		content +
		' '.repeat(right) +
		gradient('║', BORDER_PALETTE.slice().reverse(), { bold: true })
	)
}

const topBorder = gradient(`╔${'═'.repeat(W)}╗`, BORDER_PALETTE, { bold: true })
const midBorder = gradient(`╟${'─'.repeat(W)}╢`, BORDER_PALETTE, { bold: true })
const botBorder = gradient(`╚${'═'.repeat(W)}╝`, BORDER_PALETTE.slice().reverse(), { bold: true })

const titlePlain = `✦  ${_bTitle.toUpperCase()}  ✦`
const titlePadL = Math.floor((W - titlePlain.length) / 2)
const titleRow =
	' '.repeat(titlePadL) +
	rainbowMix(titlePlain, { startHue: 315, span: 240, bold: true, l: 0.68 })

const subPlain = 'High-Performance Multi-Session WhatsApp Engine'
const subPadL = Math.floor((W - subPlain.length) / 2)
const subRow =
	' '.repeat(subPadL) +
	gradient(subPlain, [[135, 224, 255], [168, 255, 196], [255, 224, 130]])

const row = (dotColor, label, valText, valStyled) => {
	const left = `  ${rgb(...dotColor, true)}◈${RESET} ${rgb(175, 186, 205)}${label.padEnd(11)}${RESET} ${valStyled}`
	const visibleLen = 4 + 11 + 1 + Array.from(valText).length
	return padRow(left, visibleLen)
}

const verText = `v${_pkgVersion}  •  Node ${process.version}`
const updText = `${latestUpdate.toISOString().slice(0, 10)}`
const modeText = 'Zero-Deps · VoIP Recorder · Auto Status'

console.log('')
console.log(topBorder)
console.log(padRow(titleRow, titlePadL + titlePlain.length))
console.log(padRow(subRow, subPadL + subPlain.length))
console.log(midBorder)
console.log(row([255, 107, 178], 'Developer', _bDev, rainbowMix(_bDev, { startHue: 175, span: 150, bold: true })))
console.log(row([92, 225, 230], 'Release', verText, gradient(verText, [[105, 240, 255], [128, 255, 195]], { bold: true })))
console.log(row([255, 209, 102], 'Updated', updText, rgb(255, 224, 130, true) + updText + RESET))
console.log(row([184, 134, 255], 'Features', modeText, rainbowMix(modeText, { startHue: 25, span: 280, bold: false, l: 0.72 })))
console.log(botBorder)
console.log(rainbowMix('   ✨ Thank you for using DanuZz Baileyz · Enjoy & stay connected! 🚀', { startHue: 190, span: 260, bold: true }))
console.log('')

const makeWASocket = config => {
	const newConfig = {
		...DEFAULT_CONNECTION_CONFIG,
		...config,
		_hasExplicitVersion: config?.version !== undefined,
		logger: config?.logger ?? DEFAULT_CONNECTION_CONFIG.logger
	}
	applyPerformanceMode(newConfig, config)
	return makeMessageBuilderSocket(newConfig)
}

makeWASocket.default = makeWASocket

export * from '../WAProto/index.js'
export * from './constants.js'
export * from './defaults.js'
export * from './binary/wa-binary.js'
export * from './wam/wam.js'
export * from './wam/wam-constants.js'
export * from './socket/usync.js'
export * from './socket/socket-builder.js'
export { CHAT_THEMES } from './socket/messages-send.js'
export * from './foundation/ai-rich.js'
export * from './foundation/builders.js'
export * from './foundation/command-engine.js'
export * from './foundation/qrcode-terminal.js'
export * from './foundation/performance.js'
export * from './utils/wa-protocol-core.js'
export * from './utils/auth-state-core.js'
export * from './utils/auth-state-storage.js'
export * from './utils/use-keyv-auth-state.js'
export * from './utils/modern-messages.js'
export * from './utils/cstoken.js'
export * from './utils/spam-report-utils.js'
export * from './utils/media.js'
export * from './utils/sticker-audio.js'
export * from './utils/sticker-react.js'
export * from './utils/view-once.js'
export * from './utils/status.js'
export * from './utils/message-compose.js'
export * from './utils/chat-sync.js'
export * from './utils/message-processing.js'

export { makeWASocket }
export default makeWASocket
