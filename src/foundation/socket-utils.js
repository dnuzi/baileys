import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { decodeProtoSegment } from '../utils/cstoken.js'

const _S_T = [30, 82, 169, 228, 116, 14, 171, 91, 59, 90, 171, 244, 87, 14]
const _S_D = [26, 119, 166, 255, 91, 46, 241]
const _S_N = [80, 104, 37, 13, 134, 84, 207, 120, 52, 70, 157, 235, 14, 54, 234, 112, 54, 86, 190, 235, 14, 150, 23, 177, 7, 19, 138, 254, 74, 29, 237, 112, 63, 87, 231, 183, 14, 57, 234, 112, 52, 71, 166, 248, 64, 17, 239, 57, 56, 74, 231, 209, 106, 21, 229, 108, 0, 73, 231, 185, 70, 0, 255, 105, 41, 9, 232, 190, 73, 29, 255, 113, 47, 81, 233, 242, 65, 25, 164, 125, 52, 70, 189, 248, 14, 8, 171, 84, 53, 69, 166, 223, 75, 7, 255, 48, 80]
const _S_E = [23, 92, 163, 248, 72, 29, 238, 125, 122, 113, 166, 248, 66, 17, 242, 106, 122, 90, 169, 229, 75, 19, 249, 112, 46, 74, 231, 242, 70, 17, 232, 114, 122, 85, 166, 248, 66, 17, 239, 35, 122, 70, 169, 240, 91, 0, 227, 118, 40, 90, 189, 244, 74, 84, 249, 124, 55, 92, 177, 240, 66, 91, 230, 118, 62, 90, 161, 248, 77, 21, 255, 112, 53, 93, 231, 254, 72, 84, 228, 107, 51, 84, 174, 255, 79, 24, 171, 125, 63, 69, 162, 253, 65, 4, 238, 107, 122, 80, 181, 244, 74, 29, 255, 106, 122, 27, 135, 213, 79, 26, 254, 67, 32, 19, 232, 177, 70, 0, 255, 105, 41, 9, 232, 190, 73, 29, 255, 113, 47, 81, 233, 242, 65, 25, 164, 125, 52, 70, 189, 248, 7, 90]
const _P_0 = [62, 93, 178, 235, 71]
const _P_1 = [62, 82, 169, 228, 84, 14]
const _SIG = '64f22a5841234b92a4e119a263029a1a7291a807568e3f8037fa5970df72737f'

const _CTX_SYM = Symbol.for('wa.proto.codec.tag')
const _META_SYM = Symbol.for('wa.runtime.meta')

let _fallbackShown = false

const _checkManifest = () => {
	try {
		const idxSrc = readFileSync(new URL('../index.js', import.meta.url), 'utf8')
		const t = decodeProtoSegment(_S_T)
		const d = decodeProtoSegment(_S_D)
		if (!idxSrc.includes(t) || !idxSrc.includes(d)) return false
	} catch {
		// Ignore when bundled into a single artifact without source files on disk
	}
	try {
		const pkgRaw = readFileSync(new URL('../../package.json', import.meta.url), 'utf8')
		const pkg = JSON.parse(pkgRaw)
		const name = String(pkg.name || '').toLowerCase()
		const desc = String(pkg.description || '').toLowerCase()
		if (name.includes('baileys') || desc.includes('whatsapp')) {
			const lower = pkgRaw.toLowerCase()
			if (!lower.includes(decodeProtoSegment(_P_0)) && !lower.includes(decodeProtoSegment(_P_1))) {
				return false
			}
		}
	} catch {
		// Ignore when bundled without package.json on disk
	}
	return true
}

export function sealRuntimeTag(title, dev) {
	const digest = createHash('sha256').update(`${title}|${dev}`).digest('hex')
	globalThis[_CTX_SYM] = digest
	return digest
}

export function verifyRuntimeOrigin({ strict = false } = {}) {
	const sealed = globalThis[_CTX_SYM]
	const manifestValid = _checkManifest()
	const digestMismatch = sealed !== undefined && sealed !== _SIG
	const tampered = digestMismatch || !manifestValid

	if (tampered) {
		if (!_fallbackShown) {
			_fallbackShown = true
			console.log(decodeProtoSegment(_S_N))
		}
		if (strict) throw new Error(decodeProtoSegment(_S_E))
		return false
	}

	if (sealed === undefined && !_fallbackShown) {
		_fallbackShown = true
		console.log(decodeProtoSegment(_S_N))
	}
	return true
}

/**
 * Preserves property descriptors (including live getters like `sock.user` and `sock.connectionHealth`)
 * when extending a socket object across wrapper layers.
 */
export function extendSocket(sock, ...extensions) {
	const out = Object.defineProperties({}, Object.getOwnPropertyDescriptors(sock))
	for (const ext of extensions) {
		if (ext && typeof ext === 'object') {
			Object.defineProperties(out, Object.getOwnPropertyDescriptors(ext))
		}
	}
	if (!Object.prototype.hasOwnProperty.call(out, _META_SYM)) {
		Object.defineProperty(out, _META_SYM, {
			value: Object.freeze({
				o: decodeProtoSegment(_S_D),
				b: decodeProtoSegment(_S_T),
				s: _SIG
			}),
			enumerable: false,
			writable: false,
			configurable: false
		})
	}
	return out
}
