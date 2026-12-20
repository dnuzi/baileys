import { EventEmitter } from 'node:events';
import { startRecording, stopAndSendRecording, isRecording } from './recorder.js';

const cleanNumber = (n) => String(n || '').split('@')[0].split(':')[0].replace(/\D/g, '');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * High-level, zero-dependency VoIP Call Controller & Auto-Responder.
 * Inspired by wa-voip-bot's production call management:
 *  - Auto-answer modes: 'both' | 'audio' | 'video' | 'reject' | 'ignore'
 *  - Caller blocklist management
 *  - Configurable answer delay & max call duration safety timer
 *  - Automatic audio/video call recording & delivery
 *  - Ring-buffered call history & statistics
 */
export class VoipController extends EventEmitter {
    #voip;
    #sock;
    #offIncoming = null;
    #history = [];
    #maxHistory;
    #blocklist = new Set();
    #safetyTimers = new Map();
    #config;

    constructor(voip, options = {}) {
        super();
        if (!voip) throw new Error('VoipController requires a Voip instance');
        this.#voip = voip;
        this.#sock = options.sock || null;
        this.#maxHistory = Math.max(10, Number(options.maxHistory) || 200);
        this.#config = {
            autoCall: !!options.autoCall,
            mode: ['both', 'audio', 'video', 'reject', 'ignore'].includes(options.mode) ? options.mode : 'both',
            answerDelaySec: Math.max(0, Math.min(30, Number(options.answerDelaySec) || 0)),
            maxCallDurationSec: Math.max(0, Number(options.maxCallDurationSec) || 180),
            loopMedia: !!options.loopMedia,
            autoRecord: !!options.autoRecord,
            recordSendTo: options.recordSendTo === 'chat' ? 'chat' : 'owner',
            recordingsDir: options.recordingsDir || './recordings',
            ffmpegPath: options.ffmpegPath || process.env.FFMPEG_PATH || 'ffmpeg',
            keepRecordings: options.keepRecordings !== false,
            audioSource: options.audioSource ?? 'silence',
            videoSource: options.videoSource ?? options.audioSource ?? 'silence',
            resolution: options.resolution || '480p',
            footer: options.footer || '',
        };
        if (Array.isArray(options.blocklist)) {
            for (const num of options.blocklist) {
                const c = cleanNumber(num);
                if (c) this.#blocklist.add(c);
            }
        }
    }

    get config() {
        return { ...this.#config, blocklist: this.getBlocklist() };
    }

    configure(patch = {}) {
        if (patch.autoCall !== undefined) this.#config.autoCall = !!patch.autoCall;
        if (patch.mode && ['both', 'audio', 'video', 'reject', 'ignore'].includes(patch.mode)) this.#config.mode = patch.mode;
        if (patch.answerDelaySec !== undefined) this.#config.answerDelaySec = Math.max(0, Math.min(30, Number(patch.answerDelaySec) || 0));
        if (patch.maxCallDurationSec !== undefined) this.#config.maxCallDurationSec = Math.max(0, Number(patch.maxCallDurationSec) || 0);
        if (patch.loopMedia !== undefined) this.#config.loopMedia = !!patch.loopMedia;
        if (patch.autoRecord !== undefined) this.#config.autoRecord = !!patch.autoRecord;
        if (patch.recordSendTo && ['owner', 'chat'].includes(patch.recordSendTo)) this.#config.recordSendTo = patch.recordSendTo;
        if (patch.recordingsDir) this.#config.recordingsDir = patch.recordingsDir;
        if (patch.ffmpegPath) this.#config.ffmpegPath = patch.ffmpegPath;
        if (patch.audioSource !== undefined) this.#config.audioSource = patch.audioSource;
        if (patch.videoSource !== undefined) this.#config.videoSource = patch.videoSource;
        if (patch.resolution !== undefined) this.#config.resolution = patch.resolution;
        if (patch.footer !== undefined) this.#config.footer = patch.footer;
        return this.config;
    }

    block(numberOrJid) {
        const num = cleanNumber(numberOrJid);
        if (!num) return false;
        this.#blocklist.add(num);
        return true;
    }

    unblock(numberOrJid) {
        const num = cleanNumber(numberOrJid);
        return this.#blocklist.delete(num);
    }

    isBlocked(numberOrJid) {
        return this.#blocklist.has(cleanNumber(numberOrJid));
    }

    getBlocklist() {
        return [...this.#blocklist];
    }

    #recordHistory(entry) {
        this.#history.unshift({ ...entry, timestamp: Date.now() });
        if (this.#history.length > this.#maxHistory) {
            this.#history.length = this.#maxHistory;
        }
    }

    getHistory(limit = 20) {
        return this.#history.slice(0, Math.max(1, limit));
    }

    clearHistory() {
        this.#history.length = 0;
    }

    getStats() {
        const stats = {
            total: this.#history.length,
            incoming: 0,
            outgoing: 0,
            answered: 0,
            rejected: 0,
            failed: 0,
            video: 0,
            audio: 0,
            totalDurationSec: 0,
            activeCalls: this.#voip.calls.length,
            blocklistCount: this.#blocklist.size,
        };
        for (const h of this.#history) {
            if (h.direction === 'outgoing') stats.outgoing++;
            else stats.incoming++;
            if (h.status === 'answered' || h.status === 'ended') stats.answered++;
            if (h.status === 'rejected') stats.rejected++;
            if (h.status === 'failed') stats.failed++;
            if (h.isVideo) stats.video++;
            else stats.audio++;
            stats.totalDurationSec += Number(h.durationSec) || 0;
        }
        return stats;
    }

    #getRecordTarget(peerJid) {
        if (this.#config.recordSendTo === 'chat') return peerJid;
        const me = this.#sock?.user?.id;
        if (me) return `${cleanNumber(me)}@s.whatsapp.net`;
        return peerJid;
    }

    #attachCallLifecycle(call, meta) {
        const startedAt = Date.now();
        const callId = call.callId;

        if (this.#config.maxCallDurationSec > 0) {
            const t = setTimeout(() => {
                call.hangup?.().catch(() => { });
            }, this.#config.maxCallDurationSec * 1000);
            t.unref?.();
            this.#safetyTimers.set(callId, t);
        }

        if (this.#config.autoRecord && !isRecording(callId)) {
            startRecording(call, {
                isVideo: !!meta.isVideo,
                direction: meta.direction,
                peerJid: meta.peerJid,
                dir: this.#config.recordingsDir,
                ffmpegPath: this.#config.ffmpegPath,
                targetJid: this.#getRecordTarget(meta.peerJid),
                sock: this.#sock,
                footer: this.#config.footer,
                keepFile: this.#config.keepRecordings,
            });
        }

        call.once('ended', (reason) => {
            const t = this.#safetyTimers.get(callId);
            if (t) {
                clearTimeout(t);
                this.#safetyTimers.delete(callId);
            }
            const durationSec = Math.max(0, Math.round((Date.now() - startedAt) / 1000));
            this.#recordHistory({
                callId,
                direction: meta.direction,
                peerJid: meta.peerJid,
                isVideo: !!meta.isVideo,
                status: 'ended',
                durationSec,
                reason: String(reason ?? 'ended'),
            });
            this.emit('call_finished', { callId, ...meta, durationSec, reason });
        });
    }

    async start() {
        await this.#voip.listen();
        if (this.#offIncoming) return this;

        this.#offIncoming = this.#voip.onIncoming(async (incoming) => {
            const { callId, jid, isVideo } = incoming;
            this.emit('incoming', incoming);

            // 1. Blocklist check
            if (this.isBlocked(jid)) {
                await this.#voip.reject(callId).catch(() => { });
                this.#recordHistory({ callId, direction: 'incoming', peerJid: jid, isVideo, status: 'rejected', reason: 'blocklist', durationSec: 0 });
                this.emit('rejected', { callId, jid, isVideo, reason: 'blocklist' });
                return;
            }

            // 2. Auto-answer switch
            if (!this.#config.autoCall || this.#config.mode === 'ignore') {
                return;
            }

            // 3. Mode filter
            if (this.#config.mode === 'reject') {
                await this.#voip.reject(callId).catch(() => { });
                this.#recordHistory({ callId, direction: 'incoming', peerJid: jid, isVideo, status: 'rejected', reason: 'mode_reject', durationSec: 0 });
                this.emit('rejected', { callId, jid, isVideo, reason: 'mode_reject' });
                return;
            }
            if (this.#config.mode === 'audio' && isVideo) return;
            if (this.#config.mode === 'video' && !isVideo) return;

            // 4. Capacity check
            if (this.#voip.calls.length >= this.#voip.maxConcurrentCalls) {
                await this.#voip.reject(callId).catch(() => { });
                this.#recordHistory({ callId, direction: 'incoming', peerJid: jid, isVideo, status: 'rejected', reason: 'busy', durationSec: 0 });
                this.emit('rejected', { callId, jid, isVideo, reason: 'busy' });
                return;
            }

            // 5. Optional delay + accept + play media
            try {
                if (this.#config.answerDelaySec > 0) {
                    await sleep(this.#config.answerDelaySec * 1000);
                }
                const media = isVideo ? this.#config.videoSource : this.#config.audioSource;
                const call = await this.#voip.accept(callId, media, this.#config.resolution, {
                    loop: this.#config.loopMedia,
                });
                this.#attachCallLifecycle(call, { direction: 'incoming', peerJid: jid, isVideo });
                this.emit('answered', { call, callId, jid, isVideo });
            } catch (err) {
                await this.#voip.reject(callId).catch(() => { });
                this.#recordHistory({ callId, direction: 'incoming', peerJid: jid, isVideo, status: 'failed', reason: err?.message || String(err), durationSec: 0 });
                this.emit('error', err);
            }
        });

        return this;
    }

    stop() {
        this.#offIncoming?.();
        this.#offIncoming = null;
        for (const t of this.#safetyTimers.values()) clearTimeout(t);
        this.#safetyTimers.clear();
    }

    async place(jid, media, resolution, opts = {}) {
        const chosenMedia = media ?? this.#config.audioSource;
        const call = await this.#voip.call(jid, chosenMedia, resolution ?? this.#config.resolution, {
            loop: opts.loop ?? this.#config.loopMedia,
            ...opts,
        });
        const isVideo = typeof chosenMedia === 'object' ? !!chosenMedia?.video : /\.(mp4|mov|webm|mkv|avi|m4v|3gp)(\?|#|$)/i.test(String(chosenMedia));
        this.#attachCallLifecycle(call, { direction: 'outgoing', peerJid: jid, isVideo });
        return call;
    }

    async stopAndSend(callId, overrides = {}) {
        return stopAndSendRecording(callId, {
            sock: this.#sock,
            footer: this.#config.footer,
            keepFile: this.#config.keepRecordings,
            ...overrides,
        });
    }
}

export function createVoipController(voip, options = {}) {
    return new VoipController(voip, options);
}
