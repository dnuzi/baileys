/**
 * src/foundation/command-engine.js
 * High-performance O(1) Micro-Command, case/break & Hot-Reloadable Plugin Engine
 * Shared single-instance architecture designed for 1-10,000+ concurrent sessions on low-RAM platforms.
 */

import { promises as fs, watch as fsWatch } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { Cache } from './cache.js'
import { isJidGroup, isJidStatusBroadcast, jidDecode, jidNormalizedUser } from '../binary/wa-binary.js'
import { downloadMediaMessage, extractMessageContent, getContentType } from '../utils/message-compose.js'

const DURATION_UNITS = { ms: 1, s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 }

export function parseCooldownMs(value) {
	if (typeof value === 'number' && Number.isFinite(value)) return Math.max(0, value)
	if (typeof value === 'string') {
		const m = /^\s*(\d+(?:\.\d+)?)\s*(ms|s|m|h|d)?\s*$/i.exec(value)
		if (m) return Math.round(parseFloat(m[1]) * (DURATION_UNITS[(m[2] || 'ms').toLowerCase()] || 1))
	}
	return 0
}

const stripWrapping = content => {
	let c = content
	for (let i = 0; i < 5 && c; i++) {
		const inner =
			c.ephemeralMessage ||
			c.viewOnceMessage ||
			c.viewOnceMessageV2 ||
			c.viewOnceMessageV2Extension ||
			c.documentWithCaptionMessage ||
			c.editedMessage
		if (!inner?.message) break
		c = inner.message
	}
	return c
}

export function extractFastText(message) {
	const c = stripWrapping(message)
	if (!c) return ''
	if (typeof c.conversation === 'string') return c.conversation
	if (c.extendedTextMessage?.text) return c.extendedTextMessage.text
	if (c.imageMessage?.caption) return c.imageMessage.caption
	if (c.videoMessage?.caption) return c.videoMessage.caption
	if (c.documentMessage?.caption) return c.documentMessage.caption
	if (c.buttonsResponseMessage?.selectedButtonId) return c.buttonsResponseMessage.selectedButtonId
	if (c.listResponseMessage?.singleSelectReply?.selectedRowId) return c.listResponseMessage.singleSelectReply.selectedRowId
	if (c.templateButtonReplyMessage?.selectedId) return c.templateButtonReplyMessage.selectedId
	const nfr = c.interactiveResponseMessage?.nativeFlowResponseMessage
	if (nfr?.paramsJson) {
		try {
			const parsed = JSON.parse(nfr.paramsJson)
			if (typeof parsed.id === 'string') return parsed.id
		} catch {
			// ignore malformed paramsJson
		}
	}
	return c.interactiveResponseMessage?.body?.text || ''
}

const getRawContextInfo = unwrapped => {
	if (!unwrapped) return undefined
	const key = getContentType(unwrapped)
	return key ? unwrapped[key]?.contextInfo : undefined
}

const normalizeDigits = jid => {
	if (!jid) return ''
	return jidDecode(jid)?.user || String(jid).split('@')[0].split(':')[0]
}

const toComparableContent = content => (typeof content === 'string' ? { text: content } : content)

export function defineCommand(nameOrSpec, specOrFn) {
	if (typeof nameOrSpec === 'object' && nameOrSpec !== null) {
		const rawName = nameOrSpec.name || (Array.isArray(nameOrSpec.command) ? nameOrSpec.command[0] : nameOrSpec.command)
		return defineCommand(rawName, nameOrSpec)
	}
	const name = String(nameOrSpec || '').trim().toLowerCase()
	if (!name) throw new TypeError('Command name is required')
	const spec = typeof specOrFn === 'function' ? { run: specOrFn } : { ...(specOrFn || {}) }
	const run = spec.run || spec.execute || spec.handler
	if (typeof run !== 'function') throw new TypeError(`Command "${name}" requires a run/execute/handler function`)
	const extraCmds = Array.isArray(spec.command) ? spec.command.slice(1) : []
	const aliases = [...new Set([...(spec.aliases || spec.alias || []), ...extraCmds].map(a => String(a).trim().toLowerCase()).filter(Boolean))]
	return {
		name,
		aliases,
		category: String(spec.category || 'general').toLowerCase(),
		desc: spec.desc || spec.description || '',
		usage: spec.usage || '',
		groupOnly: !!(spec.groupOnly ?? spec.isGroup),
		privateOnly: !!(spec.privateOnly ?? spec.isPrivate),
		adminOnly: !!(spec.adminOnly ?? spec.isAdmin),
		botAdmin: !!(spec.botAdmin ?? spec.isBotAdmin),
		ownerOnly: !!(spec.ownerOnly ?? spec.isOwner),
		cooldownMs: parseCooldownMs(spec.cooldown ?? spec.cooldownMs ?? 0),
		typing: spec.typing ?? false,
		args: spec.args ?? 0,
		hidden: !!spec.hidden,
		run
	}
}

export class CommandEngine {
	#map = new Map()
	#registry = new Map()
	#matchers = []
	#middlewares = []
	#caseHandlers = []
	#pluginFiles = new Set()
	#pluginDirs = new Set()
	#watchers = []
	#cooldowns
	#pendingAsks = new Map()
	#attachedSockets = new WeakMap()

	constructor(options = {}) {
		this.prefixes = Array.isArray(options.prefixes)
			? options.prefixes
			: Array.isArray(options.prefix)
				? options.prefix
				: typeof options.prefix === 'string'
					? [options.prefix]
					: ['.', '!', '/']
		this.owners = new Set((options.owners || []).map(normalizeDigits).filter(Boolean))
		this.allowSelf = options.allowSelf ?? false
		this.ignoreStatus = options.ignoreStatus ?? true
		this.handleAppend = options.handleAppend ?? false
		this.maxAskQueue = options.maxAskQueue ?? 5000
		this.messages = {
			groupOnly: '❌ This command can only be used in groups.',
			privateOnly: '❌ This command can only be used in private chat.',
			adminOnly: '❌ Group admin permission required.',
			botAdmin: '❌ Please promote the bot to group admin first.',
			ownerOnly: '❌ Owner-only command.',
			cooldown: sec => `⏳ Please wait ${sec}s before using this command again.`,
			missingArgs: usage => `ℹ️ Usage: ${usage}`,
			...(options.messages || {})
		}
		this.#cooldowns = new Cache({
			max: options.cooldownCacheMax ?? 10_000,
			ttl: options.cooldownCacheTTL ?? 5 * 60_000
		})
	}

	cmd(name, specOrFn) {
		const compiled = defineCommand(name, specOrFn)
		this.#removePrimary(compiled.name)
		this.#registry.set(compiled.name, compiled)
		this.#map.set(compiled.name, compiled)
		for (const alias of compiled.aliases) this.#map.set(alias, compiled)
		return this
	}

	commands(table) {
		if (!table || typeof table !== 'object') throw new TypeError('commands() expects an object table')
		for (const [name, spec] of Object.entries(table)) {
			this.cmd(name, spec)
		}
		return this
	}

	match(pattern, specOrFn) {
		if (!(pattern instanceof RegExp) && typeof pattern !== 'function') {
			throw new TypeError('match() requires a RegExp or predicate function')
		}
		const fn = typeof specOrFn === 'function' ? specOrFn : specOrFn?.run || specOrFn?.execute || specOrFn?.handler
		if (typeof fn !== 'function') throw new TypeError('match() requires a handler function')
		const meta = typeof specOrFn === 'object' && specOrFn !== null ? specOrFn : {}
		this.#matchers.push({
			pattern,
			cooldownMs: parseCooldownMs(meta.cooldown ?? meta.cooldownMs ?? 0),
			groupOnly: !!meta.groupOnly,
			privateOnly: !!meta.privateOnly,
			ownerOnly: !!meta.ownerOnly,
			run: fn
		})
		return this
	}

	onCommand(handler) {
		if (typeof handler !== 'function') throw new TypeError('onCommand() requires a function')
		this.#caseHandlers.push(handler)
		return this
	}

	use(middleware) {
		if (typeof middleware !== 'function') throw new TypeError('use() requires a middleware function')
		this.#middlewares.push(middleware)
		return this
	}

	get size() {
		return this.#registry.size
	}

	getCommand(name) {
		return this.#map.get(String(name || '').toLowerCase())
	}

	listCommands({ includeHidden = false } = {}) {
		const out = []
		for (const c of this.#registry.values()) {
			if (includeHidden || !c.hidden) out.push(c)
		}
		return out
	}

	#removePrimary(name) {
		const existing = this.#registry.get(name)
		if (!existing) return
		this.#map.delete(existing.name)
		for (const alias of existing.aliases) {
			if (this.#map.get(alias) === existing) this.#map.delete(alias)
		}
		this.#registry.delete(name)
	}

	#matchPrefix(text) {
		if (!text) return null
		if (!this.prefixes.length) return { prefix: '', rest: text.trim() }
		for (let i = 0; i < this.prefixes.length; i++) {
			const p = this.prefixes[i]
			if (p === '') return { prefix: '', rest: text.trim() }
			if (text.startsWith(p)) return { prefix: p, rest: text.slice(p.length).trim() }
		}
		return null
	}

	#checkCooldown(key, cooldownMs) {
		if (!cooldownMs) return 0
		const now = Date.now()
		const until = this.#cooldowns.get(key)
		if (until && until > now) return Math.ceil((until - now) / 1000)
		this.#cooldowns.set(key, now + cooldownMs, cooldownMs)
		return 0
	}

	async #resolvePN(sock, jid) {
		if (!jid) return ''
		if (jid.endsWith('@s.whatsapp.net')) return jidNormalizedUser(jid)
		try {
			const pn = await sock.signalRepository?.lidMapping?.getPNForLID?.(jid)
			if (pn) return jidNormalizedUser(pn)
		} catch {
			// fallback
		}
		return jid
	}

	async #getGroupStatus(sock, chat, sender, senderPN) {
		if (!isJidGroup(chat)) return { isAdmin: false, isBotAdmin: false, metadata: null }
		const meta = sock.groupMetadataCache?.get?.(chat) || (await sock.groupMetadata(chat).catch(() => null))
		if (!meta?.participants) return { isAdmin: false, isBotAdmin: false, metadata: meta }
		const senderNum = normalizeDigits(senderPN || sender)
		const senderLidNum = normalizeDigits(sender)
		const botPnNum = normalizeDigits(sock.user?.id)
		const botLidNum = normalizeDigits(sock.user?.lid)
		let isAdmin = false
		let isBotAdmin = false
		for (const p of meta.participants) {
			const admin = p.admin === 'admin' || p.admin === 'superadmin'
			if (!admin) continue
			const pNum = normalizeDigits(p.id)
			const pAltNum = normalizeDigits(p.lid || p.phoneNumber)
			if (pNum === senderNum || pNum === senderLidNum || (pAltNum && (pAltNum === senderNum || pAltNum === senderLidNum))) {
				isAdmin = true
			}
			if (pNum === botPnNum || (botLidNum && pNum === botLidNum) || (pAltNum && (pAltNum === botPnNum || pAltNum === botLidNum))) {
				isBotAdmin = true
			}
		}
		return { isAdmin, isBotAdmin, metadata: meta }
	}

	#buildContext(sock, sessionId, m, text, parsed) {
		const chat = m.key.remoteJid
		const isGroup = isJidGroup(chat)
		const sender = isGroup ? (m.key.participant || chat) : chat
		const senderNum = normalizeDigits(sender)
		const botNum = normalizeDigits(sock.user?.id)
		const botLidNum = normalizeDigits(sock.user?.lid)
		const isOwner = !!m.key.fromMe || this.owners.has(senderNum) || (!!botNum && senderNum === botNum) || (!!botLidNum && senderNum === botLidNum)

		const unwrapped = stripWrapping(m.message)
		const contextInfo = getRawContextInfo(unwrapped)
		const mentioned = contextInfo?.mentionedJid || []

		let quoted = null
		if (contextInfo?.quotedMessage) {
			const qMsg = contextInfo.quotedMessage
			const qText = extractFastText(qMsg)
			const qSender = contextInfo.participant || chat
			const qKey = {
				remoteJid: chat,
				fromMe: normalizeDigits(qSender) === botNum || (!!botLidNum && normalizeDigits(qSender) === botLidNum),
				id: contextInfo.stanzaId,
				participant: contextInfo.participant
			}
			quoted = {
				key: qKey,
				sender: qSender,
				text: qText,
				message: qMsg,
				type: getContentType(stripWrapping(qMsg)),
				download: (type = 'buffer') => downloadMediaMessage({ key: qKey, message: qMsg }, type, {}, { logger: sock.logger, reuploadRequest: sock.updateMediaMessage })
			}
		}

		const tsMs = m.messageTimestamp ? Number(m.messageTimestamp) * 1000 : Date.now()
		const pingMs = Math.max(0, Date.now() - tsMs)

		const ctx = {
			sock,
			engine: this,
			sessionId,
			m,
			chat,
			from: chat,
			sender,
			senderNumber: senderNum,
			pushName: m.pushName || '',
			text,
			prefix: parsed?.prefix ?? '',
			command: parsed?.command ?? '',
			args: parsed?.args ?? [],
			query: parsed?.query ?? '',
			q: parsed?.query ?? '',
			isGroup,
			isPrivate: !isGroup,
			isFromMe: !!m.key.fromMe,
			isOwner,
			mentioned,
			quoted,
			pingMs,
			toPN: (jid = sender) => this.#resolvePN(sock, jid),
			getSenderPN: () => this.#resolvePN(sock, sender),
			groupMetadata: () => (isGroup ? sock.groupMetadata(chat) : Promise.resolve(null)),
			checkAdmin: async () => {
				const pn = await this.#resolvePN(sock, sender)
				return this.#getGroupStatus(sock, chat, sender, pn)
			},
			reply: (content, opts = {}) => sock.sendMessage(chat, toComparableContent(content), { quoted: m, ...opts }),
			send: (content, opts = {}) => sock.sendMessage(chat, toComparableContent(content), opts),
			react: emoji => sock.sendMessage(chat, { react: { text: emoji, key: m.key } }),
			edit: (content, key = m.key) => sock.sendMessage(chat, { ...toComparableContent(content), edit: key }),
			delete: (key = m.key) => sock.sendMessage(chat, { delete: key }),
			download: async (type = 'buffer') => {
				const direct = extractMessageContent(m.message)
				const directType = getContentType(direct)
				const hasDirectMedia = direct && directType && typeof direct[directType] === 'object' && ('url' in direct[directType] || 'directPath' in direct[directType])
				if (hasDirectMedia) {
					return downloadMediaMessage(m, type, {}, { logger: sock.logger, reuploadRequest: sock.updateMediaMessage })
				}
				if (quoted) return quoted.download(type)
				throw new Error('No downloadable media found in message or quoted message')
			},
			ask: (prompt, { timeoutMs = 30_000, filter } = {}) =>
				this.#waitForReply(sock, sessionId, chat, sender, prompt, { quoted: m, timeoutMs, filter }),
			menu: opts => this.formatMenu(ctx.prefix || this.prefixes[0] || '.', opts)
		}
		return ctx
	}

	async #waitForReply(sock, sessionId, chat, sender, prompt, { quoted, timeoutMs, filter }) {
		if (prompt) await sock.sendMessage(chat, toComparableContent(prompt), quoted ? { quoted } : {})
		const askKey = `${sessionId}:${chat}:${normalizeDigits(sender)}`
		if (this.#pendingAsks.has(askKey)) {
			const prev = this.#pendingAsks.get(askKey)
			clearTimeout(prev.timer)
			prev.reject(new Error('Superseded by newer prompt'))
			this.#pendingAsks.delete(askKey)
		}
		if (this.#pendingAsks.size >= this.maxAskQueue) {
			const oldestKey = this.#pendingAsks.keys().next().value
			const oldest = this.#pendingAsks.get(oldestKey)
			clearTimeout(oldest.timer)
			oldest.reject(new Error('Prompt queue capacity reached'))
			this.#pendingAsks.delete(oldestKey)
		}
		return new Promise((resolve, reject) => {
			const timer = setTimeout(() => {
				this.#pendingAsks.delete(askKey)
				reject(new Error('Prompt timed out'))
			}, timeoutMs)
			timer.unref?.()
			this.#pendingAsks.set(askKey, { resolve, reject, timer, filter })
		})
	}

	formatMenu(prefix = '.', { title = '✨ Command Menu', header = '', footer = '' } = {}) {
		const groups = new Map()
		for (const c of this.#registry.values()) {
			if (c.hidden) continue
			if (!groups.has(c.category)) groups.set(c.category, [])
			groups.get(c.category).push(c)
		}
		const lines = [title]
		if (header) lines.push(header)
		for (const [cat, cmds] of groups) {
			lines.push(`\n*• ${cat.toUpperCase()}*`)
			for (const c of cmds) {
				const aliasText = c.aliases.length ? ` (${c.aliases.join(', ')})` : ''
				const descText = c.desc ? ` — ${c.desc}` : ''
				lines.push(`  ${prefix}${c.name}${aliasText}${descText}`)
			}
		}
		if (footer) lines.push(`\n${footer}`)
		return lines.join('\n')
	}

	async #runGuards(cmd, ctx) {
		if (cmd.groupOnly && !ctx.isGroup) {
			await ctx.reply(this.messages.groupOnly)
			return false
		}
		if (cmd.privateOnly && ctx.isGroup) {
			await ctx.reply(this.messages.privateOnly)
			return false
		}
		if (cmd.ownerOnly && !ctx.isOwner) {
			await ctx.reply(this.messages.ownerOnly)
			return false
		}
		if (cmd.adminOnly || cmd.botAdmin) {
			if (!ctx.isGroup) {
				await ctx.reply(this.messages.groupOnly)
				return false
			}
			const { isAdmin, isBotAdmin } = await ctx.checkAdmin()
			ctx.isAdmin = isAdmin
			ctx.isBotAdmin = isBotAdmin
			if (cmd.adminOnly && !isAdmin && !ctx.isOwner) {
				await ctx.reply(this.messages.adminOnly)
				return false
			}
			if (cmd.botAdmin && !isBotAdmin) {
				await ctx.reply(this.messages.botAdmin)
				return false
			}
		}
		const minArgs = Array.isArray(cmd.args) ? cmd.args.length : typeof cmd.args === 'number' ? cmd.args : cmd.args === true ? 1 : 0
		if (minArgs > 0 && ctx.args.length < minArgs) {
			const usageStr = cmd.usage || `${ctx.prefix}${cmd.name} ${Array.isArray(cmd.args) ? cmd.args.map(a => `<${a}>`).join(' ') : '<args>'}`
			await ctx.reply(this.messages.missingArgs(usageStr))
			return false
		}
		if (cmd.cooldownMs > 0 && !ctx.isOwner) {
			const waitSec = this.#checkCooldown(`${ctx.sessionId}:${cmd.name}:${ctx.senderNumber}`, cmd.cooldownMs)
			if (waitSec > 0) {
				await ctx.reply(this.messages.cooldown(waitSec))
				return false
			}
		}
		return true
	}

	async #dispatchWithMiddleware(ctx, finalFn) {
		if (!this.#middlewares.length) return finalFn()
		let idx = -1
		const step = async i => {
			if (i <= idx) throw new Error('next() called multiple times')
			idx = i
			const fn = i === this.#middlewares.length ? finalFn : this.#middlewares[i]
			if (fn) await fn(ctx, () => step(i + 1))
		}
		return step(0)
	}

	async processMessage(sock, m, sessionId = 'default') {
		if (!m?.message) return false
		const chat = m.key?.remoteJid
		if (!chat) return false
		if (this.ignoreStatus && isJidStatusBroadcast(chat)) return false
		if (!this.allowSelf && m.key.fromMe) return false

		const text = extractFastText(m.message)
		const sender = isJidGroup(chat) ? (m.key.participant || chat) : chat
		const askKey = `${sessionId}:${chat}:${normalizeDigits(sender)}`

		// 1. Resolve active ctx.ask() prompt before any command dispatch
		if (this.#pendingAsks.has(askKey)) {
			const pending = this.#pendingAsks.get(askKey)
			const askCtx = this.#buildContext(sock, sessionId, m, text, null)
			if (!pending.filter || (await pending.filter(askCtx))) {
				clearTimeout(pending.timer)
				this.#pendingAsks.delete(askKey)
				pending.resolve(askCtx)
				return true
			}
		}

		// 2. Fast prefix check (drops ordinary chat traffic in ~1µs)
		const pref = this.#matchPrefix(text)
		if (pref && pref.rest) {
			const spaceIdx = pref.rest.search(/\s/)
			const rawCmd = (spaceIdx === -1 ? pref.rest : pref.rest.slice(0, spaceIdx)).toLowerCase()
			const query = spaceIdx === -1 ? '' : pref.rest.slice(spaceIdx + 1).trim()
			const args = query ? query.split(/\s+/) : []
			const parsed = { prefix: pref.prefix, command: rawCmd, args, query }

			const compiled = this.#map.get(rawCmd)
			if (compiled) {
				const ctx = this.#buildContext(sock, sessionId, m, text, parsed)
				if (!(await this.#runGuards(compiled, ctx))) return true
				if (compiled.typing) {
					const presence = compiled.typing === 'recording' ? 'recording' : 'composing'
					sock.sendPresenceUpdate?.(presence, chat).catch(() => {})
				}
				await this.#dispatchWithMiddleware(ctx, () => compiled.run(ctx))
				return true
			}

			if (this.#caseHandlers.length) {
				const ctx = this.#buildContext(sock, sessionId, m, text, parsed)
				await this.#dispatchWithMiddleware(ctx, async () => {
					for (const handler of this.#caseHandlers) await handler(ctx)
				})
				return true
			}
		}

		// 3. Registered regex / predicate triggers (only if registered)
		if (this.#matchers.length && text) {
			for (const matcher of this.#matchers) {
				let matched = false
				if (matcher.pattern instanceof RegExp) matched = matcher.pattern.test(text)
				else matched = !!matcher.pattern(text, m)
				if (!matched) continue

				const ctx = this.#buildContext(sock, sessionId, m, text, null)
				if (matcher.groupOnly && !ctx.isGroup) continue
				if (matcher.privateOnly && ctx.isGroup) continue
				if (matcher.ownerOnly && !ctx.isOwner) continue
				if (matcher.cooldownMs > 0 && !ctx.isOwner) {
					const waitSec = this.#checkCooldown(`${sessionId}:match:${matcher.pattern}:${ctx.senderNumber}`, matcher.cooldownMs)
					if (waitSec > 0) continue
				}
				await this.#dispatchWithMiddleware(ctx, () => matcher.run(ctx))
				return true
			}
		}

		return false
	}

	attach(sock, { sessionId } = {}) {
		if (!sock?.ev) throw new TypeError('attach() requires a Baileys socket with .ev')
		const existing = this.#attachedSockets.get(sock)
		if (existing) return existing

		const resolvedId = sessionId || normalizeDigits(sock.user?.id) || normalizeDigits(sock.authState?.creds?.me?.id) || 'default'
		const onUpsert = async ({ messages, type }) => {
			if (type !== 'notify' && !this.handleAppend) return
			for (let i = 0; i < messages.length; i++) {
				try {
					await this.processMessage(sock, messages[i], resolvedId)
				} catch (err) {
					sock.logger?.error?.({ err }, 'CommandEngine execution error')
				}
			}
		}
		sock.ev.on('messages.upsert', onUpsert)
		const detach = () => {
			sock.ev.off?.('messages.upsert', onUpsert)
			this.#attachedSockets.delete(sock)
		}
		this.#attachedSockets.set(sock, detach)
		return detach
	}

	async loadPluginFile(filePath, { bustCache = false } = {}) {
		const abs = resolve(filePath)
		this.#pluginFiles.add(abs)
		const href = pathToFileURL(abs).href + (bustCache ? `?t=${Date.now()}` : '')
		const mod = await import(href)
		const exp = mod?.default ?? mod

		if (typeof exp === 'function') {
			await exp(this)
		} else if (Array.isArray(exp)) {
			for (const item of exp) this.cmd(item)
		} else if (exp && typeof exp === 'object') {
			if (exp.name || exp.command) {
				this.cmd(exp)
			} else {
				this.commands(exp)
			}
		}
		return abs
	}

	async loadPlugins(dirPath, { recursive = true, watch = false } = {}) {
		const absDir = resolve(dirPath)
		this.#pluginDirs.add(absDir)
		const loaded = []
		const scan = async dir => {
			const entries = await fs.readdir(dir, { withFileTypes: true })
			for (const entry of entries) {
				const full = join(dir, entry.name)
				if (entry.isDirectory()) {
					if (recursive) await scan(full)
				} else if (/\.(js|mjs|cjs)$/i.test(entry.name)) {
					await this.loadPluginFile(full, { bustCache: true })
					loaded.push(full)
				}
			}
		}
		await scan(absDir)

		if (watch) {
			let debounce = null
			const watcher = fsWatch(absDir, { recursive }, (_, filename) => {
				if (!filename || !/\.(js|mjs|cjs)$/i.test(filename)) return
				clearTimeout(debounce)
				debounce = setTimeout(() => {
					this.reloadPlugins().catch(() => {})
				}, 150)
				debounce.unref?.()
			})
			this.#watchers.push(watcher)
		}
		return loaded
	}

	async reloadPlugins() {
		const dirs = [...this.#pluginDirs]
		const files = [...this.#pluginFiles]
		for (const f of files) {
			await this.loadPluginFile(f, { bustCache: true })
		}
		for (const d of dirs) {
			const entries = await fs.readdir(d, { withFileTypes: true }).catch(() => [])
			for (const entry of entries) {
				if (!entry.isDirectory() && /\.(js|mjs|cjs)$/i.test(entry.name)) {
					const full = join(d, entry.name)
					if (!this.#pluginFiles.has(full)) {
						await this.loadPluginFile(full, { bustCache: true })
					}
				}
			}
		}
		return this.size
	}

	destroy() {
		for (const w of this.#watchers) {
			try { w.close() } catch {}
		}
		this.#watchers.length = 0
		for (const pending of this.#pendingAsks.values()) {
			clearTimeout(pending.timer)
			pending.reject(new Error('CommandEngine destroyed'))
		}
		this.#pendingAsks.clear()
		this.#cooldowns.close?.()
	}
}

export const createCommandEngine = options => new CommandEngine(options)
