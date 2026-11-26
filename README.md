<div align="center">

<img src="https://raw.githubusercontent.com/dnuzi/mova-npm-media/771b2cfb40aa7aa905214c6ca8e400040bb43b0f/assets/banner.svg" alt="@dnuzi/baileys banner" width="100%" />

<br/><br/>

<img src="https://readme-typing-svg.demolab.com?font=Fira+Code&weight=600&size=24&duration=3000&pause=1000&color=00F7FF&center=true&vCenter=true&width=750&lines=Next-Gen+WhatsApp+Web+API+Engine;Ultra-Fast+•+Zero-Dep+•+Full+CommonJS+%26+ESM;Chat+Themes+•+Stealth+Targeting+•+AI+Rich+Messages;Engineered+for+High-Throughput+WhatsApp+Bots" alt="Typing Animation" />

<p>
<b>Next-generation, ultra-fast and lightweight WhatsApp Web API for Node.js.</b><br/>
Engineered with sub-millisecond request coalescing, multi-backend auth routing, chat themes, and enterprise-grade stealth delivery.
</p>

<a href="https://npmjs.com/package/@dnuzi/baileys"><img src="https://img.shields.io/npm/v/@dnuzi/baileys?style=for-the-badge&color=00F7FF&labelColor=0d1117&label=NPM+VERSION" alt="NPM Version"/></a>
<a href="https://npmjs.com/package/@dnuzi/baileys"><img src="https://img.shields.io/npm/dm/@dnuzi/baileys?style=for-the-badge&color=A78BFA&labelColor=0d1117&label=DOWNLOADS" alt="Downloads"/></a>
<a href="https://nodejs.org"><img src="https://img.shields.io/badge/NODE-%E2%89%A518-FF4D9D?style=for-the-badge&logo=node.js&logoColor=white&labelColor=0d1117" alt="Node Version"/></a>
<a href="https://opensource.org/licenses/MIT"><img src="https://img.shields.io/badge/LICENSE-MIT-30d158?style=for-the-badge&labelColor=0d1117" alt="License"/></a>
<a href="https://github.com/dnuzi/baileys"><img src="https://img.shields.io/badge/STATUS-ACTIVE_RELEASE-00F7FF?style=for-the-badge&labelColor=0d1117" alt="Status"/></a>

<br/><br/>

<a href="https://www.movanest.xyz/"><img alt="MovaNest" src="https://img.shields.io/badge/MovaNest-00F7FF?style=for-the-badge&logo=vercel&logoColor=black"></a>
<a href="https://dnuz.top"><img alt="Portfolio" src="https://img.shields.io/badge/Developer-DanuZz-A78BFA?style=for-the-badge&logo=googlechrome&logoColor=black"></a>
<a href="mailto:danuz.dev@gmail.com"><img alt="Email" src="https://img.shields.io/badge/Email-FF4D9D?style=for-the-badge&logo=gmail&logoColor=black"></a>

<br/><br/>

<img src="https://img.shields.io/badge/Chat_Themes-00F7FF?style=flat-square&labelColor=0d1117"/>
<img src="https://img.shields.io/badge/Stealth_Targeting-A78BFA?style=flat-square&labelColor=0d1117"/>
<img src="https://img.shields.io/badge/AI_Rich_Messages-FF4D9D?style=flat-square&labelColor=0d1117"/>
<img src="https://img.shields.io/badge/Per--Type_Routing-00F7FF?style=flat-square&labelColor=0d1117"/>
<img src="https://img.shields.io/badge/Zero_Dependencies-30d158?style=flat-square&labelColor=0d1117"/>
<img src="https://img.shields.io/badge/VoIP_Voice_%26_Video-A78BFA?style=flat-square&labelColor=0d1117"/>

<br/><br/>

[📦 Installation](#-installation) • [⚡ Quick Start](#-quick-start) • [🎨 Chat Themes](#-chat-theme-settings) • [🎯 Stealth Delivery](#-device-targeting--stealth-delivery) • [🚀 Performance Engine](#-performance-optimization--latency-tuning) • [🤖 AI Rich](#-ai-rich-messages) • [🗄️ Auth Storage](#️-session-storage-matrix) • [📞 VoIP Calls](#-voice--video-calls) • [🤝 Connect](#-author--connect)

</div>

<p align="center"><img src="https://raw.githubusercontent.com/dnuzi/mova-npm-media/771b2cfb40aa7aa905214c6ca8e400040bb43b0f/assets/divider.svg" width="100%" height="10" alt=""/></p>

## 📋 System Blueprint

<table>
<tr>
<td width="55%" valign="top">

```yaml
package      : @dnuzi/baileys
version      : v0.1.4
engine       : Pure Node.js (≥18) · Zero Native Builds
module_types : CommonJS (require) + ESM (import)
throughput   : 160,000+ msgs/sec
dedup_speed  : < 1ms / ~115,000 stanzas/sec
coalescing   : 50 concurrent lookups -> 1 network query
auth_matrix  : Multi-file • SQLite • MongoDB • Keyv Multi-Backend
targeting    : Recipient-Only • Primary Device • Protected
custom_ui    : Chat Themes • A2UI Widgets • Carousels • Native Flow
maintainer   : H.K.B. Danupa Chithsara (@DanuZz)
organization : MovaNest Tm
```

</td>
<td width="45%" align="center" valign="middle">

<br/>

**Built for modern tech stacks**

<br/>

<img src="https://skillicons.dev/icons?i=nodejs,ts,js,mongodb,sqlite,redis,postgres,docker&theme=dark" alt="Supported Tech Stack" />

<br/><br/>

> *"High-performance WhatsApp automation without the bloat. Engineered to handle thousands of concurrent interactions seamlessly."*

</td>
</tr>
</table>

<p align="center"><img src="https://raw.githubusercontent.com/dnuzi/mova-npm-media/771b2cfb40aa7aa905214c6ca8e400040bb43b0f/assets/divider.svg" width="100%" height="10" alt=""/></p>

## ✨ Highlights & Architecture

<p align="center"><img src="https://raw.githubusercontent.com/dnuzi/mova-npm-media/771b2cfb40aa7aa905214c6ca8e400040bb43b0f/assets/features.svg" width="100%" alt="Multi-session, LID / PN / Username, Voice and video calls, Zero dependencies"/></p>

| Capability | Category | Architecture & Engineering |
| :-- | :-- | :-- |
| 🎨 **Chat Themes** | `UI/UX` | Native protocol chat theme settings: 9 official presets (`Emerald`, `Royal-Blue`, `Tyrian-Purple`, etc.) + custom ARGB backgrounds with doodle toggles. |
| 🎯 **Stealth Targeting** | `Privacy` | Fine-grained recipient device routing (`participant` recipient-only, `isSecret` primary device, `protected` bypass linked companions). |
| ⚡ **Performance Engine** | `Core` | Deduplication buffer (~116k msgs/s), request coalescing (98% query reduction), LRU-TTL group metadata cache, and event isolation. |
| 🗄️ **Per-Type Routing** | `Storage` | Route individual key categories independently (e.g. `creds` in PostgreSQL, `pre-key` in Redis, `session` in-memory). |
| 🤖 **AI Rich Messages** | `Interaction` | Chainable fluent builder for markdown citations, syntax-highlighted code blocks, HTML preview tabs, interactive tables, and auto-bypassed download edits. |
| 🧩 **Rich Interactive UI** | `Messages` | Native Flow buttons, Carousels, A2UI Widgets (inputs, sliders, date pickers, chips), Polls & Quizzes, Comments, and Fake Quoted Mimics. |
| 🔍 **Number Status Inspector** | `Safety` | Standalone and in-socket ban status, appeal token retrieval, and official client restriction checks. |
| 📞 **VoIP Engine** | `Media` | 1-on-1 and concurrent multi-number voice/video calls, dynamic playlists, screen share indicators, and bidirectional PCM audio. |

<p align="center"><img src="https://raw.githubusercontent.com/dnuzi/mova-npm-media/771b2cfb40aa7aa905214c6ca8e400040bb43b0f/assets/divider.svg" width="100%" height="10" alt=""/></p>

## 📦 Installation

Requirements: **Node.js ≥ 18.0.0** (LTS recommended). VoIP calls require **FFmpeg** & `ffprobe` in system `PATH`.

```bash
# Using npm
npm install @dnuzi/baileys

# Using yarn
yarn add @dnuzi/baileys

# Using pnpm
pnpm add @dnuzi/baileys
```

### Module Compatibility (Dual ESM & CommonJS)

Works out-of-the-box in both **ESM** (`import`) and **CommonJS** (`require`) without `ERR_REQUIRE_ASYNC_MODULE` errors:

```javascript
// CommonJS
const makeWASocket = require('@dnuzi/baileys').default
const { useMultiFileAuthState, DisconnectReason, CHAT_THEMES } = require('@dnuzi/baileys')

// ESM / TypeScript
import makeWASocket, { useMultiFileAuthState, DisconnectReason, CHAT_THEMES } from '@dnuzi/baileys'
```

<p align="center"><img src="https://raw.githubusercontent.com/dnuzi/mova-npm-media/771b2cfb40aa7aa905214c6ca8e400040bb43b0f/assets/divider.svg" width="100%" height="10" alt=""/></p>

## ⚡ Quick Start

A production-ready bot linking via pairing code or terminal QR:

```javascript
import makeWASocket, {
  useMultiFileAuthState,
  DisconnectReason,
  extractMessageContent
} from '@dnuzi/baileys'

const PHONE_NUMBER = '' // e.g. '948123456789' for pairing code link
const PAIR_CODE = ''    // optional custom 8-character pairing code

const startBot = async () => {
  const { state, saveCreds } = await useMultiFileAuthState('./session')

  const sock = makeWASocket({
    auth: state,
    performanceMode: 'high', // 'balanced' | 'high' | 'low-memory'
    printQRInTerminal: !PHONE_NUMBER,
    syncFullHistory: false
  })

  sock.ev.on('creds.update', saveCreds)

  let pairingRequested = false
  sock.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {
    if (qr && PHONE_NUMBER && !pairingRequested) {
      pairingRequested = true
      try {
        const code = await sock.requestPairingCode(PHONE_NUMBER, PAIR_CODE || undefined)
        console.log(`🔗 Pairing Code: ${code}`)
      } catch (err) {
        console.error('Failed to request pairing code:', err.message)
      }
    }

    if (connection === 'open') {
      console.log('✅ Connected successfully as:', sock.user?.id)
    }

    if (connection === 'close') {
      const statusCode = lastDisconnect?.error?.output?.statusCode
      if (statusCode === DisconnectReason.loggedOut) {
        console.log('❌ Session logged out. Clear ./session and re-scan.')
        return
      }
      if (statusCode === DisconnectReason.connectionReplaced) {
        console.log('⚠️ Session connected from another device. Reconnection halted.')
        return
      }
      console.log(`🔄 Connection interrupted (${statusCode}). Reconnecting in 2s...`)
      setTimeout(startBot, 2000)
    }
  })

  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify') return
    for (const m of messages) {
      if (m.key.fromMe || !m.message) continue
      const content = extractMessageContent(m.message)
      const text = content?.conversation || content?.extendedTextMessage?.text

      if (text === '!ping') {
        await sock.sendMessage(m.key.remoteJid, { text: '🏓 Pong! Latency: optimal' }, { quoted: m })
      }
    }
  })
}

startBot()
```

<p align="center"><img src="https://raw.githubusercontent.com/dnuzi/mova-npm-media/771b2cfb40aa7aa905214c6ca8e400040bb43b0f/assets/divider.svg" width="100%" height="10" alt=""/></p>

## 🎨 Chat Theme Settings

> *Feature founded & implemented by **[@DanuZz](https://github.com/dnuzi)** (MovaNest Tm)*

Set official WhatsApp preset chat themes or custom ARGB solid colors with doodle background toggles across 1-on-1 chats and group conversations:

```javascript
import { CHAT_THEMES } from '@dnuzi/baileys'

// 1. Set a preset theme using the built-in socket helper
await sock.setChatTheme(jid, 'Emerald@Minimal')

// Or via sendMessage content shortcut
await sock.sendMessage(jid, { chatTheme: 'Royal-Blue@Minimal' })
```

### Available Official Presets

| Theme ID | Style | Appearance |
| :-- | :-- | :-- |
| `Default-Blue@Minimal` | Minimalist | Clean Modern Cyan/Blue |
| `Default-Blue@Tonal@Minimal` | Minimalist Tonal | Rich Deep Blue |
| `Emerald@Minimal` | Minimalist | Vibrant Emerald Green |
| `Emerald@Tonal@Minimal` | Minimalist Tonal | Forest & Emerald Mix |
| `Pink@Minimal` | Minimalist | Soft Aesthetic Pink |
| `Red@Minimal` | Minimalist | Crimson Red |
| `Royal-Blue@Minimal` | Minimalist | Majestic Royal Blue |
| `Tyrian-Purple@Minimal` | Minimalist | Deep Cyberpunk Purple |
| `WhatsApp-Green@Minimal` | Minimalist | Classic WhatsApp Signature Green |

### Custom ARGB Background & Doodle

```javascript
// Set custom background color (ARGB hex format) and toggle wallpaper doodle
await sock.setChatThemeColor(jid, {
  backgroundLightArgb: 0xFFFF0000, // Light mode color
  backgroundDarkArgb: 0xFF880000,  // Dark mode color
  isDoodleEnabled: false           // Toggle doodle pattern overlay
})

// Or relay directly via raw protocolMessage:
await sock.relayMessage(jid, {
  protocolMessage: {
    type: 34,
    chatThemeSetting: {
      settingTimestampMs: Date.now(),
      colorSchemeId: 'Tyrian-Purple@Minimal'
    }
  }
}, {
  additionalAttributes: { type: 'media' }
})
```

<p align="center"><img src="https://raw.githubusercontent.com/dnuzi/mova-npm-media/771b2cfb40aa7aa905214c6ca8e400040bb43b0f/assets/divider.svg" width="100%" height="10" alt=""/></p>

## 🎯 Device Targeting & Stealth Delivery

Granular control over device routing and fanout behavior. Suppress unwanted client alerts, bypass secondary companion devices, or prevent phantom syncs:

```javascript
const message = { conversation: 'Encrypted payload' }

// 1. participant — Recipient-Only Delivery
// Sends strictly to the target's devices, skipping your own linked devices
// Prevents "waiting for this message" status and phantom self-chats
await sock.relayMessage(jid, message, { participant: { jid } })

// 2. isSecret — Target Primary Mobile Device Only
// Delivers exclusively to the recipient's primary smartphone
// Bypasses all WhatsApp Web, Desktop, and companion tablets
await sock.relayMessage(jid, message, { isSecret: true })

// 3. protected — Exclude Linked Companion Sessions
// Delivers to the primary device while omitting secondary web sessions
await sock.relayMessage(jid, message, { protected: true })
```

<p align="center"><img src="https://raw.githubusercontent.com/dnuzi/mova-npm-media/771b2cfb40aa7aa905214c6ca8e400040bb43b0f/assets/divider.svg" width="100%" height="10" alt=""/></p>

## ⚡ Performance Optimization & Latency Tuning

Built with a high-throughput internal pipeline designed to eliminate redundant network roundtrips and withstand massive traffic spikes:

### Performance Presets

```javascript
const sock = makeWASocket({
  auth: state,
  performanceMode: 'high' // 'balanced' (default) | 'high' | 'low-memory'
})
```

| Mode | Target | Characteristics |
| :-- | :-- | :-- |
| `'high'` | High-traffic bots | Maximum caching (15 min group cache, 60s dedup), aggressive request coalescing, expanded crypto cache. |
| `'balanced'` | General bots | Safe defaults. 5 min group metadata cache, 30s dedup window, fault-isolated event emitter. |
| `'low-memory'` | Micro VPS (≤512MB) | Compact limits (100 groups, 500 messages, 2 min TTL) with active garbage sweep. |

### Architectural Benchmarks

```bash
npm run benchmark
```

```yaml
Message Deduplicator : 159,000+ msgs/sec throughput
Request Coalescer    : 50 concurrent lookups -> 1 network request (23.7ms)
Isolated Dispatch    : 19,000+ events/sec with 100% crash isolation
LRU-TTL Cache Engine : 157,000+ ops/sec
```

<p align="center"><img src="https://raw.githubusercontent.com/dnuzi/mova-npm-media/771b2cfb40aa7aa905214c6ca8e400040bb43b0f/assets/divider.svg" width="100%" height="10" alt=""/></p>

## 🗄️ Session Storage Matrix

All storage drivers share a uniform `{ state, saveCreds }` signature:

<details open>
<summary><b>1. Multi-File & Single-File Auth</b></summary>

```javascript
import { useMultiFileAuthState, useSingleFileAuthState } from '@dnuzi/baileys'

// Multi-file (one JSON per Signal key - recommended for local dev)
const multi = await useMultiFileAuthState('./session')

// Single-file (flushed in optimized batches)
const single = await useSingleFileAuthState('./session.json')
```

</details>

<details>
<summary><b>2. SQLite Auth (Zero Setup or Native Driver)</b></summary>

```javascript
import { useSqliteAuthState } from '@dnuzi/baileys'

// Built-in pure-JS engine (zero external dependencies required)
const { state, saveCreds } = await useSqliteAuthState({ dbPath: './session.db' })

// Or use with native better-sqlite3 for extreme read/write speeds
import Database from 'better-sqlite3'
const db = new Database('./session.db')
const { state, saveCreds } = await useSqliteAuthState({ database: db })
```

</details>

<details>
<summary><b>3. MongoDB & Atlas Auth</b></summary>

```javascript
import { useMongoDBAuthState } from '@dnuzi/baileys'

// Connect directly via connection URI
const { state, saveCreds } = await useMongoDBAuthState({
  url: 'mongodb+srv://cluster.mongodb.net/?retryWrites=true&w=majority',
  dbName: 'baileys_cluster',
  collectionName: 'sessions',
  sessionId: 'production-bot-1'
})
```

</details>

<details>
<summary><b>4. Keyv Per-Type Multi-Backend Routing</b></summary>

Route distinct key categories to specialized database backends:

```javascript
import { useKeyvAuthState } from '@dnuzi/baileys'

const { state, saveCreds } = await useKeyvAuthState('enterprise-session', {
  creds: 'postgresql://user:pass@localhost:5432/whatsapp', // Credentials in Postgres
  'pre-key': 'redis://localhost:6379/1',                   // Pre-keys in fast Redis
  session: 'redis://localhost:6379/2',                     // Active sessions in Redis
  default: 'redis://localhost:6379/0'                      // Fallback storage
})
```

</details>

<p align="center"><img src="https://raw.githubusercontent.com/dnuzi/mova-npm-media/771b2cfb40aa7aa905214c6ca8e400040bb43b0f/assets/divider.svg" width="100%" height="10" alt=""/></p>

## 💬 Message Capabilities

### Text, Mentions & Reactions

```javascript
// Basic message
await sock.sendMessage(jid, { text: 'Hello from Baileys!' })

// Mentions & disappearing expiration
await sock.sendMessage(jid, {
  text: 'Hey @948123456789!',
  mentions: ['948123456789@s.whatsapp.net']
}, { quoted: m, ephemeralExpiration: 86400 })

// Reaction emoji
await sock.sendMessage(jid, { react: { text: '⚡', key: m.key } })
```

### Media, Albums & Stickers

```javascript
// Image & video with captions
await sock.sendMessage(jid, { image: { url: './banner.jpg' }, caption: 'Stunning visual' })
await sock.sendMessage(jid, { video: { url: './clip.mp4' }, caption: 'High FPS clip' })

// Multi-media Album grouping
await sock.sendMessage(jid, {
  album: [
    { image: { url: './img1.jpg' } },
    { image: { url: './img2.jpg' } },
    { video: { url: './clip.mp4' } }
  ]
})

// Full Sticker Pack (up to 60 items)
await sock.sendMessage(jid, {
  cover: { url: './tray_icon.webp' },
  stickers: [
    { data: { url: './sticker1.webp' }, emojis: ['🔥'] },
    { data: { url: './sticker2.webp' }, emojis: ['🎉'] }
  ],
  name: 'DanuZz Official Stickers',
  publisher: 'DanuZz'
})
```

### Advanced Polls & Quizzes

```javascript
// Fluent Poll Builder
await sock.poll()
  .name('Which backend do you prefer?')
  .options(['PostgreSQL', 'MongoDB', 'Redis', 'SQLite'])
  .multiSelect(1)
  .send(jid)

// Channel Quiz Poll with validated answer
await sock.sendMessage(channelJid, {
  poll: {
    name: 'What year did WhatsApp launch?',
    values: ['2007', '2009', '2011'],
    pollType: 1,
    correctAnswer: '2009'
  }
})
```

### Fake Quoted Previews & Admin Mimic

```javascript
import { createFakeQuoted } from '@dnuzi/baileys'

// Realistic quoted preview injection
const fakeQuoted = createFakeQuoted('Important notice verified.', {
  participant: '1234567890@s.whatsapp.net',
  pushName: 'Administrator'
})

await sock.sendMessage(jid, { text: 'Acknowledged.' }, { quoted: fakeQuoted })

// Mimic participant relay (admin simulation)
await sock.sendAsMimic(jid, { text: 'Broadcast message' }, '1234567890@s.whatsapp.net', { admin: true })
```

<p align="center"><img src="https://raw.githubusercontent.com/dnuzi/mova-npm-media/771b2cfb40aa7aa905214c6ca8e400040bb43b0f/assets/divider.svg" width="100%" height="10" alt=""/></p>

## 🤖 AI Rich Messages

Build structured responses with dynamic markdown, syntax highlighting, and interactive previews:

```javascript
await sock.aiRich()
  .setTitle('⚡ DanuZz AI Assistant')
  .addText('Analyzing system metrics...\nDocumentation: [Click Here](https://dnuz.top)')
  .addImage('https://example.com/graph.png')
  .addCode('javascript', `console.log('Baileys v0.1.4 active');`)
  .addTable([
    ['Metric', 'Score'],
    ['Throughput', '160k msgs/s'],
    ['Status', 'Operational']
  ])
  .addHtml(['<div>Realtime UI View</div>', 'Monitor'])
  .addSuggest(['Re-check', 'Export PDF'])
  .send(jid, { quoted: m })
```

> **Bypass Download:** AI rich messages automatically send with download bypass enabled, ensuring clients render rich media cards without requiring manual tap-to-download.

<p align="center"><img src="https://raw.githubusercontent.com/dnuzi/mova-npm-media/771b2cfb40aa7aa905214c6ca8e400040bb43b0f/assets/divider.svg" width="100%" height="10" alt=""/></p>

## 🎛️ Interactive Messages & A2UI

<details open>
<summary><b>1. Native Flow Buttons</b></summary>

```javascript
await sock.sendMessage(jid, {
  text: 'Select your preferred action:',
  footer: 'Powered by @dnuzi/baileys',
  nativeFlow: [
    { text: '👋 Join Community', id: 'join_btn' },
    { text: '📞 Support Call', call: '+948123456789' },
    { text: '📋 Copy Access Token', copy: 'TOKEN_XYZ987' },
    { text: '🌐 Open Portal', url: 'https://dnuz.top' }
  ]
})
```

</details>

<details>
<summary><b>2. Interactive Carousels</b></summary>

```javascript
await sock.sendMessage(jid, {
  text: 'Explore our latest releases:',
  cards: [
    {
      image: { url: './card1.jpg' },
      title: 'Theme Engine',
      caption: '9 Custom Presets',
      nativeFlow: [{ text: 'Explore', id: 'theme_view' }]
    },
    {
      image: { url: './card2.jpg' },
      title: 'Stealth Targeting',
      caption: 'Device-level routing',
      nativeFlow: [{ text: 'Read Docs', id: 'stealth_view' }]
    }
  ]
})
```

</details>

<details>
<summary><b>3. A2UI Interactive Widgets</b></summary>

```javascript
await sock.sendMessage(jid, {
  text: 'System Settings Panel',
  widget: {
    align: 'center',
    items: [
      { text: 'Server Configuration', variant: 'title' },
      { divider: 'horizontal' },
      { input: 'name', label: 'Bot Display Name', value: 'NexusBot', variant: 'shortText' },
      { choice: ['High', 'Balanced', 'Eco'], label: 'Performance Profile', displayStyle: 'chips' },
      { checkbox: 'Enable Stealth Delivery', value: true },
      { slider: 100, min: 0, value: 80, label: 'Cache Capacity (%)' },
      { button: 'Save Configuration', url: 'https://dnuz.top', variant: 'primary' }
    ]
  }
})
```

</details>

<p align="center"><img src="https://raw.githubusercontent.com/dnuzi/mova-npm-media/771b2cfb40aa7aa905214c6ca8e400040bb43b0f/assets/divider.svg" width="100%" height="10" alt=""/></p>

## 🔍 Number Status & Privacy Controls

Inspect registration status, bans, and appeal capabilities before sending:

```javascript
import { checkStatusWA } from '@dnuzi/baileys'

// Standalone check (no active WhatsApp socket required)
const status = await checkStatusWA('+948123456789')
console.log(status)
// {
//   number: '+948123456789',
//   status: 'registered',
//   isBanned: false,
//   isNeedOfficialWa: false
// }

// Privacy management
await sock.updateLastSeenPrivacy('all')       // 'all' | 'contacts' | 'contact_blacklist' | 'none'
await sock.updateOnlinePrivacy('match_last_seen')
await sock.updateReadReceiptsPrivacy('all')

// Spam report and purge
await sock.reportSpam(spammerJid, { reason: 'spam', block: true, deleteChat: true })
```

<p align="center"><img src="https://raw.githubusercontent.com/dnuzi/mova-npm-media/771b2cfb40aa7aa905214c6ca8e400040bb43b0f/assets/divider.svg" width="100%" height="10" alt=""/></p>

## 📢 Newsletters & Channels

Complete management suite for WhatsApp Channels:

```javascript
// Create channel
const channel = await sock.newsletterCreate('DanuZz Announcements', 'Official updates channel')

// Modify details & permissions
await sock.newsletterUpdateName(channel.id, 'DanuZz Tech Hub')
await sock.newsletterUpdateReactions(channel.id, 'ALL') // 'ALL' | 'BASIC' | 'NONE'

// Broadcast stories & statuses to channel subscribers
await sock.newsletterSendStatus(channel.id, { text: '⚡ New update released!' })

// Global directory search
const results = await sock.newsletterDirectorySearch('tech', { limit: 10 })
```

<p align="center"><img src="https://raw.githubusercontent.com/dnuzi/mova-npm-media/771b2cfb40aa7aa905214c6ca8e400040bb43b0f/assets/divider.svg" width="100%" height="10" alt=""/></p>

## 📞 Voice & Video Calls

Full duplex VoIP support with media playback, playlists, and multi-call dialing:

```javascript
import Voip from '@dnuzi/baileys/voip'

const voip = new Voip(sock, {
  tmpDir: './tmp',
  maxConcurrentCalls: 3
})

// Outbound audio call with song playback
const call = await voip.call('948123456789', './audio.mp3')

// Video call with 720p resolution
await voip.call('948123456789', './video.mp4', '720p')

// Multi-dial (dial several recipients at once)
const results = await voip.callMany(['948111111111', '948222222222'], './announcement.mp3')

// In-call actions
await call.mute(true)
await call.react('🔥')
await call.hangup()
```

<p align="center"><img src="https://raw.githubusercontent.com/dnuzi/mova-npm-media/771b2cfb40aa7aa905214c6ca8e400040bb43b0f/assets/divider.svg" width="100%" height="10" alt=""/></p>

## 🤝 Author & Connect

<div align="center">

<img src="https://img.shields.io/badge/Developed_By-DanuZz-00F7FF?style=for-the-badge&logo=github&logoColor=black"/>
<img src="https://img.shields.io/badge/Organization-MovaNest_Tm-A78BFA?style=for-the-badge&logo=vercel&logoColor=black"/>
<img src="https://img.shields.io/badge/Country-Sri_Lanka-FF4D9D?style=for-the-badge&labelColor=0d1117"/>

<br/><br/>

<a href="https://github.com/dnuzi"><img src="https://img.shields.io/badge/GitHub-dnuzi-ffffff?style=for-the-badge&logo=github&logoColor=black" alt="GitHub"/></a>
<a href="https://dnuz.top"><img src="https://img.shields.io/badge/Portfolio-dnuz.top-A78BFA?style=for-the-badge&logo=googlechrome&logoColor=black" alt="Portfolio"/></a>
<a href="https://www.movanest.xyz/"><img src="https://img.shields.io/badge/MovaNest-movanest.xyz-00F7FF?style=for-the-badge&logo=vercel&logoColor=black" alt="MovaNest"/></a>
<a href="mailto:danuz.dev@gmail.com"><img src="https://img.shields.io/badge/Gmail-danuz.dev@gmail.com-FF4D9D?style=for-the-badge&logo=gmail&logoColor=black" alt="Email"/></a>

<br/><br/>

### 🙏 Credits

Built upon the core foundation of **[Baileys](https://github.com/WhiskeySockets/Baileys)** by **[@WhiskeySockets](https://github.com/WhiskeySockets)**.  
Protocol Buffer definitions from [`wa-proto`](https://github.com/wppconnect-team/wa-proto) by [WPP Connect](https://github.com/wppconnect-team).  
Continuous enhancements, chat theme architecture, stealth targeting, and performance tuning by **[DanuZz](https://dnuz.top)** (MovaNest).

<br/>

<sub>Released under the [MIT License](https://opensource.org/licenses/MIT). Built with ❤️ for the global WhatsApp developer ecosystem.</sub>

</div>
