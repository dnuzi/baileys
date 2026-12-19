import { proto } from '../../WAProto/index.js'
import { downloadMediaMessage } from './message-compose.js'

export const VIEW_ONCE_WRAPPERS = ['viewOnceMessage', 'viewOnceMessageV2', 'viewOnceMessageV2Extension']
export const VIEW_ONCE_TYPES = ['imageMessage', 'videoMessage', 'ptvMessage', 'audioMessage']

/**
 * Unwrap a message (including nested ephemeral/deviceSent/documentWithCaption wrappers)
 * and return its inner media or text descriptor along with whether it is view-once.
 *
 * @param {object} message - WAMessage.message or quotedMessage
 * @returns {{ type: string, node: object, viewOnce: boolean } | null}
 */
export function extractViewOnceMedia(message) {
	let cur = message
	let viewOnce = false
	for (let i = 0; i < 8 && cur; i++) {
		const w = [...VIEW_ONCE_WRAPPERS, 'ephemeralMessage', 'deviceSentMessage', 'documentWithCaptionMessage'].find(
			k => cur[k]?.message
		)
		if (!w) break
		if (VIEW_ONCE_WRAPPERS.includes(w)) viewOnce = true
		cur = cur[w].message
	}
	if (cur?.conversation) return { type: 'extendedTextMessage', node: { text: cur.conversation }, viewOnce }
	const type = [...VIEW_ONCE_TYPES, 'extendedTextMessage'].find(k => cur?.[k])
	return type ? { type, node: cur[type], viewOnce: viewOnce || !!cur[type].viewOnce } : null
}

/**
 * Check whether a WAMessage or proto Message object is a view-once message.
 */
export function isViewOnceMessage(msgOrMessage) {
	const raw = msgOrMessage?.message ?? msgOrMessage
	return !!extractViewOnceMedia(raw)?.viewOnce
}

/**
 * Small bounded TTL cache for incoming view-once messages (stores download keys only, no media bytes).
 */
export function createViewOnceCache({ ttlMs = 24 * 60 * 60 * 1000, max = 200 } = {}) {
	const map = new Map()
	const makeKey = (chatJid, msgId) => `${chatJid || ''}|${msgId || ''}`
	return {
		get(chatJid, msgId) {
			const k = makeKey(chatJid, msgId)
			const e = map.get(k)
			if (!e) return undefined
			if (e.exp < Date.now()) {
				map.delete(k)
				return undefined
			}
			return e.v
		},
		set(chatJid, msgId, msg) {
			if (max <= 0 || !chatJid || !msgId || !msg) return false
			const k = makeKey(chatJid, msgId)
			map.delete(k)
			while (map.size >= max) map.delete(map.keys().next().value)
			map.set(k, { v: msg, exp: Date.now() + ttlMs })
			return true
		},
		has(chatJid, msgId) {
			return this.get(chatJid, msgId) !== undefined
		},
		delete(chatJid, msgId) {
			return map.delete(makeKey(chatJid, msgId))
		},
		clear() {
			map.clear()
		},
		sweep() {
			const now = Date.now()
			for (const [k, e] of map) {
				if (e.exp < now) map.delete(k)
			}
		},
		get size() {
			return map.size
		}
	}
}

/**
 * Patch proto.ClientPayload.encode globally so logins identify as Android.
 * (WhatsApp delivers view-once media keys only to phone devices.)
 * Note: makeWASocket({ androidLogin: true }) already handles this per-socket inside generateLoginNode.
 */
let _androidPatched = false
export function enableAndroidLogin() {
	if (_androidPatched) return true
	const payload = proto?.ClientPayload
	if (!payload?.encode) return false
	const prevEncode = payload.encode
	payload.encode = function (message, writer) {
		if (message?.userAgent && !message.devicePairingData) {
			message.userAgent.platform = payload.UserAgent.Platform.ANDROID
			message.userAgent.osVersion = '13'
			delete message.webInfo
		}
		return prevEncode.call(this, message, writer)
	}
	_androidPatched = true
	return true
}

/**
 * Decrypt and extract a view-once message (supports direct view-once messages or replies to view-once messages).
 * Uses sock.viewOnceCache when available so quoted copies missing mediaKey can still be decrypted.
 *
 * @param {object} sock - Baileys socket instance
 * @param {object} msg - WAMessage (either the view-once message itself or a message replying to one)
 * @param {object} [options]
 * @param {'buffer'|'stream'} [options.type='buffer'] - Output type for media download
 * @param {string} [options.sendTo] - Optional JID to automatically resend the decrypted message/media to
 * @param {object} [options.quoted] - Optional quoted message when sendTo is specified
 * @param {object} [options.cache] - Optional custom view-once cache (defaults to sock.viewOnceCache)
 * @param {object} [options.logger] - Optional logger passed to downloadMediaMessage
 * @param {object} [options.downloadOptions] - Extra options passed to downloadMediaMessage
 * @returns {Promise<{ type: string, kind: string, node: object, key: object, caption: string, mimetype?: string, ptt?: boolean, text?: string, buffer?: Buffer, stream?: import('stream').Readable, content: object }>}
 */
export async function decryptViewOnce(sock, msg, options = {}) {
	if (!msg) throw new Error('decryptViewOnce requires a message object')

	const outputType = options.type === 'stream' ? 'stream' : 'buffer'
	const cache = options.cache ?? sock?.viewOnceCache
	const chatJid = msg.key?.remoteJid

	// Check if msg itself is view-once
	let found = extractViewOnceMedia(msg.message)
	let sourceKey = msg.key
	let usedQuoted = false

	// Otherwise inspect quoted contextInfo
	if (!found?.viewOnce) {
		const rawMsg = msg.message || {}
		const msgType = Object.keys(rawMsg).find(k => rawMsg[k]?.contextInfo)
		const ctx = (msgType ? rawMsg[msgType]?.contextInfo : null) || msg.msg?.contextInfo
		if (!ctx?.quotedMessage) {
			throw new Error('Message is not a view-once message and does not quote one')
		}
		usedQuoted = true
		const saved = cache?.get?.(chatJid, ctx.stanzaId)
		found = (saved && extractViewOnceMedia(saved.message)) || extractViewOnceMedia(ctx.quotedMessage)
		sourceKey = saved?.key || {
			remoteJid: chatJid,
			id: ctx.stanzaId,
			participant: ctx.participant,
			fromMe: false
		}
	}

	if (!found?.viewOnce) {
		throw new Error('Target message is not a view-once message')
	}

	const { type, node } = found

	if (type === 'extendedTextMessage') {
		const text = node.text || ''
		const content = { text }
		if (options.sendTo && sock?.sendMessage) {
			await sock.sendMessage(options.sendTo, content, options.quoted ? { quoted: options.quoted } : {})
		}
		return { type, kind: type, node, key: sourceKey, caption: text, text, content }
	}

	if (!node.mediaKey) {
		throw new Error(
			usedQuoted
				? 'No mediaKey found for this quoted view-once message. Ensure the message was received while online with view-once caching enabled (and androidLogin: true).'
				: 'No mediaKey found on this view-once message. Ensure androidLogin is enabled so WhatsApp sends view-once media keys.'
		)
	}

	const kind = type === 'ptvMessage' ? 'videoMessage' : type
	const source = {
		key: sourceKey,
		message: { [kind]: node }
	}

	const data = await downloadMediaMessage(
		source,
		outputType,
		options.downloadOptions || {},
		{
			logger: options.logger ?? sock?.logger,
			reuploadRequest: sock?.updateMediaMessage
		}
	)

	const caption = node.caption || ''
	let content
	if (kind === 'imageMessage') {
		content = { image: data, caption, ...(node.mimetype ? { mimetype: node.mimetype } : {}) }
	} else if (kind === 'audioMessage') {
		content = { audio: data, mimetype: node.mimetype || 'audio/ogg; codecs=opus', ptt: !!node.ptt }
	} else {
		content = {
			video: data,
			mimetype: node.mimetype || 'video/mp4',
			...(type === 'ptvMessage' ? { ptv: true } : { caption })
		}
	}

	if (options.sendTo && sock?.sendMessage) {
		await sock.sendMessage(options.sendTo, content, options.quoted ? { quoted: options.quoted } : {})
	}

	return {
		type,
		kind,
		node,
		key: sourceKey,
		caption,
		mimetype: node.mimetype,
		ptt: !!node.ptt,
		...(outputType === 'stream' ? { stream: data } : { buffer: data }),
		content
	}
}
