import { jidNormalizedUser, STORIES_JID } from '../binary/wa-binary.js'
import { getContentType } from './message-compose.js'

const IGNORED_STATUS_TYPES = new Set([
	'protocolMessage',
	'reactionMessage',
	'senderKeyDistributionMessage'
])

const ackBooks = new WeakMap()

/**
 * Start tracking server message acks on a socket so status reactions can verify
 * whether each delivery route was accepted or rejected (e.g. error 479).
 */
function ensureAckBook(sock) {
	let map = ackBooks.get(sock)
	if (!map) {
		map = new Map()
		ackBooks.set(sock, map)
		sock.ws?.on?.('CB:ack,class:message', node => {
			const id = node?.attrs?.id
			if (!id) return
			map.set(id, node.attrs || {})
			if (map.size > 300) map.delete(map.keys().next().value)
		})
	}
	return map
}

function sleep(ms) {
	return new Promise(resolve => setTimeout(resolve, ms))
}

function pickRandom(list) {
	return list[Math.floor(Math.random() * list.length)]
}

function normalizeStatusKey(key) {
	if (!key || !key.id) throw new Error('A status message key with id is required')
	return {
		remoteJid: STORIES_JID,
		id: key.id,
		participant: key.participant,
		...(key.participantAlt ? { participantAlt: key.participantAlt } : {}),
		fromMe: !!key.fromMe
	}
}

/**
 * Check whether an incoming WAMessage is a real status update suitable for viewing/reacting.
 */
export function isStatusMessage(msg, { maxAgeSec = 24 * 3600 } = {}) {
	const key = msg?.key
	if (!key || key.fromMe || key.remoteJid !== STORIES_JID || !key.participant || !msg.message) {
		return false
	}
	const type = getContentType(msg.message)
	if (!type || IGNORED_STATUS_TYPES.has(type)) return false
	if (maxAgeSec > 0 && msg.messageTimestamp) {
		const ageSec = Date.now() / 1000 - Number(msg.messageTimestamp)
		if (ageSec > maxAgeSec) return false
	}
	return true
}

/**
 * Resolve both addressing forms (LID and phone number JID) of a status author when available.
 */
export async function resolveStatusParticipant(sock, key) {
	const mine = sock?.user?.id ? jidNormalizedUser(sock.user.id) : null
	const myLid = sock?.user?.lid ? jidNormalizedUser(sock.user.lid) : null
	const owner = key?.participant ? jidNormalizedUser(key.participant) : ''

	let ownerPn = key?.participantAlt
		? jidNormalizedUser(key.participantAlt)
		: owner.endsWith('@s.whatsapp.net')
			? owner
			: null
	let ownerLid = owner.endsWith('@lid') ? owner : null

	try {
		const mapping = sock?.signalRepository?.lidMapping
		if (!ownerPn && ownerLid && mapping?.getPNForLID) {
			ownerPn = await mapping.getPNForLID(ownerLid)
		}
		if (!ownerLid && ownerPn && mapping?.getLIDForPN) {
			ownerLid = await mapping.getLIDForPN(ownerPn)
		}
		if (ownerPn) ownerPn = jidNormalizedUser(ownerPn)
		if (ownerLid) ownerLid = jidNormalizedUser(ownerLid)
	} catch {
		// LID mapping unavailable; proceed with what we have
	}

	return { mine, myLid, owner, ownerPn, ownerLid }
}

/**
 * Mark one or more status messages as seen (read receipt).
 *
 * @param {object} sock - Baileys socket instance
 * @param {object|object[]} keyOrKeys - Status message key (or WAMessage) or array of them
 */
export async function markStatusSeen(sock, keyOrKeys) {
	if (!sock?.readMessages) throw new Error('markStatusSeen requires a valid socket with readMessages')
	const list = Array.isArray(keyOrKeys) ? keyOrKeys : [keyOrKeys]
	const keys = list.map(item => normalizeStatusKey(item?.key ?? item))
	if (!keys.length) return
	await sock.readMessages(keys)
	return { seen: keys.length, keys }
}

/**
 * React to a WhatsApp Status/Story with an emoji.
 * Sends across all applicable addressing routes (DM LID, DM PN, broadcast LID, broadcast PN)
 * and checks server acks so rejected routes are reported accurately.
 *
 * @param {object} sock - Baileys socket instance
 * @param {object} keyOrMsg - Status message key or full WAMessage
 * @param {string|string[]} [emoji='💚'] - Emoji (or array of emojis to pick from randomly)
 * @param {object} [options]
 * @param {boolean} [options.markSeen=true] - Also mark the status as seen
 * @param {number} [options.ackTimeoutMs=4000] - How long to wait for server ack per route
 * @param {boolean} [options.throwOnFail=true] - Throw if no route was accepted
 */
export async function reactToStatus(sock, keyOrMsg, emoji = '💚', options = {}) {
	if (!sock?.sendMessage) throw new Error('reactToStatus requires a valid socket with sendMessage')
	const rawKey = keyOrMsg?.key ?? keyOrMsg
	const reactKey = normalizeStatusKey(rawKey)
	const chosenEmoji = Array.isArray(emoji)
		? pickRandom(emoji.length ? emoji : ['💚'])
		: String(emoji || '💚')

	const ackTimeoutMs = options.ackTimeoutMs ?? 4000
	const throwOnFail = options.throwOnFail !== false
	const alsoMarkSeen = options.markSeen !== false

	const ackBook = ensureAckBook(sock)
	const { mine, myLid, ownerPn, ownerLid } = await resolveStatusParticipant(sock, rawKey)

	const seenPromise =
		alsoMarkSeen && sock.readMessages
			? sock.readMessages([rawKey]).catch(() => {})
			: Promise.resolve()

	const sendChecked = async (name, to, opts) => {
		const sent = await sock.sendMessage(
			to,
			{ react: { text: chosenEmoji, key: { ...reactKey, fromMe: false } } },
			opts
		)
		const id = sent?.key?.id
		if (!id) return { route: name, to, ok: true }
		const deadline = Date.now() + ackTimeoutMs
		while (Date.now() < deadline) {
			const ack = ackBook.get(id)
			if (ack) {
				return {
					route: name,
					to,
					id,
					ok: !ack.error,
					...(ack.error ? { error: ack.error } : {})
				}
			}
			await sleep(100)
		}
		return { route: name, to, id, ok: false, timeout: true }
	}

	const lidOnly = [...new Set([ownerLid, myLid].filter(Boolean))]
	const pnOnly = [...new Set([ownerPn, mine].filter(Boolean))]
	const tries = []
	if (ownerLid) tries.push(['dm-lid', ownerLid, {}])
	if (ownerPn) tries.push(['dm-pn', ownerPn, {}])
	if (lidOnly.length) tries.push(['broadcast-lid', STORIES_JID, { statusJidList: lidOnly }])
	if (pnOnly.length) tries.push(['broadcast-pn', STORIES_JID, { statusJidList: pnOnly }])

	if (!tries.length) {
		throw new Error('Could not determine any valid recipient route for status reaction')
	}

	const [routes] = await Promise.all([
		Promise.all(
			tries.map(([name, to, opts]) =>
				sendChecked(name, to, opts).catch(err => ({
					route: name,
					to,
					ok: false,
					error: err?.message || String(err)
				}))
			)
		),
		seenPromise
	])

	const okCount = routes.filter(r => r.ok).length
	if (!okCount && throwOnFail) {
		const err = new Error('Status react was not accepted on any route')
		err.routes = routes
		throw err
	}

	return { ok: okCount > 0, accepted: okCount, emoji: chosenEmoji, key: reactKey, routes }
}

/**
 * Attach an automatic status viewer & reactor queue to a socket.
 * Runs with human-like delay, bounded concurrency, TTL deduplication, and queue cap.
 *
 * @param {object} sock - Baileys socket instance
 * @param {object} [options]
 * @param {boolean} [options.view=true] - Automatically mark statuses as seen
 * @param {boolean} [options.react=false] - Automatically react to statuses
 * @param {string[]} [options.emojis=['💚']] - Pool of reaction emojis
 * @param {number[]} [options.delayRangeMs=[200, 700]] - Random [min, max] delay before acting
 * @param {number} [options.concurrency=3] - Max parallel status tasks
 * @param {number} [options.maxQueue=100] - Max pending queue size
 * @param {number} [options.maxAgeSec=86400] - Ignore statuses older than this (seconds)
 * @param {number} [options.dedupMax=1000] - Max remembered status IDs
 * @param {function} [options.onSeen] - Callback(msg) after marking seen
 * @param {function} [options.onReact] - Callback(msg, result) after reacting
 * @param {function} [options.onError] - Callback(err, msg) on error
 */
export function createAutoStatusHandler(sock, options = {}) {
	if (!sock?.ev?.on) throw new Error('createAutoStatusHandler requires a valid socket with ev')

	const cfg = {
		view: options.view !== false,
		react: !!options.react,
		emojis: Array.isArray(options.emojis) && options.emojis.length ? options.emojis : ['💚'],
		delayRangeMs: Array.isArray(options.delayRangeMs) ? options.delayRangeMs : [200, 700],
		concurrency: Math.max(1, options.concurrency ?? 3),
		maxQueue: Math.max(1, options.maxQueue ?? 100),
		maxAgeSec: options.maxAgeSec ?? 24 * 3600,
		dedupMax: Math.max(10, options.dedupMax ?? 1000),
		ackTimeoutMs: options.ackTimeoutMs ?? 4000,
		onSeen: options.onSeen,
		onReact: options.onReact,
		onError: options.onError
	}

	const done = new Map() // statusId -> expiresAt
	const pending = []
	let active = 0
	let stopped = false
	let seenCount = 0
	let reactCount = 0

	const markDone = id => {
		done.delete(id)
		while (done.size >= cfg.dedupMax) done.delete(done.keys().next().value)
		done.set(id, Date.now() + 24 * 3600 * 1000)
	}

	const isDone = id => {
		const exp = done.get(id)
		if (!exp) return false
		if (exp < Date.now()) {
			done.delete(id)
			return false
		}
		return true
	}

	const pump = () => {
		while (!stopped && active < cfg.concurrency && pending.length) {
			const job = pending.shift()
			active++
			job().finally(() => {
				active--
				pump()
			})
		}
	}

	const enqueue = msg => {
		if (stopped || (!cfg.view && !cfg.react)) return
		if (!isStatusMessage(msg, { maxAgeSec: cfg.maxAgeSec })) return
		const id = msg.key.id
		if (isDone(id) || pending.length + active >= cfg.maxQueue) return
		markDone(id)

		pending.push(async () => {
			try {
				const [minD, maxD] = cfg.delayRangeMs
				const waitMs = minD + Math.random() * Math.max(0, maxD - minD)
				if (waitMs > 0) await sleep(waitMs)
				if (stopped) return

				const tasks = []
				if (cfg.view) {
					tasks.push(
						markStatusSeen(sock, msg.key).then(() => {
							seenCount++
							cfg.onSeen?.(msg)
						})
					)
				}
				if (cfg.react) {
					tasks.push(
						reactToStatus(sock, msg.key, cfg.emojis, {
							markSeen: !cfg.view,
							ackTimeoutMs: cfg.ackTimeoutMs
						}).then(res => {
							reactCount++
							cfg.onReact?.(msg, res)
						})
					)
				}
				const results = await Promise.allSettled(tasks)
				for (const r of results) {
					if (r.status === 'rejected') cfg.onError?.(r.reason, msg)
				}
			} catch (err) {
				cfg.onError?.(err, msg)
			}
		})
		pump()
	}

	const onUpsert = ({ messages }) => {
		if (!Array.isArray(messages)) return
		for (const m of messages) {
			if (m?.key?.remoteJid === STORIES_JID) enqueue(m)
		}
	}

	ensureAckBook(sock)
	sock.ev.on('messages.upsert', onUpsert)

	return {
		stop() {
			stopped = true
			pending.length = 0
			sock.ev.off?.('messages.upsert', onUpsert)
		},
		get seenCount() {
			return seenCount
		},
		get reactCount() {
			return reactCount
		},
		get queueSize() {
			return pending.length + active
		},
		get config() {
			return { ...cfg }
		}
	}
}
