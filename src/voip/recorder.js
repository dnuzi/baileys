import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const activeRecs = new Map(); // callId -> rec object

function safeUnlink(file) {
    if (!file) return;
    try {
        if (fs.existsSync(file)) fs.unlinkSync(file);
    } catch { }
}

function fileSize(file) {
    try {
        return file && fs.existsSync(file) ? fs.statSync(file).size : 0;
    } catch {
        return 0;
    }
}

function runFfmpeg(ffmpegBin, args) {
    return new Promise((resolve, reject) => {
        const ff = spawn(ffmpegBin, args, { stdio: ['ignore', 'ignore', 'pipe'] });
        let stderr = '';
        ff.stderr.on('data', (d) => {
            if (stderr.length < 1500) stderr += String(d);
        });
        ff.on('error', reject);
        ff.on('close', (code) => {
            if (code === 0) return resolve();
            reject(new Error(`ffmpeg exit ${code}: ${stderr.trim().slice(-280)}`));
        });
    });
}

function formatDuration(sec) {
    const s = Math.max(0, Math.round(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return m > 0 ? `${m}m ${r}s` : `${r}s`;
}

/**
 * Convert Float32Array PCM samples (-1.0..1.0) into signed 16-bit little-endian Buffer.
 */
export function float32ToPcm16(samples) {
    if (Buffer.isBuffer(samples)) return samples;
    if (samples instanceof Uint8Array && !(samples instanceof Float32Array)) {
        return Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength);
    }
    const len = samples?.length || 0;
    const out = Buffer.allocUnsafe(len * 2);
    for (let i = 0; i < len; i++) {
        let s = samples[i];
        if (s > 1) s = 1;
        else if (s < -1) s = -1;
        out.writeInt16LE(s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff), i * 2);
    }
    return out;
}

/**
 * Convert an H.264 access unit (Buffer, Uint8Array, or { data/bytes/payload }) into an Annex-B Buffer.
 */
function toH264Buffer(frame) {
    if (!frame) return null;
    if (Buffer.isBuffer(frame)) return frame;
    if (frame instanceof Uint8Array) return Buffer.from(frame.buffer, frame.byteOffset, frame.byteLength);
    const raw = frame.data ?? frame.bytes ?? frame.payload ?? frame.nalus;
    if (raw instanceof Uint8Array) return Buffer.from(raw.buffer, raw.byteOffset, raw.byteLength);
    if (Array.isArray(raw)) {
        const startCode = Buffer.from([0x00, 0x00, 0x00, 0x01]);
        const parts = [];
        for (const item of raw) {
            const buf = toH264Buffer(item);
            if (!buf?.length) continue;
            const hasStart = buf.length >= 4 && buf[0] === 0 && buf[1] === 0 && (buf[2] === 1 || (buf[2] === 0 && buf[3] === 1));
            if (!hasStart) parts.push(startCode);
            parts.push(buf);
        }
        return parts.length ? Buffer.concat(parts) : null;
    }
    return null;
}

function attachVideoCapture(call, rec) {
    if (rec.videoAttached || rec.stopped) return;
    rec.videoAttached = true;
    rec.isVideo = true;
    rec.h264Out = fs.createWriteStream(rec.h264Path);
    rec.h264Out.on('error', () => { });

    rec.onVideo = (frame) => {
        if (rec.stopped || !rec.h264Out || rec.h264Out.writableEnded) return;
        const buf = toH264Buffer(frame);
        if (!buf?.length) return;
        rec.videoBytes += buf.length;
        rec.h264Out.write(buf);
    };

    call.on('inbound_video', rec.onVideo);
}

/**
 * Start recording an active VoipCall (or EventEmitter emitting `inbound_audio` / `inbound_video` / `peer_video`).
 * - Audio calls record 16 kHz s16le mono PCM -> MP3
 * - Video calls record raw H.264 Annex-B + 16 kHz PCM -> MP4 (baseline yuv420p + AAC + faststart)
 * - Automatically attaches video capture if the call upgrades to video mid-call.
 */
export function startRecording(call, options = {}) {
    const callId = call?.callId || call?.id;
    if (!callId) throw new Error('startRecording requires a call object with callId or id');
    if (activeRecs.has(callId)) return activeRecs.get(callId);

    const dir = path.resolve(options.dir || './recordings');
    fs.mkdirSync(dir, { recursive: true });

    const isVideo = !!(options.isVideo || call.videoEnabled);
    const isGroup = !!(options.isGroup || call.isGroup);
    const peerJid = options.peerJid || call.target || call.peer || 'unknown';
    const peerNum = String(peerJid).replace(/[^0-9a-zA-Z_-]/g, '').slice(0, 24) || 'unknown';
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const base = path.join(dir, `call_${peerNum}_${stamp}_${String(callId).slice(0, 8)}`);

    const rec = {
        callId,
        call,
        base,
        peerJid,
        direction: options.direction || call.direction || 'incoming',
        isVideo,
        isGroup,
        targetJid: options.targetJid || null,
        ffmpegBin: options.ffmpegBin || options.ffmpegPath || process.env.FFMPEG_PATH || 'ffmpeg',
        fps: Number(options.fps) || 15,
        startedAt: Date.now(),
        pcmPath: `${base}.pcm`,
        h264Path: `${base}.h264`,
        outAudioPath: `${base}.mp3`,
        outVideoPath: `${base}.mp4`,
        pcmOut: null,
        h264Out: null,
        videoAttached: false,
        onAudio: null,
        onVideo: null,
        onPeerVideo: null,
        onEnded: null,
        audioBytes: 0,
        videoBytes: 0,
        stopped: false,
        finalizing: null,
    };

    // 1. Audio capture (16 kHz mono Float32Array or s16le Buffer -> s16le PCM file)
    rec.pcmOut = fs.createWriteStream(rec.pcmPath);
    rec.pcmOut.on('error', () => { });
    rec.onAudio = (chunk) => {
        if (rec.stopped || !chunk?.length || !rec.pcmOut || rec.pcmOut.writableEnded) return;
        const buf = float32ToPcm16(chunk);
        rec.audioBytes += buf.length;
        rec.pcmOut.write(buf);
    };
    call.on('inbound_audio', rec.onAudio);

    // 2. Video capture (raw H.264 Annex-B -> MP4 on call end)
    if (isVideo) attachVideoCapture(call, rec);

    // Dynamic attach if the peer enables video mid-call
    rec.onPeerVideo = (change) => {
        if (rec.stopped || rec.videoAttached) return;
        const active = change?.active ?? (!/off|stop|end|reject|none/i.test(String(change?.raw ?? change?.state ?? change ?? '')));
        if (active) attachVideoCapture(call, rec);
    };
    call.on?.('peer_video', rec.onPeerVideo);

    // Auto-finalize when the call ends if autoStop !== false
    if (options.autoStop !== false) {
        rec.onEnded = () => {
            if (!rec.stopped) {
                if (options.sock && (options.targetJid || rec.targetJid)) {
                    stopAndSendRecording(callId, {
                        sock: options.sock,
                        targetJid: options.targetJid || rec.targetJid,
                        footer: options.footer || '',
                        keepFile: options.keepFile ?? true,
                    }).catch(() => { });
                } else {
                    stopRecording(callId).catch(() => { });
                }
            }
        };
        call.once?.('ended', rec.onEnded);
    }

    activeRecs.set(callId, rec);
    return rec;
}

export function isRecording(callId) {
    return activeRecs.has(callId);
}

export function getRecording(callId) {
    return activeRecs.get(callId) || null;
}

export function getActiveRecordingIds() {
    return [...activeRecs.keys()];
}

/**
 * Stop recording, convert/mux with FFmpeg, and return metadata.
 * For video calls, never silently downgrades to MP3 if video frames were missing.
 */
export function stopRecording(callId) {
    const rec = activeRecs.get(callId);
    if (!rec) return Promise.resolve(null);
    if (rec.finalizing) return rec.finalizing;

    rec.stopped = true;
    rec.endedAt = Date.now();
    rec.durationSec = Math.max(1, Math.round((rec.endedAt - rec.startedAt) / 1000));

    rec.finalizing = (async () => {
        const call = rec.call;
        try { if (rec.onAudio) call.off?.('inbound_audio', rec.onAudio); } catch { }
        try { if (rec.onVideo) call.off?.('inbound_video', rec.onVideo); } catch { }
        try { if (rec.onPeerVideo) call.off?.('peer_video', rec.onPeerVideo); } catch { }
        try { if (rec.onEnded) call.off?.('ended', rec.onEnded); } catch { }

        const closeStream = (stream, timeoutMs = 2500) => {
            if (!stream || stream.writableEnded) return Promise.resolve();
            return new Promise((resolve) => {
                stream.once('finish', resolve);
                stream.once('error', resolve);
                stream.end();
                setTimeout(resolve, timeoutMs);
            });
        };

        await Promise.all([
            closeStream(rec.pcmOut, 2500),
            closeStream(rec.h264Out, 3000),
        ]);

        const pcmBytes = fileSize(rec.pcmPath);
        const h264Bytes = fileSize(rec.h264Path);
        const hasAudio = pcmBytes > 3200; // > ~0.1s at 16 kHz s16le mono
        const hasVideo = h264Bytes > 1024;

        let finalPath = null;
        let kind = null;
        let errorReason = null;

        if (rec.isVideo) {
            if (hasVideo) {
                const args = ['-y', '-v', 'error', '-f', 'h264', '-r', String(rec.fps), '-i', rec.h264Path];
                if (hasAudio) args.push('-f', 's16le', '-ar', '16000', '-ac', '1', '-i', rec.pcmPath);
                args.push('-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-profile:v', 'baseline', '-level', '3.1');
                if (hasAudio) args.push('-c:a', 'aac', '-b:a', '64k', '-shortest');
                else args.push('-an');
                args.push('-movflags', '+faststart', rec.outVideoPath);

                try {
                    await runFfmpeg(rec.ffmpegBin, args);
                    finalPath = rec.outVideoPath;
                    kind = 'video';
                } catch {
                    try {
                        const copyArgs = ['-y', '-v', 'error', '-f', 'h264', '-r', String(rec.fps), '-i', rec.h264Path];
                        if (hasAudio) copyArgs.push('-f', 's16le', '-ar', '16000', '-ac', '1', '-i', rec.pcmPath, '-c:v', 'copy', '-c:a', 'aac', '-b:a', '64k', '-shortest');
                        else copyArgs.push('-c:v', 'copy');
                        copyArgs.push('-movflags', '+faststart', rec.outVideoPath);
                        await runFfmpeg(rec.ffmpegBin, copyArgs);
                        finalPath = rec.outVideoPath;
                        kind = 'video';
                    } catch (e2) {
                        errorReason = `FFmpeg failed to convert H.264 video: ${e2.message}`;
                    }
                }
            } else {
                errorReason = `No video frames received from peer during the video call (videoBytes=${h264Bytes}, audioBytes=${pcmBytes}).`;
            }
            safeUnlink(rec.h264Path);
            safeUnlink(rec.pcmPath);
        } else if (hasAudio) {
            try {
                await runFfmpeg(rec.ffmpegBin, [
                    '-y', '-v', 'error',
                    '-f', 's16le', '-ar', '16000', '-ac', '1', '-i', rec.pcmPath,
                    '-c:a', 'libmp3lame', '-b:a', '64k',
                    rec.outAudioPath,
                ]);
                finalPath = rec.outAudioPath;
                kind = 'audio';
            } catch (e) {
                errorReason = `MP3 encode failed: ${e.message}`;
            }
            safeUnlink(rec.pcmPath);
            safeUnlink(rec.h264Path);
        } else {
            safeUnlink(rec.pcmPath);
            safeUnlink(rec.h264Path);
            errorReason = 'No audio captured (call was silent or too short).';
        }

        activeRecs.delete(callId);

        const sizeBytes = finalPath ? fileSize(finalPath) : 0;
        return {
            callId,
            filePath: sizeBytes > 0 ? finalPath : null,
            kind: kind || (rec.isVideo ? 'video' : 'audio'),
            sizeBytes,
            durationSec: rec.durationSec,
            peerJid: rec.peerJid,
            direction: rec.direction,
            isGroup: rec.isGroup,
            targetJid: rec.targetJid,
            errorReason: sizeBytes > 0 ? null : (errorReason || 'No media captured.'),
        };
    })();

    return rec.finalizing;
}

/**
 * Stop recording, finalize media, and send it to a WhatsApp chat via socket.
 */
export async function stopAndSendRecording(callId, { sock, targetJid, footer = '', keepFile = true } = {}) {
    const result = await stopRecording(callId);
    if (!result) return null;

    const to = targetJid || result.targetJid;
    if (!sock?.sendMessage || !to) return result;

    const peerNum = String(result.peerJid || '').split('@')[0].split(':')[0] || result.peerJid;

    if (!result.filePath) {
        const msg =
            `⚠️ *${result.kind === 'video' ? 'Video' : 'Audio'} Call Recording Unavailable*\n` +
            `👤 Peer: \`${peerNum}\`\n` +
            `⏱️ Duration: ${formatDuration(result.durationSec)}\n` +
            `ℹ️ ${result.errorReason}` +
            (footer ? `\n\n> _${footer}_` : '');
        await sock.sendMessage(to, { text: msg }).catch(() => { });
        return result;
    }

    const sizeKb = (result.sizeBytes / 1024).toFixed(1);
    const caption =
        `🎙️ *Call Recording (${result.kind === 'video' ? 'VIDEO' : 'AUDIO'})*\n` +
        `👤 Peer: \`${peerNum}\`\n` +
        `📡 Direction: ${result.direction}${result.isGroup ? ' (group)' : ''}\n` +
        `⏱️ Duration: ${formatDuration(result.durationSec)}\n` +
        `📦 Size: ${sizeKb} KB` +
        (footer ? `\n\n> _${footer}_` : '');

    try {
        if (result.kind === 'video') {
            try {
                await sock.sendMessage(to, {
                    video: { url: result.filePath },
                    mimetype: 'video/mp4',
                    caption,
                });
            } catch {
                await sock.sendMessage(to, {
                    document: { url: result.filePath },
                    mimetype: 'video/mp4',
                    fileName: path.basename(result.filePath),
                    caption,
                });
            }
        } else {
            await sock.sendMessage(to, {
                audio: { url: result.filePath },
                mimetype: 'audio/mpeg',
                ptt: false,
            });
            await sock.sendMessage(to, { text: caption });
        }
    } finally {
        if (!keepFile) safeUnlink(result.filePath);
    }

    return result;
}

/**
 * List saved recordings in a directory, newest first.
 */
export function listRecordings(dir = './recordings', limit = 10) {
    const full = path.resolve(dir);
    if (!fs.existsSync(full)) return [];
    return fs.readdirSync(full)
        .filter((f) => /\.(mp4|mp3|m4a|ogg)$/i.test(f))
        .map((f) => {
            const fp = path.join(full, f);
            const st = fs.statSync(fp);
            return { name: f, path: fp, sizeBytes: st.size, mtime: st.mtimeMs };
        })
        .sort((a, b) => b.mtime - a.mtime)
        .slice(0, limit);
}

/**
 * Class wrapper around call recording helpers for object-oriented usage.
 */
export class CallRecorder {
    constructor(options = {}) {
        this.options = { ...options };
    }
    start(call, overrides = {}) {
        return startRecording(call, { ...this.options, ...overrides });
    }
    stop(callId) {
        return stopRecording(callId);
    }
    stopAndSend(callId, overrides = {}) {
        return stopAndSendRecording(callId, { ...this.options, ...overrides });
    }
    isRecording(callId) {
        return isRecording(callId);
    }
    get(callId) {
        return getRecording(callId);
    }
    getActiveIds() {
        return getActiveRecordingIds();
    }
    list(limit = 10) {
        return listRecordings(this.options.dir || './recordings', limit);
    }
}
