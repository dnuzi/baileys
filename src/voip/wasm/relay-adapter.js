import dgram from 'node:dgram';
import { DtlsClient } from '../relay/dtls/handshake.js';
import { PreNegotiatedDataChannel } from '../relay/datachannel/pre-negotiated.js';
import { createNoopLogger } from '../shim/core.js';

const WEB_CLIENT_RELAY_PORT = 3480;
const RELAY_CONNECT_TIMEOUT_MS = 20_000;

/**
 * Pure-JS RelayDialer matching baileys-voip's RelayDialer contract:
 *   (endpoint: { ip, port, iceUfrag, icePwd }, events: { onPacket, onClose }) => Promise<RelayChannel>
 *
 * Uses @dnuzi/baileys's built-in DTLS 1.2 + SCTP pre-negotiated DataChannel stack over node:dgram
 * so no native `node-datachannel` dependency is required.
 */
export function createPureJsRelayDialer(options = {}) {
    const logger = options.logger ?? createNoopLogger();

    return (endpoint, events) => {
        return new Promise((resolve, reject) => {
            const targetIp = endpoint.ip;
            // WhatsApp relays often advertise UDP 3478 (STUN/mobile port) while the Web DTLS/SCTP
            // relay listens on UDP 3480.
            const targetPort = endpoint.port === 3478
                ? WEB_CLIENT_RELAY_PORT
                : (endpoint.port || WEB_CLIENT_RELAY_PORT);

            const socket = dgram.createSocket('udp4');
            let closed = false;
            let settled = false;
            let timeout = null;

            const connLogger = logger.child?.({ relay: `${targetIp}:${targetPort}` }) ?? logger;

            const dtls = new DtlsClient({
                sendDatagram: (datagram) => {
                    if (closed)
                        return;
                    try {
                        socket.send(datagram, targetPort, targetIp);
                    }
                    catch { /* ignore send errors during teardown */ }
                },
                logger: connLogger
            });

            const dc = new PreNegotiatedDataChannel({
                sendDtlsPayload: (plaintext) => {
                    if (closed || !dtls.isConnected)
                        return;
                    try {
                        const record = dtls.encryptApplicationData(plaintext);
                        socket.send(record, targetPort, targetIp);
                    }
                    catch { /* ignore send errors during teardown */ }
                },
                logger: connLogger
            });

            const teardown = (reason, notifyClose = true) => {
                if (closed)
                    return;
                closed = true;
                if (timeout) {
                    clearTimeout(timeout);
                    timeout = null;
                }
                try { dc.close(); } catch { }
                try { dtls.close(); } catch { }
                try { socket.close(); } catch { }
                if (notifyClose) {
                    try { events.onClose?.(reason); } catch { }
                }
            };

            const fail = (err) => {
                const error = err instanceof Error ? err : new Error(String(err));
                if (!settled) {
                    settled = true;
                    teardown(error.message, false);
                    reject(error);
                }
                else {
                    teardown(error.message, true);
                }
            };

            socket.on('message', (datagram) => {
                if (closed)
                    return;
                const isDtlsRecord = datagram.length >= 1 && datagram[0] >= 20 && datagram[0] <= 63;
                if (!isDtlsRecord)
                    return;
                if (dtls.isConnected) {
                    const payloads = dtls.decryptApplicationData(datagram);
                    for (const payload of payloads) {
                        dc.handleDtlsPayload(payload);
                    }
                }
                else {
                    try {
                        dtls.handleDatagram(datagram);
                    }
                    catch (err) {
                        connLogger.trace?.('dtls handleDatagram error', { message: err?.message });
                    }
                }
            });

            socket.on('error', (err) => fail(err));

            dtls.on('connected', () => {
                connLogger.debug?.('wasm relay dtls connected');
                dc.start();
            });
            dtls.on('error', (err) => fail(err));

            dc.on('open', () => {
                if (settled || closed)
                    return;
                settled = true;
                if (timeout) {
                    clearTimeout(timeout);
                    timeout = null;
                }
                connLogger.debug?.('wasm relay datachannel open');
                resolve({
                    send(packet) {
                        if (closed)
                            return;
                        const buf = packet instanceof Uint8Array
                            ? packet
                            : new Uint8Array(packet);
                        dc.send(buf, true);
                    },
                    close() {
                        teardown('closed_by_engine', true);
                    },
                    bufferedAmount() {
                        if (closed)
                            return 0;
                        const bl = dc.getSendBacklog?.();
                        if (!bl)
                            return 0;
                        return ((bl.queued ?? 0) + (bl.inFlight ?? 0)) * 900;
                    }
                });
            });

            dc.on('message', (payload) => {
                if (closed)
                    return;
                const view = payload instanceof Uint8Array
                    ? new Uint8Array(payload.buffer, payload.byteOffset, payload.byteLength)
                    : new Uint8Array(payload);
                events.onPacket(view);
            });

            dc.on('error', (err) => fail(err));

            timeout = setTimeout(() => {
                fail(new Error(`WASM relay connect timed out after ${RELAY_CONNECT_TIMEOUT_MS}ms (${targetIp}:${targetPort})`));
            }, RELAY_CONNECT_TIMEOUT_MS);

            socket.bind(0, () => {
                if (closed)
                    return;
                connLogger.debug?.('wasm relay udp socket bound, starting dtls', {
                    localPort: socket.address().port,
                    target: `${targetIp}:${targetPort}`
                });
                dtls.start();
            });
        });
    };
}
