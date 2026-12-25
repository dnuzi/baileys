let ready;

/**
 * Sends the WASM calling engine's Rust log records to `logger` at its level.
 */
export function forwardEngineLogs(wasm, logger) {
    if (!logger) {
        return wasm.setVoipLogger(undefined, 'silent');
    }
    const target = logger.child?.({ module: 'baileys-voip-wasm' }) ?? logger;
    wasm.setVoipLogger((level, origin, message) => {
        if (typeof target[level] === 'function') {
            target[level]({ target: origin }, message);
        }
        else if (level === 'error' || level === 'warn') {
            console[level](`[voip-wasm:${origin}] ${message}`);
        }
    }, logger.level ?? 'warn');
}

/**
 * Loads the vendored Rust WASM calling engine once (zero external npm dependencies).
 */
export function loadWasmEngine() {
    if (ready)
        return ready;
    const loading = (async () => {
        const wasm = await import('./baileys_voip.js');
        const url = new URL('./baileys_voip_bg.wasm', import.meta.url);
        if (url.protocol === 'file:') {
            const { readFile } = await import('node:fs/promises');
            wasm.initSync({ module: await readFile(url) });
        }
        else {
            await wasm.default({ module_or_path: url });
        }
        return wasm;
    })();
    ready = loading;
    loading.catch(() => {
        if (ready === loading)
            ready = undefined;
    });
    return loading;
}
