import { Buffer } from 'node:buffer';
import {
    assertMeId,
    decodeBinaryNode,
    DEF_TAG_PREFIX,
    encodeBinaryNode,
    encodeSignedDeviceIdentity,
    getAllBinaryNodeChildren,
    getBinaryNodeChild,
    isHostedLidUser,
    isHostedPnUser,
    isLidUser,
    isPnUser,
    jidDecode,
    jidEncode,
    jidNormalizedUser,
    transferDevice
} from '../../index.js';

function toBareJid(jid) {
    const at = String(jid || '').indexOf('@');
    if (at < 0)
        return String(jid || '');
    const user = String(jid).slice(0, at).split(':')[0];
    return `${user}@${String(jid).slice(at + 1)}`;
}

async function readTcTokenCompat(sock, jid) {
    const bare = toBareJid(jid);
    try {
        const res = await sock.authState?.keys?.get?.('tctoken', [bare]);
        const entry = res?.[bare];
        const tok = entry?.token ?? entry;
        if (tok instanceof Uint8Array && tok.length > 0)
            return tok;
        if (Array.isArray(tok) && tok.length > 0)
            return new Uint8Array(tok);
    }
    catch { /* ignore */ }
    return undefined;
}

async function issueTcTokenCompat(sock, jid) {
    const userJid = toBareJid(jid);
    const issuedAt = Math.floor(Date.now() / 1000);
    try {
        const existing = await readTcTokenCompat(sock, userJid);
        if (existing)
            return;
        const response = await sock.query({
            tag: 'iq',
            attrs: { to: 's.whatsapp.net', type: 'set', xmlns: 'privacy', id: sock.generateMessageTag() },
            content: [
                {
                    tag: 'tokens',
                    attrs: {},
                    content: [{ tag: 'token', attrs: { jid: userJid, t: String(issuedAt), type: 'trusted_contact' } }]
                }
            ]
        });
        const tokensNode = getBinaryNodeChild(response, 'tokens');
        const tokenNodes = tokensNode ? getAllBinaryNodeChildren(tokensNode).filter((c) => c.tag === 'token') : [];
        for (const tokenNode of tokenNodes) {
            if (tokenNode.attrs.type !== 'trusted_contact')
                continue;
            const content = tokenNode.content;
            if (content instanceof Uint8Array && content.length > 0) {
                await sock.authState?.keys?.set?.({
                    tctoken: { [userJid]: { token: Buffer.from(content), timestamp: String(tokenNode.attrs.t ?? issuedAt) } }
                });
            }
        }
    }
    catch { /* never throw per VoipHost contract */ }
}

/**
 * Adapts a `@dnuzi/baileys` socket into the `VoipHost` contract expected by `VoipEngine` (WASM).
 */
export function createVoipHost(sock, dialRelay) {
    const { authState, signalRepository, ws } = sock;
    const { lidMapping } = signalRepository;

    const userDevices = async (users) => {
        if (!users.length)
            return [];
        const devices = await sock.getUSyncDevices(users.map((user) => jidNormalizedUser(user)), true, false);
        return [
            ...new Set(
                devices
                    .map(({ jid }) => jid)
                    .filter((jid) => !isHostedPnUser(jid) && !isHostedLidUser(jid) && jidDecode(jid)?.device !== 99)
            )
        ];
    };

    const encryptForDevices = async (devices, plaintext, policy = 'skipUnverifiablePrekeys') => {
        const requireAll = policy === 'requireAll';
        assertMeId(authState.creds);
        const ringDevices = [...new Set(devices)];
        if (!ringDevices.length)
            throw new Error('No devices to key');
        await sock.assertSessions(ringDevices);
        const account = authState.creds.account;
        const deviceKeys = [];
        let requiresIdentity = false;
        for (const jid of ringDevices) {
            try {
                const { type, ciphertext } = await signalRepository.encryptMessage({ jid, data: plaintext });
                if (type === 'pkmsg') {
                    requiresIdentity = true;
                    if (!account)
                        throw new Error('Missing call device identity');
                }
                deviceKeys.push({ jid, type, ciphertext });
            }
            catch (err) {
                if (requireAll)
                    throw err;
                sock.onUnexpectedError?.(err instanceof Error ? err : new Error(String(err)), 'encrypting a call key');
            }
        }
        if (!deviceKeys.length) {
            throw new Error(requiresIdentity && !account ? 'Missing call device identity' : 'No devices could be keyed');
        }
        return {
            deviceKeys,
            ringDevices,
            ...(requiresIdentity && account ? { deviceIdentity: encodeSignedDeviceIdentity(account, true) } : {})
        };
    };

    return {
        ownLid: () => authState.creds.me?.lid,
        ownPn: () => authState.creds.me?.id,
        isConnected: () => Boolean(ws?.isOpen && (!sock.getStatus || sock.getStatus() === 'open')),
        generateRequestId: () => sock.generateMessageTag(),
        async namespaceAlias(jid) {
            if (isHostedLidUser(jid)) {
                const lid = jidDecode(jid);
                const pn = lid && (await lidMapping.getPNForLID(jidEncode(lid.user, 'lid')));
                const user = jidDecode(pn || undefined)?.user;
                return user ? transferDevice(jid, jidEncode(user, 'hosted')) : undefined;
            }
            if (isLidUser(jid)) {
                return (await lidMapping.getPNForLID(jid)) ?? undefined;
            }
            const pn = isHostedPnUser(jid) ? jid : jidNormalizedUser(jid);
            const lid = await lidMapping.getLIDForPN(pn);
            return lid ? transferDevice(jid, lid) : undefined;
        },
        async learnIdentity(lid, pn, _offline, hasUsername) {
            if (hasUsername)
                return;
            const lidAddress = jidDecode(lid);
            const pnAddress = jidDecode(pn);
            if (!lidAddress?.user ||
                !pnAddress?.user ||
                (!isLidUser(lid) && !isHostedLidUser(lid)) ||
                (!isPnUser(jidNormalizedUser(pn)) && !isHostedPnUser(pn))) {
                return;
            }
            const lidUser = jidEncode(lidAddress.user, 'lid');
            const pnUser = jidEncode(pnAddress.user, 's.whatsapp.net');
            await lidMapping.storeLIDPNMappings([{ lid: lidUser, pn: pnUser }]);
            if (signalRepository.migrateSession) {
                await signalRepository.migrateSession(transferDevice(pn, isHostedPnUser(pn) ? pn : pnUser), lidUser);
            }
        },
        async resolvePeer(jid) {
            const user = jidNormalizedUser(jid);
            if (isLidUser(user))
                return user;
            if (!isPnUser(user))
                throw new Error('Expected a PN or LID call peer');
            let lid = await lidMapping.getLIDForPN(user);
            if (!lid) {
                await sock.getUSyncDevices([user], false, false);
                lid = await lidMapping.getLIDForPN(user);
            }
            if (!lid)
                throw new Error('No known LID for the call peer');
            return jidNormalizedUser(lid);
        },
        async prepareKeys(peer, plaintext) {
            const ringDevices = await userDevices([peer]);
            if (!ringDevices.length)
                throw new Error('No callable devices for the peer');
            return encryptForDevices(ringDevices, plaintext);
        },
        userDevices,
        async groupParticipants(group) {
            const { participants } = await sock.groupMetadata(group);
            return [...new Set(participants.map(({ id }) => jidNormalizedUser(id)))];
        },
        encryptForDevices,
        decrypt: (jid, type, ciphertext) => signalRepository.decryptMessage({ jid, type, ciphertext }),
        readToken: (jid) => readTcTokenCompat(sock, jid),
        issueToken: (jid) => issueTcTokenCompat(sock, jid),
        async sendNode(bytes) {
            const node = await decodeBinaryNode(Buffer.from(bytes));
            await sock.sendNode(node);
        },
        watchAck(id) {
            const event = DEF_TAG_PREFIX + id;
            if (ws.listenerCount(event))
                throw new Error('Duplicate call request ID');
            let fail;
            const promise = new Promise((resolve, reject) => {
                const cleanup = () => {
                    ws.off(event, onResponse);
                    sock.ev.off('connection.update', onConnectionUpdate);
                };
                const onResponse = (node) => {
                    if (node.tag !== 'ack' && node.tag !== 'receipt' && node.tag !== 'iq')
                        return;
                    try {
                        const encoded = encodeBinaryNode(node);
                        cleanup();
                        resolve(encoded);
                    }
                    catch (err) {
                        cleanup();
                        reject(err);
                    }
                };
                const onConnectionUpdate = ({ connection, lastDisconnect }) => {
                    if (connection === 'close')
                        fail(lastDisconnect?.error ?? new Error('Socket disconnected'));
                };
                fail = (error) => {
                    cleanup();
                    reject(error);
                };
                ws.on(event, onResponse);
                sock.ev.on('connection.update', onConnectionUpdate);
            });
            void promise.catch(() => { });
            return { promise, cancel: () => fail(new Error('Call ack cancelled')) };
        },
        dialRelay
    };
}

const installedHandlers = new WeakMap();

export function tapCallStanzas(sock, onNode) {
    const report = (err) => sock.onUnexpectedError?.(err instanceof Error ? err : new Error(String(err)), 'forwarding a call stanza');
    if (typeof sock.setCallStanzaHandler === 'function') {
        const handler = async (node) => {
            try {
                return { ack: (await onNode(encodeBinaryNode(node))) === 'handled' ? 'handled' : 'baileys' };
            }
            catch (err) {
                report(err);
                return { ack: 'baileys' };
            }
        };
        sock.setCallStanzaHandler(handler);
        installedHandlers.set(sock, handler);
        return () => {
            if (installedHandlers.get(sock) !== handler)
                return;
            installedHandlers.delete(sock);
            sock.setCallStanzaHandler?.(undefined);
        };
    }
    const listener = (node) => {
        try {
            const result = onNode(encodeBinaryNode(node));
            if (result instanceof Promise)
                result.catch(report);
        }
        catch (err) {
            report(err);
        }
    };
    sock.ws.on('CB:call', listener);
    return () => sock.ws.off('CB:call', listener);
}
