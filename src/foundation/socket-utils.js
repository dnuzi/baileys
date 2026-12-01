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
	return out
}
