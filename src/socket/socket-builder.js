/**
 * src/socket/socket-builder.js
 * Wraps makeCommunitiesSocket with the fluent message builder layer.
 * — CJS-compatible: zero top-level await
 */

import crypto from 'crypto'
import { makeCommunitiesSocket } from './business-communities.js'
import { extendSocket } from '../foundation/socket-utils.js'
import { createCommandEngine } from '../foundation/command-engine.js'
import {
    buildDispatch, buildPlugins, norm, handleGroupStatus, handleStatusMention,
    handlePollResult, handleNativeFlow, PRIMITIVE_SHORTCUTS, HANDLER_SHORTCUTS,
    getAutoBuilders, BaseBuilder,
    Button, Interactive, Carousel, Album, Poll, Payment, Order, Event,
    StickerPack, VerticalAlbum, GridImage, VideoGrid, A2UI,
    resolveNativeFlowButtons
} from '../foundation/builders.js'
import { attachAIRich } from '../foundation/ai-rich.js'
import { generateMessageIDV2 } from '../utils/wa-protocol-core.js'
import { generateWAMessageFromContent } from '../utils/message-compose.js'
import { sendStickerAudio } from '../utils/sticker-audio.js'
import { sendStickerReact } from '../utils/sticker-react.js'
import { createViewOnceCache, decryptViewOnce, extractViewOnceMedia, isViewOnceMessage } from '../utils/view-once.js'
import { createAutoStatusHandler, isStatusMessage, markStatusSeen, reactToStatus } from '../utils/status.js'

const ALL_BUILDERS = [Button, Interactive, Carousel, Album, Poll, Payment, Order, Event, StickerPack, VerticalAlbum, GridImage, VideoGrid, A2UI]

export const makeMessageBuilderSocket = (config) => {
    const sock = makeCommunitiesSocket(config)
    const _send = sock.sendMessage.bind(sock)

    const ALL_BUILDERS_FINAL = [...ALL_BUILDERS, ...getAutoBuilders(ALL_BUILDERS)]

    const DISPATCH = buildDispatch(ALL_BUILDERS_FINAL, {
        groupStatus: (sock, jid, content, opts, cfg) => handleGroupStatus(sock, jid, norm(content.groupStatus), cfg),
        statusMentionMessage: (sock, jid, content, opts, cfg) => handleStatusMention(sock, jid, norm(content.statusMentionMessage), cfg),
        pollResultMessage: (sock, jid, content) => handlePollResult(sock, jid, norm(content.pollResultMessage))
    })

    const PLUGINS = buildPlugins(ALL_BUILDERS_FINAL, { ...PRIMITIVE_SHORTCUTS, ...HANDLER_SHORTCUTS })

    const result = extendSocket(sock)

    // Attach all plugin shortcuts (sendText, sendImage, sendPoll, etc.)
    for (const [name, factory] of Object.entries(PLUGINS)) result[name] = factory(result, config)

    // ─── Patched sendMessage ───────────────────────────────────────────────────
    result.sendMessage = async (jid, content, options = {}) => {
        if (!options.relay) {
            options.relay = async (message, relayOptions) =>
                result.relayMessage(jid, message, relayOptions)
        }

        // AI Rich intercept
        const aiData = content.aiRich ?? content.airich ?? content.richResponse ?? content.AIRich ?? content.richMessage
        if (aiData) {
            return result.sendRichFromObject(jid, Array.isArray(aiData) ? { ...content, parts: aiData } : { ...content, ...aiData }, options)
        }

        // Chat theme shortcut
        if (content.chatTheme) {
            return result.setChatTheme(jid, content.chatTheme, options)
        }

        // Sticker Audio shortcut
        if (content.stickerAudio) {
            return sendStickerAudio(result, jid, content.stickerAudio)
        }

        // Sticker React shortcut
        if (content.stickerReact) {
            const { key, sticker, count, ...srOpts } = content.stickerReact
            return sendStickerReact(result, jid, key, sticker, count, srOpts)
        }

        // Status React shortcut
        if (content.statusReact) {
            const { key, emoji, ...stOpts } = content.statusReact
            return reactToStatus(result, key, emoji, stOpts)
        }

        // Dispatch known builder keys (let raw proto interactiveMessage/carouselMessage pass cleanly if already formatted)
        for (const [key, handler] of Object.entries(DISPATCH)) {
            if (key in content) {
                if (key === 'interactiveMessage' && !content.interactiveMessage?.buttons && !content.interactiveMessage?.image && !content.interactiveMessage?.video && !content.interactiveMessage?.document && !content.interactiveMessage?.thumbnail) {
                    return _send(jid, { raw: true, interactiveMessage: content.interactiveMessage }, options)
                }
                return handler(result, jid, content, options, config)
            }
        }

        // Standard Baileys formats (buttons, templateButtons, nativeFlow, interactiveButtons, cards, sections)
        // pass directly to _send -> generateWAMessageContent so all headers, media, and biz nodes build cleanly.

        // AI label injection
        const { ai, aiLabel: contentAiLabel, ...cleanContent } = content
        const isAi = !!(ai ?? contentAiLabel ?? options.aiLabel ?? options.ai ?? config.aiLabel)
        if (isAi) {
            const secret = cleanContent.messageContextInfo?.messageSecret || crypto.randomBytes(32)
            cleanContent.messageContextInfo = {
                ...(cleanContent.messageContextInfo || {}),
                messageSecret: secret,
                supportPayload: JSON.stringify({
                    version: 2,
                    is_ai_message: true,
                    should_show_system_message: true,
                    ticket_id: crypto.randomBytes(16).toString('hex')
                })
            }
        }

        const { relay: _relay, ...safeContent } = isAi ? cleanContent : content
        return _send(jid, safeContent, { ...options, aiLabel: isAi })
    }

    // sendAsMimic — send a message appearing to come from another user
    result.sendAsMimic = async (jid, content, mimicJid, options = {}) => {
        if (!options.admin && !options.mimicPermission) throw new Error('sendAsMimic requires admin: true')
        const msgId = generateMessageIDV2(sock.user?.id)
        const full = await generateWAMessageFromContent(jid, content, { userJid: sock.user?.id, ...options })
        full.key = { remoteJid: jid, fromMe: false, id: msgId, participant: mimicJid }
        await sock.relayMessage(jid, full.message, { messageId: msgId, ...(options.additionalAttributes ? { additionalAttributes: options.additionalAttributes } : {}) })
        return full
    }

    // sendStatus — send to status@broadcast with statusJidList
    result.sendStatus = async (content, options = {}) => {
        const provided = options.statusJidList || content?.statusJidList || sock.statusJidList || []
        if (!provided.length) throw new Error('sendStatus requires statusJidList')
        return result.sendMessage('status@broadcast', { ...content, status: true }, { ...options, broadcast: true, statusJidList: provided })
    }

    // Lazy O(1) Command Engine integration (zero memory overhead when unused)
    let _cmdEngine = null
    const getEngine = () => {
        if (!_cmdEngine) {
            _cmdEngine = createCommandEngine({
                cooldownCacheMax: config._perfDefaults?.cooldownCacheMax,
                lazySweep: !!config._perfDefaults?.lazySweep,
                ...(config.commandEngineOptions || {})
            })
            _cmdEngine.attach(result)
        }
        return _cmdEngine
    }
    result.useCommandEngine = engine => {
        if (!engine) return getEngine()
        _cmdEngine = engine
        engine.attach(result)
        return result
    }
    result.cmd = (name, spec) => { getEngine().cmd(name, spec); return result }
    result.command = name => getEngine().command(name)
    result.commands = (table, sharedMeta) => { getEngine().commands(table, sharedMeta); return result }
    result.cases = (table, sharedMeta) => { getEngine().cases(table, sharedMeta); return result }
    result.match = (pattern, spec) => { getEngine().match(pattern, spec); return result }
    result.onCommand = fn => { getEngine().onCommand(fn); return result }
    result.registerType = (name, adapter) => { getEngine().registerType(name, adapter); return result }
    result.createType = (name, adapter) => getEngine().createType(name, adapter)
    result.extendContext = ext => { getEngine().extendContext(ext); return result }
    result.setCommandTheme = theme => { getEngine().setTheme(theme); return result }
    result.loadPlugins = (dir, opts) => getEngine().loadPlugins(dir, opts)
    result.reloadCommands = () => getEngine().reloadPlugins()

    // Sticker Audio, Sticker React & View-Once Decrypt
    const shouldCacheVo = config.cacheViewOnce ?? config.performanceMode !== 'nano'
    const viewOnceCache = createViewOnceCache(
        typeof config.viewOnceCacheOptions === 'object' ? config.viewOnceCacheOptions : undefined
    )
    if (shouldCacheVo) {
        result.ev.on('messages.upsert', ({ messages }) => {
            if (!Array.isArray(messages)) return
            for (const m of messages) {
                if (!m?.message || !m?.key?.remoteJid || !m?.key?.id) continue
                const found = extractViewOnceMedia(m.message)
                if (found?.viewOnce && (found.node?.mediaKey || found.node?.text)) {
                    viewOnceCache.set(m.key.remoteJid, m.key.id, m)
                }
            }
        })
    }
    result.viewOnceCache = viewOnceCache
    result.extractViewOnceMedia = extractViewOnceMedia
    result.isViewOnceMessage = isViewOnceMessage
    result.decryptViewOnce = (msg, opts) => decryptViewOnce(result, msg, opts)
    result.sendStickerAudio = (jid, opts) => sendStickerAudio(result, jid, opts)
    result.sendStickerReact = (jid, targetKey, sticker, count = 1, opts) =>
        sendStickerReact(result, jid, targetKey, sticker, count, opts)

    // Status Seen & Status React
    result.isStatusMessage = isStatusMessage
    result.markStatusSeen = keyOrKeys => markStatusSeen(result, keyOrKeys)
    result.readStatus = keyOrKeys => markStatusSeen(result, keyOrKeys)
    result.reactStatus = (keyOrMsg, emoji, opts) => reactToStatus(result, keyOrMsg, emoji, opts)
    result.statusReact = (keyOrMsg, emoji, opts) => reactToStatus(result, keyOrMsg, emoji, opts)
    result.enableAutoStatus = opts => createAutoStatusHandler(result, opts)
    if (config.autoStatus) {
        result.autoStatusHandler = createAutoStatusHandler(
            result,
            config.autoStatus === true ? { view: true, react: true } : config.autoStatus
        )
    }

    // Attach AIRich methods and return fuzzy-proxy-wrapped result
    return attachAIRich(result, config)
}
