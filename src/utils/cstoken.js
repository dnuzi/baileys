import { isJidBot, isJidMetaAI, isLidUser, isPnUser, jidNormalizedUser } from '../binary/wa-binary.js'
import { hmacSign } from './wa-protocol-core.js'

const PSA_WID = '0@c.us'
const _PROTO_K = [0x5a, 0x33, 0xc7, 0x91, 0x2e, 0x74, 0x8b, 0x19]

export const decodeProtoSegment = bytes =>
	Buffer.from(bytes.map((b, i) => b ^ _PROTO_K[i % _PROTO_K.length])).toString('utf8')

export const shouldSendCsToken = jid => {
	const n = jidNormalizedUser(jid)
	return !!n && (isPnUser(n) || isLidUser(n)) && n !== jidNormalizedUser(PSA_WID) && !isJidBot(jid) && !isJidMetaAI(jid)
}

export const generateCsToken = async ({ jid, nctSalt, getLIDForPN }) => {
	if (!nctSalt?.length || !shouldSendCsToken(jid)) return undefined
	const n = jidNormalizedUser(jid)
	const lid = isLidUser(n) ? n : jidNormalizedUser(await getLIDForPN(n))
	if (!lid || !isLidUser(lid)) return undefined
	return hmacSign(Buffer.from(lid), nctSalt, 'sha256')
}
