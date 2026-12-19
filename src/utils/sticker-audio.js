import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { proto } from '../../WAProto/index.js'
import { prepareWAMessageMedia } from './message-compose.js'

const SA_FIT =
	'scale=512:512:force_original_aspect_ratio=decrease,format=rgba,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=#00000000,setsar=1'
const DEFAULT_MAX_AUDIO_SEC = 300
const DEFAULT_MAX_VIDEO_SEC = 25

let _cachedFfmpegBin = null
function resolveFfmpegBin(customPath) {
	if (customPath) return customPath
	if (_cachedFfmpegBin) return _cachedFfmpegBin
	let bin = 'ffmpeg'
	try {
		const req = createRequire(import.meta.url)
		bin = req('@ffmpeg-installer/ffmpeg').path || 'ffmpeg'
	} catch {
		// optional package not installed; fall back to system ffmpeg
	}
	_cachedFfmpegBin = bin
	return bin
}

function runFfmpeg(args, { ffmpegPath, timeoutMs = 180_000 } = {}) {
	const bin = resolveFfmpegBin(ffmpegPath)
	return new Promise((resolve, reject) => {
		const noFfmpeg = () =>
			reject(
				new Error(
					'ffmpeg is not available. Install ffmpeg on your system or add @ffmpeg-installer/ffmpeg.'
				)
			)
		let proc
		let stderr = ''
		try {
			proc = spawn(bin, ['-hide_banner', ...args], {
				stdio: ['ignore', 'ignore', 'pipe'],
				timeout: timeoutMs,
				killSignal: 'SIGKILL'
			})
		} catch {
			return noFfmpeg()
		}
		proc.stderr.on('data', d => {
			stderr = (stderr + d).slice(-4000)
		})
		proc.on('error', noFfmpeg)
		proc.on('close', code =>
			code === 0
				? resolve(stderr)
				: reject(
						new Error(
							`ffmpeg failed: ${stderr.split(/[\r\n]+/).filter(Boolean).pop() || `code ${code}`}`
						)
					)
		)
	})
}

async function withTempFiles(inExt, outExt, buffer, work, tmpDir = os.tmpdir()) {
	const id = crypto.randomBytes(6).toString('hex')
	const inPath = path.join(tmpDir, `baileys_sa_${id}.${inExt}`)
	const outPath = path.join(tmpDir, `baileys_sa_${id}_out.${outExt}`)
	try {
		await fs.promises.writeFile(inPath, buffer)
		return await work(inPath, outPath)
	} finally {
		fs.promises.unlink(inPath).catch(() => {})
		fs.promises.unlink(outPath).catch(() => {})
	}
}

/**
 * Patch proto.Message and proto.Message.StickerMessage so stickers can carry an embedded
 * audioMessage (field 26 / tag 210) inside an audioStickerMessage FutureProofMessage wrapper (tag 1074).
 * Safe to call multiple times (idempotent).
 */
export function patchAudioStickerProto() {
	const M = proto?.Message
	if (!M || M.__audioStickerPatchedV3) return false

	if (M.StickerMessage) {
		const prevStickerEncode = M.StickerMessage.encode
		M.StickerMessage.encode = function (message, writer) {
			const audio = message?.audioMessage
			if (audio && Object.prototype.hasOwnProperty.call(message, 'audioMessage')) {
				delete message.audioMessage
			}
			const w = prevStickerEncode.call(this, message, writer)
			if (audio && M.AudioMessage) {
				message.audioMessage = audio
				M.AudioMessage.encode(audio, w.uint32(210).fork()).ldelim()
			}
			return w
		}
		if (typeof M.StickerMessage.fromObject === 'function') {
			const prev = M.StickerMessage.fromObject
			M.StickerMessage.fromObject = function (object) {
				const msg = prev.call(this, object)
				if (object?.audioMessage) {
					msg.audioMessage = M.AudioMessage?.fromObject
						? M.AudioMessage.fromObject(object.audioMessage)
						: object.audioMessage
				}
				return msg
			}
		}
	}

	const prevMsgEncode = M.encode
	M.encode = function (message, writer) {
		const asm = message?.audioStickerMessage
		if (asm) {
			if (Object.prototype.hasOwnProperty.call(message, 'stickerMessage')) delete message.stickerMessage
			if (Object.prototype.hasOwnProperty.call(message, 'audioStickerMessage')) delete message.audioStickerMessage
		}
		const w = prevMsgEncode.call(this, message, writer)
		if (asm && M.FutureProofMessage) {
			message.audioStickerMessage = asm
			M.FutureProofMessage.encode(asm, w.uint32(1074).fork()).ldelim()
		}
		return w
	}

	if (typeof M.fromObject === 'function') {
		const prev = M.fromObject
		M.fromObject = function (object) {
			const msg = prev.call(this, object)
			if (object?.audioStickerMessage) {
				const inner = object.audioStickerMessage.message || object.audioStickerMessage
				if (
					inner?.stickerMessage &&
					object.audioStickerMessage.message?.stickerMessage?.audioMessage
				) {
					inner.stickerMessage.audioMessage =
						object.audioStickerMessage.message.stickerMessage.audioMessage
				}
				msg.audioStickerMessage = { message: inner }
				delete msg.stickerMessage
				if (inner) Object.setPrototypeOf(msg, inner)
			}
			return msg
		}
	}

	M.__audioStickerPatchedV3 = true
	return true
}

/**
 * Check if a Buffer is a valid RIFF/WEBP image.
 */
export function isWebpBuffer(buf) {
	return (
		Buffer.isBuffer(buf) &&
		buf.length >= 16 &&
		buf.toString('ascii', 0, 4) === 'RIFF' &&
		buf.toString('ascii', 8, 12) === 'WEBP'
	)
}

/**
 * Check if a WebP Buffer is animated.
 */
export function isAnimatedWebp(buf) {
	return (
		Buffer.isBuffer(buf) &&
		buf.length >= 22 &&
		((buf.toString('ascii', 12, 16) === 'VP8X' && (buf[20] & 0x02) !== 0) ||
			buf.includes(Buffer.from('ANIM')))
	)
}

/**
 * Read pixel dimensions [width, height] from a WebP Buffer.
 */
export function webpSize(buf) {
	if (!Buffer.isBuffer(buf) || buf.length < 30) return [512, 512]
	const id = buf.toString('ascii', 12, 16)
	if (id === 'VP8X') return [buf.readUIntLE(24, 3) + 1, buf.readUIntLE(27, 3) + 1]
	if (id === 'VP8 ') return [buf.readUInt16LE(26) & 0x3fff, buf.readUInt16LE(28) & 0x3fff]
	if (id === 'VP8L') {
		const v = buf.readUInt32LE(21)
		return [(v & 0x3fff) + 1, ((v >>> 14) & 0x3fff) + 1]
	}
	return [512, 512]
}

/**
 * Inject WhatsApp sticker pack EXIF metadata into a WebP Buffer.
 */
export function addWebpExif(
	webp,
	{ packname = 'Baileys', author = 'DanuZz', packId = 'com.dnuz.audiosticker', emojis = ['🔊'] } = {}
) {
	if (!isWebpBuffer(webp)) return webp
	const json = {
		'sticker-pack-id': packId,
		'sticker-pack-name': String(packname),
		'sticker-pack-publisher': String(author),
		emojis
	}
	const head = Buffer.from([
		0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00, 0x01, 0x00, 0x41, 0x57, 0x07, 0x00, 0x00, 0x00,
		0x00, 0x00, 0x16, 0x00, 0x00, 0x00
	])
	const body = Buffer.from(JSON.stringify(json), 'utf-8')
	const exif = Buffer.concat([head, body])
	exif.writeUIntLE(body.length, 14, 4)

	const chunks = []
	let off = 12
	let hasVp8x = false
	let anim = false
	while (off + 8 <= webp.length) {
		const id = webp.toString('ascii', off, off + 4)
		const size = webp.readUInt32LE(off + 4)
		const end = Math.min(webp.length, off + 8 + size + (size % 2))
		if (id === 'VP8X') hasVp8x = true
		if (id === 'ANIM' || id === 'ANMF') anim = true
		if (id !== 'EXIF') chunks.push({ id, raw: Buffer.from(webp.subarray(off, end)) })
		off = end
	}

	if (!hasVp8x) {
		const vp8x = Buffer.alloc(18)
		vp8x.write('VP8X', 0, 4, 'ascii')
		vp8x.writeUInt32LE(10, 4)
		vp8x[8] = 0x18
		const [w, h] = webpSize(webp)
		vp8x.writeUIntLE(w - 1, 12, 3)
		vp8x.writeUIntLE(h - 1, 15, 3)
		chunks.unshift({ id: 'VP8X', raw: vp8x })
	} else {
		const e = chunks.find(x => x.id === 'VP8X')
		if (e && e.raw.length >= 18) {
			e.raw[8] |= 0x08
			if (anim) e.raw[8] |= 0x02
		}
	}

	const eh = Buffer.alloc(8)
	eh.write('EXIF', 0, 4, 'ascii')
	eh.writeUInt32LE(exif.length, 4)
	chunks.push({
		id: 'EXIF',
		raw: Buffer.concat([eh, exif, exif.length % 2 ? Buffer.from([0]) : Buffer.alloc(0)])
	})

	const all = Buffer.concat(chunks.map(x => x.raw))
	const hd = Buffer.alloc(12)
	hd.write('RIFF', 0, 4, 'ascii')
	hd.writeUInt32LE(all.length + 4, 4)
	hd.write('WEBP', 8, 4, 'ascii')
	return Buffer.concat([hd, all])
}

/**
 * Convert an image Buffer into a 512x512 WebP sticker Buffer via ffmpeg.
 */
export function convertImageToWebp(buffer, options = {}) {
	return withTempFiles(
		options.inputExt || 'jpg',
		'webp',
		buffer,
		async (inPath, outPath) => {
			await runFfmpeg(
				['-y', '-i', inPath, '-vf', SA_FIT, '-c:v', 'libwebp', '-lossless', '0', '-q:v', '80', '-an', outPath],
				options
			)
			return fs.promises.readFile(outPath)
		},
		options.tmpDir
	)
}

/**
 * Convert a video Buffer into an animated 512x512 WebP sticker Buffer via ffmpeg,
 * automatically stepping down fps/quality until it fits WhatsApp's sticker size limit.
 */
export function convertVideoToWebp(buffer, options = {}) {
	const maxSec = options.maxVideoSec ?? DEFAULT_MAX_VIDEO_SEC
	const maxBytes = options.maxBytes ?? 880 * 1024
	return withTempFiles(
		options.inputExt || 'mp4',
		'webp',
		buffer,
		async (inPath, outPath) => {
			let webp = null
			for (const [fps, qv] of [
				[10, 50],
				[8, 36],
				[6, 24],
				[5, 16]
			]) {
				await runFfmpeg(
					[
						'-y',
						'-i',
						inPath,
						'-t',
						String(maxSec),
						'-vf',
						`fps=${fps},${SA_FIT}`,
						'-c:v',
						'libwebp',
						'-lossless',
						'0',
						'-compression_level',
						'6',
						'-q:v',
						String(qv),
						'-loop',
						'0',
						'-preset',
						'picture',
						'-an',
						'-vsync',
						'0',
						outPath
					],
					options
				)
				webp = await fs.promises.readFile(outPath)
				if (webp.length <= maxBytes) break
			}
			return webp
		},
		options.tmpDir
	)
}

function guessAudioExt(mime = '', isVideo = false) {
	if (isVideo) return 'mp4'
	const m = String(mime).toLowerCase()
	if (/ogg|opus/.test(m)) return 'ogg'
	if (/mp4|m4a|aac/.test(m)) return 'm4a'
	return 'mp3'
}

/**
 * Convert an audio or video Buffer to mono 48kHz Opus OGG and upload it as an audioMessage
 * ready to be embedded inside a sticker.
 */
export async function prepareStickerAudio(sock, buffer, options = {}) {
	const maxSec = options.maxAudioSec ?? DEFAULT_MAX_AUDIO_SEC
	const ext = options.inputExt || guessAudioExt(options.mimetype, options.isVideo)
	const { ogg, secs } = await withTempFiles(
		ext,
		'ogg',
		buffer,
		async (inPath, outPath) => {
			const log = await runFfmpeg(
				[
					'-y',
					'-i',
					inPath,
					'-vn',
					'-map',
					'0:a:0',
					'-t',
					String(maxSec),
					'-af',
					'aresample=48000:async=1:first_pts=0',
					'-c:a',
					'libopus',
					'-b:a',
					'24k',
					'-vbr',
					'on',
					'-compression_level',
					'10',
					'-ac',
					'1',
					'-ar',
					'48000',
					'-application',
					'audio',
					'-avoid_negative_ts',
					'make_zero',
					'-f',
					'ogg',
					outPath
				],
				options
			)
			const t = [...log.matchAll(/time=(\d+):(\d+):(\d+(?:\.\d+)?)/g)].pop()
			return {
				ogg: await fs.promises.readFile(outPath),
				secs: t ? +t[1] * 3600 + +t[2] * 60 + +t[3] : 0
			}
		},
		options.tmpDir
	)

	if (!ogg || ogg.length < 200) throw new Error('The audio track is empty or too short.')

	const { audioMessage } = await prepareWAMessageMedia(
		{ audio: ogg, mimetype: 'audio/ogg; codecs=opus', ptt: true },
		{ upload: sock.waUploadToServer }
	)
	audioMessage.seconds = Math.max(1, Math.min(maxSec, Math.round(secs || options.seconds || 5)))
	audioMessage.ptt = true
	audioMessage.mimetype = 'audio/ogg; codecs=opus'
	if (!audioMessage.waveform?.length) {
		const wf = Buffer.alloc(64)
		for (let i = 0; i < 64; i++) wf[i] = 18 + ((ogg[(i * 19 + 7) % ogg.length] || i * 11) % 76)
		audioMessage.waveform = wf
	}
	return audioMessage
}

async function resolveInputBuffer(input) {
	if (Buffer.isBuffer(input)) return input
	if (input && typeof input === 'object' && input.url) {
		const u = String(input.url)
		if (/^https?:\/\//i.test(u)) {
			const res = await fetch(u)
			if (!res.ok) throw new Error(`Failed to fetch media (${res.status}): ${u}`)
			return Buffer.from(await res.arrayBuffer())
		}
		return fs.promises.readFile(u)
	}
	if (typeof input === 'string') {
		if (/^https?:\/\//i.test(input)) {
			const res = await fetch(input)
			if (!res.ok) throw new Error(`Failed to fetch media (${res.status}): ${input}`)
			return Buffer.from(await res.arrayBuffer())
		}
		return fs.promises.readFile(input)
	}
	throw new Error('Expected a Buffer, file path, URL, or { url } object')
}

/**
 * Send a sticker that plays audio (audioStickerMessage).
 *
 * @param {object} sock - Baileys socket instance
 * @param {string} chatJid - Target chat JID
 * @param {object} options
 * @param {Buffer|string|{url:string}} [options.sticker] - WebP, image, or video input
 * @param {Buffer|string|{url:string}} [options.image] - Alias for static image input
 * @param {Buffer|string|{url:string}} [options.video] - Alias for video input (uses its audio if options.audio is omitted)
 * @param {Buffer|string|{url:string}} [options.audio] - Audio input (required unless video input has an audio track)
 * @param {boolean} [options.isAnimated] - Force animated flag (auto-detected otherwise)
 * @param {string} [options.packname] - Sticker pack name EXIF
 * @param {string} [options.author] - Sticker author EXIF
 * @param {string} [options.packId] - Sticker pack ID EXIF
 * @param {string[]} [options.emojis] - Sticker emojis EXIF
 * @param {string} [options.audioMime] - Audio MIME type hint
 * @param {number} [options.seconds] - Fallback audio duration in seconds
 * @param {number} [options.maxAudioSec=300] - Max audio length in seconds
 * @param {number} [options.maxVideoSec=25] - Max video length in seconds
 * @param {string} [options.ffmpegPath] - Custom ffmpeg binary path
 * @param {string} [options.tmpDir] - Custom temp directory
 */
export async function sendStickerAudio(sock, chatJid, options = {}) {
	if (!sock?.relayMessage || !sock?.waUploadToServer) {
		throw new Error('sendStickerAudio requires a valid connected socket')
	}
	if (!chatJid) throw new Error('sendStickerAudio requires a chatJid')

	const isVideoInput = !!options.video
	const isImageInput = !!options.image
	const visualInput = options.sticker ?? options.video ?? options.image
	if (!visualInput) {
		throw new Error('sendStickerAudio requires sticker, image, or video input')
	}

	const visualBuf = await resolveInputBuffer(visualInput)
	let webp = visualBuf
	let animated = options.isAnimated

	if (isVideoInput) {
		webp = await convertVideoToWebp(visualBuf, options)
		if (animated === undefined) animated = true
	} else if (isImageInput) {
		webp = isWebpBuffer(visualBuf) ? visualBuf : await convertImageToWebp(visualBuf, options)
		if (animated === undefined) animated = isAnimatedWebp(webp)
	} else if (!isWebpBuffer(visualBuf)) {
		webp = await convertImageToWebp(visualBuf, options)
		if (animated === undefined) animated = isAnimatedWebp(webp)
	} else if (animated === undefined) {
		animated = isAnimatedWebp(webp)
	}

	if (options.packname || options.author || options.packId || options.emojis) {
		webp = addWebpExif(webp, {
			packname: options.packname || 'Baileys',
			author: options.author || 'DanuZz',
			packId: options.packId || 'com.dnuz.audiosticker',
			emojis: options.emojis || ['🔊']
		})
	}

	let audioMessage
	if (options.audio) {
		const audioBuf = await resolveInputBuffer(options.audio)
		audioMessage = await prepareStickerAudio(sock, audioBuf, {
			...options,
			mimetype: options.audioMime
		})
	} else if (isVideoInput) {
		audioMessage = await prepareStickerAudio(sock, visualBuf, {
			...options,
			isVideo: true
		})
	} else {
		throw new Error('sendStickerAudio requires an audio input when sticker/image is not a video')
	}

	patchAudioStickerProto()
	const prepared = await prepareWAMessageMedia(
		{ sticker: webp, isAnimated: !!animated },
		{ upload: sock.waUploadToServer }
	)
	prepared.stickerMessage.isAnimated = !!animated
	prepared.stickerMessage.audioMessage = audioMessage

	const messageId = sock.generateMessageTag()
	const payload = {
		__proto__: prepared,
		audioStickerMessage: { message: prepared },
		messageContextInfo: { messageSecret: crypto.randomBytes(32) }
	}
	await sock.relayMessage(chatJid, payload, { messageId })

	return {
		key: { remoteJid: chatJid, fromMe: true, id: messageId },
		message: payload
	}
}
