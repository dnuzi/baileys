import { EventEmitter } from 'node:events';
import { loadWasmEngine, forwardEngineLogs } from './loader.js';
import { createPureJsRelayDialer } from './relay-adapter.js';
import { createVoipHost, tapCallStanzas } from './host-adapter.js';
import { AudioPlayer, AudioPlayerStatus } from './media/player.js';
import { createAudioResource } from './media/resource.js';
import { VideoPlayer, VideoPlayerStatus } from './media/video-player.js';
import { createVideoResource } from './media/video.js';
import { startRecording, stopRecording, stopAndSendRecording, isRecording } from '../recorder.js';

function int16ToBuffer(frame) {
    if (Buffer.isBuffer(frame))
        return frame;
    if (frame instanceof Int16Array) {
        return Buffer.from(frame.buffer, frame.byteOffset, frame.byteLength);
    }
    return Buffer.from(frame);
}

/**
 * Wraps a single WASM `VoipCall` with `@dnuzi/baileys/voip`'s `VoipCall` API & events.
 */
export class WasmVoipCall extends EventEmitter {
    wasm;
    #direction;
    #target;
    #ended = false;
    #connected = false;
    #silenced = false;
    #sendingVideo;
    #loop;
    #items;
    #index = -1;
    #videoConfig;
    #autoEndCall;
    #onRelease;
    #audioPlayer = null;
    #videoPlayer = null;
    #audioSink;
    #videoSink;
    #framesDropped = 0;
    #videoFramesDropped = 0;
    #localHangup = false;
    #peerReason = null;
    #mediaClose = null;
    #eventsDrained = false;

    constructor(wasmCall, options = {}) {
        super();
        this.wasm = wasmCall;
        this.#direction = options.direction || 'outgoing';
        this.#target = options.target ?? wasmCall.initialPeer ?? wasmCall.peer ?? null;
        this.#sendingVideo = Boolean(options.isVideo);
        this.#loop = Boolean(options.loop);
        this.#items = Array.isArray(options.items) ? options.items : [];
        this.#videoConfig = options.videoConfig || { width: 640, height: 360, frameRate: 15 };
        this.#autoEndCall = options.autoEndCall === undefined ? true : Boolean(options.autoEndCall);
        this.#onRelease = typeof options.onRelease === 'function' ? options.onRelease : () => { };

        this.#audioSink = {
            ready: () => this.#connected && !this.#ended && !this.#silenced,
            writeFrame: (frame) => {
                if (!this.#ended && !this.wasm.pushPcm(frame)) {
                    this.#framesDropped++;
                }
            }
        };
        this.#videoSink = {
            ready: () => this.#connected && !this.#ended && !this.#silenced && this.#sendingVideo,
            writeVideoFrame: (frame) => {
                if (!this.#ended && !this.wasm.pushVideo(frame.data, frame.timestamp >>> 0)) {
                    this.#videoFramesDropped++;
                }
            }
        };

        void this.#pumpEvents();
        void this.#pumpAudio();
        void this.#pumpVideo();
        void this.wasm.waitEnded().then(() => this.#refresh());
        this.#refresh();
    }

    get callId() {
        return this.wasm.id;
    }

    get target() {
        return this.#target;
    }

    get peer() {
        return this.wasm.peer;
    }

    get isVideo() {
        return this.#sendingVideo;
    }

    get isSilenced() {
        return this.#silenced;
    }

    get connected() {
        return this.#connected;
    }

    get ended() {
        return this.#ended;
    }

    get isRecording() {
        return isRecording(this.callId);
    }

    record(options = {}) {
        return startRecording(this, options);
    }

    stopRecording() {
        return stopRecording(this.callId);
    }

    stopAndSendRecording(options = {}) {
        return stopAndSendRecording(this.callId, options);
    }

    mute(value = true) {
        return this.wasm.setMuted(Boolean(value));
    }

    raiseHand(value = true) {
        return this.wasm.setHandRaised(Boolean(value));
    }

    shareScreen(value = true) {
        return value ? this.wasm.startScreenShare() : this.wasm.stopScreenShare();
    }

    react(emoji) {
        try {
            this.wasm.sendReaction(String(emoji || ''));
            return true;
        }
        catch {
            return false;
        }
    }

    async upgradeToVideo() {
        await this.wasm.startVideo(this.#videoConfig.frameRate || 15);
        this.#sendingVideo = true;
        this.#videoPlayer?.requestKeyframe();
    }

    async setVideoEnabled(enabled) {
        if (enabled) {
            this.#sendingVideo = true;
            await this.wasm.resumeVideo(this.#videoConfig.frameRate || 15).catch(() => this.wasm.startVideo(this.#videoConfig.frameRate || 15));
            this.#videoPlayer?.requestKeyframe();
        }
        else {
            this.#sendingVideo = false;
            await this.wasm.stopVideo();
        }
    }

    async silent(value) {
        if (this.#ended)
            return this.#silenced;
        const next = value === undefined ? !this.#silenced : Boolean(value);
        if (next === this.#silenced)
            return this.#silenced;
        this.#silenced = next;
        try {
            await this.wasm.setMuted(next);
            if (next) {
                this.#audioPlayer?.pause();
                this.#videoPlayer?.pause();
            }
            else {
                this.#audioPlayer?.unpause();
                this.#videoPlayer?.unpause();
                this.#videoPlayer?.requestKeyframe();
            }
            this.emit('silent', this.#silenced);
        }
        catch (err) {
            this.#silenced = !next;
            this.emit('error', err);
        }
        return this.#silenced;
    }

    async loadAudio(source) {
        if (this.#ended || !source || source === 'silence')
            return;
        this.#ensureAudioPlayer();
        const resource = createAudioResource(source);
        this.#audioPlayer.play(resource);
    }

    async loadVideo(source) {
        if (this.#ended || !source || source === 'silence')
            return;
        this.#ensureVideoPlayer();
        const width = Math.max(2, Math.floor((this.#videoConfig.width || 640) / 2) * 2);
        const height = Math.max(2, Math.floor((this.#videoConfig.height || 360) / 2) * 2);
        const fps = this.#videoConfig.frameRate || 15;
        const resource = createVideoResource(source, { width, height, fps });
        this.#videoPlayer.play(resource);
        this.#sendingVideo = true;
    }

    stats() {
        return {
            engine: 'wasm',
            ...this.wasm.stats?.(),
            framesDropped: this.#framesDropped,
            videoFramesDropped: this.#videoFramesDropped
        };
    }

    mediaStats() {
        return this.wasm.mediaStats?.() ?? '';
    }

    async hangup() {
        if (this.#ended)
            return;
        this.#localHangup = true;
        try {
            await this.wasm.terminate();
        }
        catch { /* ignore */ }
        this.#finish('local');
    }

    async end() {
        return this.hangup();
    }

    _notifyPeerTerminated(reason) {
        this.#peerReason = reason || 'peer';
        this.#refresh();
    }

    _notifyDisconnected() {
        this.#finish('connection');
    }

    #ensureAudioPlayer() {
        if (this.#audioPlayer)
            return;
        this.#audioPlayer = new AudioPlayer({ behaviors: { noSubscriber: 'pause' } });
        this.#audioPlayer.subscribe(this.#audioSink);
        this.#audioPlayer.on('error', (err) => this.emit('error', err));
        this.#audioPlayer.on(AudioPlayerStatus.Idle, () => {
            if (this.#ended)
                return;
            this.emit('audio_finished');
            this.#advance();
        });
    }

    #ensureVideoPlayer() {
        if (this.#videoPlayer)
            return;
        this.#videoPlayer = new VideoPlayer({ behaviors: { noSubscriber: 'pause' } });
        this.#videoPlayer.subscribe(this.#videoSink);
        this.#videoPlayer.on('error', (err) => this.emit('error', err));
        this.#videoPlayer.on(VideoPlayerStatus.Idle, () => {
            if (this.#ended)
                return;
            if (this.#loop && this.#items.length > 0) {
                const cur = this.#items[this.#index];
                if (cur?.kind === 'video') {
                    this.loadVideo(cur.source).catch((err) => this.emit('error', err));
                    this.loadAudio(cur.source).catch((err) => this.emit('error', err));
                }
            }
        });
    }

    #advance() {
        if (this.#ended || this.#silenced)
            return;
        this.#index += 1;
        let next = this.#items[this.#index];
        if (!next) {
            if (this.#loop && this.#items.length > 0) {
                this.emit('playlist_looped');
                this.#index = 0;
                next = this.#items[0];
            }
            else {
                this.emit('playlist_ended');
                if (this.#autoEndCall) {
                    this.hangup().catch(() => { });
                }
                return;
            }
        }
        if (next.kind === 'video') {
            this.#sendingVideo = true;
            this.loadVideo(next.source).catch((err) => this.emit('error', err));
            this.loadAudio(next.source).catch((err) => this.emit('error', err));
        }
        else if (next.source && next.source !== 'silence') {
            this.loadAudio(next.source).catch((err) => this.emit('error', err));
        }
        this.emit('item', { index: this.#index, kind: next.kind, source: next.source });
    }

    #refresh() {
        if (this.#ended)
            return;
        let phase;
        try {
            phase = this.wasm.phase();
        }
        catch {
            return;
        }
        if (phase === 'ringing' && this.#direction === 'outgoing') {
            this.emit('ringing');
        }
        else if (phase === 'active' && (this.wasm.mediaConnected() || this.wasm.groupState() !== undefined)) {
            if (!this.#connected) {
                this.#connected = true;
                this.emit('connected');
                if (this.#items.length > 0 && this.#index === -1) {
                    this.#advance();
                }
            }
        }
        else if (phase === 'ended') {
            if (this.#localHangup)
                this.#finish('local');
            else if (this.#peerReason)
                this.#finish(this.#peerReason);
            else if (this.#mediaClose)
                this.#finish(this.#mediaClose.reason || 'media');
            else if (this.#eventsDrained)
                this.#finish('peer');
            else {
                setTimeout(() => {
                    this.#eventsDrained = true;
                    this.#refresh();
                }, 1000).unref?.();
            }
        }
    }

    #finish(reason) {
        if (this.#ended)
            return;
        this.#ended = true;
        this.#connected = false;
        this.#sendingVideo = false;
        try { this.#audioPlayer?.stop(); } catch { }
        try { this.#videoPlayer?.stop(); } catch { }
        this.#audioPlayer = null;
        this.#videoPlayer = null;
        this.#onRelease();
        this.emit('ended', reason);
    }

    #handleEvent(event) {
        switch (event?.type) {
            case 'mediaConnected':
                this.#refresh();
                break;
            case 'closed': {
                const reason = event.reason ?? 'unknown';
                if (reason !== 'local') {
                    this.#mediaClose = { reason, detail: event.detail };
                    if (!this.#localHangup && !this.#peerReason) {
                        this.#finish(reason);
                    }
                }
                break;
            }
            case 'relayAllocateFailed':
            case 'relayAllocateTimedOut':
            case 'mediaSetupFailed':
            case 'relayReconnectTimedOut': {
                const detail = event.code ?? event.reason;
                const suffix = detail === undefined || detail === '' ? '' : ` (${detail})`;
                this.emit('error', new Error(`call media failed: ${event.type}${suffix}`));
                break;
            }
            case 'videoKeyframeNeeded':
                this.#videoPlayer?.requestKeyframe();
                this.emit('keyframeNeeded');
                break;
            case 'peerVideoStateChanged': {
                const { source, state, upgradeRequest } = event;
                this.emit('peer_video', { active: state === 'enabled' || state === 1, state, jid: source, direction: 'inbound', upgrade: Boolean(upgradeRequest) });
                break;
            }
            case 'handRaised':
                this.emit('hand_raise', event.participant, event.raised);
                break;
            case 'screenShareChanged':
                this.emit('screen_share', { active: Boolean(event.state), state: event.state, jid: event.participant });
                break;
            case 'reaction':
                this.emit('reaction', { participant: event.participant, device: event.device, emoji: event.emoji, removed: event.removed });
                break;
        }
    }

    async #pumpEvents() {
        try {
            for (;;) {
                const event = await this.wasm.nextEvent();
                if (!event)
                    break;
                this.#handleEvent(event);
            }
        }
        catch { /* call closed */ }
        this.#eventsDrained = true;
        this.#refresh();
    }

    async #pumpAudio() {
        try {
            for (;;) {
                const frame = await this.wasm.pullPcm();
                if (!frame)
                    break;
                this.emit('inbound_audio', int16ToBuffer(frame));
            }
        }
        catch { /* call closed */ }
    }

    async #pumpVideo() {
        try {
            for (;;) {
                const frame = await this.wasm.pullVideo();
                if (!frame)
                    break;
                if (frame?.data) {
                    this.emit('inbound_video', frame.data);
                }
            }
        }
        catch { /* call closed */ }
    }
}

/**
 * Per-socket Rust WASM VoIP manager using `@dnuzi/baileys`'s pure-JS DTLS/SCTP relay.
 */
export class WasmVoipManager extends EventEmitter {
    #sock;
    #logger;
    #engine = null;
    #ready = null;
    #untap = null;
    #queue = Promise.resolve();
    #calls = new Map();
    #pending = new Map();
    #onConnection = null;

    constructor(sock, options = {}) {
        super();
        this.#sock = sock;
        this.#logger = options.logger ?? sock.logger;
    }

    async ensureReady() {
        if (this.#engine)
            return this.#engine;
        if (this.#ready)
            return this.#ready;
        this.#ready = (async () => {
            const wasm = await loadWasmEngine();
            forwardEngineLogs(wasm, this.#logger);
            const dialRelay = createPureJsRelayDialer({ logger: this.#logger });
            const host = createVoipHost(this.#sock, dialRelay);
            const engine = new wasm.VoipEngine(host);
            this.#engine = engine;

            this.#untap = tapCallStanzas(this.#sock, (bytes) => {
                const decision = this.#queue.then(() => this.#ingest(bytes), () => this.#ingest(bytes));
                const settled = decision.catch((err) => {
                    this.emit('error', err);
                    return 'baileys';
                });
                this.#queue = settled.then(() => { }, () => { });
                return settled;
            });

            this.#onConnection = ({ connection }) => {
                if (connection === 'close') {
                    try { this.#engine?.disconnect(); } catch { }
                    for (const call of this.#calls.values()) {
                        call._notifyDisconnected();
                    }
                    this.#calls.clear();
                    this.#pending.clear();
                }
            };
            this.#sock.ev?.on?.('connection.update', this.#onConnection);
            return engine;
        })();
        this.#ready.catch(() => {
            this.#ready = null;
        });
        return this.#ready;
    }

    get calls() {
        return [...this.#calls.values()];
    }

    get incoming() {
        return [...this.#pending.values()].map((w) => ({
            callId: w.action.call_id,
            jid: w.from,
            creator: w.action.call_creator,
            isVideo: Boolean(w.action.is_video),
            canAccept: true,
            wire: w
        }));
    }

    getCall(callId) {
        return this.#calls.get(callId) ?? null;
    }

    async place(jid, items, videoConfig, options = {}) {
        const engine = await this.ensureReady();
        const isVideo = items.some((it) => it.kind === 'video');
        const fps = videoConfig?.frameRate || 15;
        const wasmCall = await engine.call(jid, isVideo, isVideo ? fps : undefined);
        const call = new WasmVoipCall(wasmCall, {
            direction: 'outgoing',
            target: jid,
            isVideo,
            items,
            videoConfig,
            loop: options.loop,
            autoEndCall: options.autoEndCall,
            onRelease: () => this.#calls.delete(wasmCall.id)
        });
        this.#calls.set(wasmCall.id, call);
        return call;
    }

    async accept(callId, items, videoConfig, options = {}) {
        const engine = await this.ensureReady();
        const offer = this.#pending.get(callId);
        if (!offer)
            throw new Error(`Unknown incoming call ${callId}`);
        this.#pending.delete(callId);
        const wantVideo = Boolean(offer.action.is_video && items.some((it) => it.kind === 'video'));
        const fps = videoConfig?.frameRate || 15;
        const wasmCall = await engine.accept(callId, wantVideo, wantVideo ? fps : undefined);
        const call = new WasmVoipCall(wasmCall, {
            direction: 'incoming',
            target: offer.from,
            isVideo: wantVideo,
            items,
            videoConfig,
            loop: options.loop,
            autoEndCall: options.autoEndCall,
            onRelease: () => this.#calls.delete(wasmCall.id)
        });
        this.#calls.set(wasmCall.id, call);
        return call;
    }

    async reject(callId) {
        const engine = await this.ensureReady();
        this.#pending.delete(callId);
        await engine.reject(callId);
    }

    async #ingest(bytes) {
        if (!this.#engine)
            return 'baileys';
        const ingested = await this.#engine.ingest(bytes);
        const ack = ingested?.ack === 'engine' ? 'handled' : 'baileys';
        const notices = Array.isArray(ingested?.notices) ? ingested.notices : [];
        for (const notice of notices) {
            if (notice?.call_id) {
                this.#pending.delete(notice.call_id);
                const call = this.#calls.get(notice.call_id);
                if (call) {
                    call._notifyPeerTerminated(notice.reason || notice.outcome || 'peer');
                }
            }
        }
        const dispatch = (wire) => {
            const action = wire?.action;
            if (!action?.call_id)
                return;
            const existing = this.#calls.get(action.call_id);
            if (existing) {
                if (action.type === 'terminate' || action.type === 'reject') {
                    existing._notifyPeerTerminated(action.reason || action.type);
                }
                return;
            }
            if (action.type === 'offer' && !wire.offline) {
                this.#pending.set(action.call_id, wire);
                this.emit('incoming', {
                    callId: action.call_id,
                    jid: wire.from,
                    creator: action.call_creator,
                    isVideo: Boolean(action.is_video),
                    canAccept: true,
                    wire
                });
            }
            else if (action.type === 'terminate' || action.type === 'reject') {
                this.#pending.delete(action.call_id);
            }
        };
        if (ingested?.call)
            dispatch(ingested.call);
        if (Array.isArray(ingested?.controls)) {
            for (const ctrl of ingested.controls)
                dispatch(ctrl);
        }
        return ack;
    }

    dispose() {
        try { this.#untap?.(); } catch { }
        this.#untap = null;
        if (this.#onConnection) {
            this.#sock.ev?.off?.('connection.update', this.#onConnection);
            this.#onConnection = null;
        }
        try { this.#engine?.disconnect(); } catch { }
        this.#engine = null;
        this.#calls.clear();
        this.#pending.clear();
    }
}
