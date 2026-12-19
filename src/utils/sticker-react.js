const RCS_BYTES = ['mediaKey', 'fileSha256', 'fileEncSha256']
const RCS_KEEP = [
	'url',
	'directPath',
	'mimetype',
	'height',
	'width',
	'fileLength',
	'mediaKeyTimestamp',
	'isAnimated',
	'isLottie',
	...RCS_BYTES
]

const rcsNum = v => (v && typeof v === 'object' && typeof v.toNumber === 'function' ? v.toNumber() : v)
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

/**
 * Extract a stickerMessage proto node from a message / quoted message object.
 */
export function extractStickerReactNode(msgOrQuoted) {
	if (!msgOrQuoted) return null
	const inner = msgOrQuoted.message ?? msgOrQuoted
	return (
		inner.stickerMessage ||
		inner.lottieStickerMessage?.message?.stickerMessage ||
		(inner.mediaKey && inner.directPath ? inner : null)
	)
}

/**
 * Serialize a stickerMessage node into a JSON-safe object suitable for storing in DB/config.
 * Returns null if the sticker has no mediaKey or directPath.
 */
export function packStickerReact(nodeOrMsg) {
	const node = extractStickerReactNode(nodeOrMsg)
	if (!node) return null
	const out = {}
	for (const k of RCS_KEEP) {
		const v = node[k]
		if (v === undefined || v === null) continue
		out[k] = RCS_BYTES.includes(k) ? Buffer.from(v).toString('base64') : rcsNum(v)
	}
	return out.mediaKey && out.directPath ? out : null
}

/**
 * Restore a packed sticker react object back into a stickerMessage proto object.
 */
export function unpackStickerReact(saved) {
	if (!saved || typeof saved !== 'object') throw new Error('Invalid saved sticker react object')
	const out = { ...saved }
	for (const k of RCS_BYTES) {
		if (out[k]) {
			out[k] = Buffer.isBuffer(out[k]) ? out[k] : Buffer.from(out[k], 'base64')
		}
	}
	if (out.fileLength !== undefined) out.fileLength = Number(out.fileLength)
	return out
}

/**
 * Send one or more stacked sticker reactions (messageAssociation type 11) on a target message.
 *
 * @param {object} sock - Baileys socket instance
 * @param {string} chatJid - Chat JID where the target message lives
 * @param {object} targetKey - Message key ({ id, fromMe?, participant? }) of the message to react to
 * @param {object} sticker - Packed sticker react object, raw stickerMessage, or WAMessage containing a sticker
 * @param {number} [count=1] - Number of stacked sticker reactions to send
 * @param {object} [options]
 * @param {number} [options.maxCount=15] - Safety cap on stacked reactions per call
 * @param {number} [options.delayMs=350] - Delay in ms between stacked reactions
 * @returns {Promise<{ sent: number, targetKey: object }>}
 */
export async function sendStickerReact(sock, chatJid, targetKey, sticker, count = 1, options = {}) {
	if (!sock?.relayMessage) throw new Error('sendStickerReact requires a valid socket with relayMessage')
	if (!chatJid) throw new Error('sendStickerReact requires a chatJid')
	if (!targetKey?.id) throw new Error('sendStickerReact requires targetKey with id')

	const maxCount = options.maxCount ?? 15
	const delayMs = options.delayMs ?? 350
	const total = Math.min(maxCount, Math.max(1, Number.isInteger(count) ? count : 1))

	// Accept packed JSON sticker, raw stickerMessage, or WAMessage/quoted message
	const isPacked = sticker && typeof sticker.mediaKey === 'string'
	let stickerMsg
	if (isPacked) {
		stickerMsg = unpackStickerReact(sticker)
	} else {
		const packed = packStickerReact(sticker)
		if (!packed) throw new Error('Sticker cannot be used as a reaction (missing mediaKey or directPath)')
		stickerMsg = unpackStickerReact(packed)
	}

	const key = {
		remoteJid: chatJid,
		fromMe: !!targetKey.fromMe,
		id: targetKey.id
	}
	if (targetKey.participant && chatJid.endsWith('@g.us')) {
		key.participant = targetKey.participant
	}

	let sent = 0
	for (let i = 0; i < total; i++) {
		await sock.relayMessage(
			chatJid,
			{
				messageContextInfo: {
					messageAssociation: {
						associationType: 11,
						parentMessageKey: key
					}
				},
				stickerMessage: stickerMsg
			},
			{ messageId: sock.generateMessageTag() }
		)
		sent++
		if (i < total - 1 && delayMs > 0) await sleep(delayMs)
	}

	return { sent, targetKey: key }
}

/**
 * In-memory slot manager for saved sticker reactions (mirrors .addrcs / .listrcs / .delrcs).
 * Use .toJSON() / .load() to persist slots in your own database or config file.
 */
export function createStickerReactStore({ maxSlots = 20, initialSlots = {} } = {}) {
	const slots = { ...initialSlots }
	return {
		maxSlots,
		set(slot, stickerOrNode) {
			const packed = typeof stickerOrNode?.mediaKey === 'string' ? stickerOrNode : packStickerReact(stickerOrNode)
			if (!packed) throw new Error('This sticker cannot be saved (missing mediaKey or directPath)')
			let idx = Number.parseInt(slot, 10)
			if (!Number.isInteger(idx)) {
				idx = 1
				while (slots[String(idx)] && idx <= maxSlots) idx++
			}
			if (idx < 1 || idx > maxSlots) throw new Error(`No free slot (1 to ${maxSlots})`)
			slots[String(idx)] = packed
			return { slot: idx, data: packed }
		},
		get(slot) {
			return slots[String(slot)] || null
		},
		delete(slot) {
			const key = String(slot)
			if (!slots[key]) return false
			delete slots[key]
			return true
		},
		list() {
			return Object.keys(slots)
				.map(Number)
				.sort((a, b) => a - b)
		},
		toJSON() {
			return { ...slots }
		},
		load(data) {
			for (const k of Object.keys(slots)) delete slots[k]
			if (data && typeof data === 'object') {
				for (const [k, v] of Object.entries(data)) slots[k] = v
			}
		}
	}
}
