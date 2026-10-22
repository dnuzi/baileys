let chalk
try {
	chalk = (await import('chalk')).default
} catch {
	const id = s => s
	chalk = {
		redBright: id,
		yellowBright: id,
		greenBright: Object.assign(s => s, { bold: s => s }),
		cyanBright: id,
		blueBright: id,
		magentaBright: Object.assign(s => s, { bold: s => s }),
		whiteBright: id,
		gray: id
	}
}
import { DEFAULT_CONNECTION_CONFIG } from './defaults.js'
import { makeCommunitiesSocket } from './socket/business-communities.js'
import { applyPerformanceMode } from './foundation/performance.js'

const rainbow = (text) => {
	const colors = [
		chalk.redBright,
		chalk.yellowBright,
		chalk.greenBright,
		chalk.cyanBright,
		chalk.blueBright,
		chalk.magentaBright
	]
	return text
		.split('')
		.map((char, i) => colors[i % colors.length](char))
		.join('')
}

console.log(chalk.magentaBright.bold('\n╔══════════════════════════════════════════════╗'))
console.log(
	chalk.magentaBright.bold('║') +
	rainbow('              ✨ DanuZz Baileyz ✨            ') +
	chalk.magentaBright.bold('║')
)
console.log(chalk.magentaBright.bold('╚══════════════════════════════════════════════╝\n'))

console.log(rainbow('      Hi, thank you for using my modified Baileys ^-^      \n'))

console.log(chalk.cyanBright('👨‍💻 Developer: ') + chalk.greenBright.bold('@DanuZz'))
console.log(chalk.gray('═'.repeat(54)))

const latestUpdate = new Date('2026-10-22')
console.log(
	chalk.yellowBright('🆕 Latest update: ') +
	chalk.whiteBright(latestUpdate.toLocaleDateString())
)

console.log(chalk.gray('═'.repeat(54) + '\n'))

console.log(rainbow('        🚀 Enjoy the features & stay connected! 🚀        \n'))

const makeWASocket = config => {
	const newConfig = {
		...DEFAULT_CONNECTION_CONFIG,
		...config,

		logger: config?.logger ?? DEFAULT_CONNECTION_CONFIG.logger
	}
	// Automatically apply performance-mode defaults (additive — never overrides
	// explicit user config). This is the "automatic optimization" requirement:
	// a developer gets the benefits of the chosen performanceMode simply by
	// calling makeWASocket() with no extra setup.
	applyPerformanceMode(newConfig)
	return makeCommunitiesSocket(newConfig)
}

export * from '../WAProto/index.js'

export * from './constants.js'

export * from './defaults.js'

export * from './binary/wa-binary.js'

export * from './wam/wam.js'
export * from './wam/wam-constants.js'

export * from './socket/usync.js'

export * from './foundation/ai-rich.js'
export * from './foundation/qrcode-terminal.js'
export * from './foundation/performance.js'
export * from './utils/wa-protocol-core.js'
export * from './utils/auth-state-core.js'
export * from './utils/auth-state-storage.js'
export * from './utils/media.js'
export * from './utils/message-compose.js'
export * from './utils/chat-sync.js'
export * from './utils/message-processing.js'

export { makeWASocket }
export default makeWASocket
