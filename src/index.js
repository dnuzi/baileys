import chalk from 'chalk'
import { DEFAULT_CONNECTION_CONFIG } from './defaults.js'
import { makeCommunitiesSocket } from './socket/business-communities.js'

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

const latestUpdate = new Date('2026-10-21')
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
export * from './utils/wa-protocol-core.js'
export * from './utils/auth-state-core.js'
export * from './utils/auth-state-storage.js'
export * from './utils/media.js'
export * from './utils/message-compose.js'
export * from './utils/chat-sync.js'
export * from './utils/message-processing.js'

export { makeWASocket }
export default makeWASocket
