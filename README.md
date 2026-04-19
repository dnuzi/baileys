# @dnuzi/baileys

[![npm version](https://badge.fury.io/js/@dnuzi%2Fbaileys.svg)](https://badge.fury.io/js/@dnuzi/baileys)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Node.js Version](https://img.shields.io/node/v/@dnuzi/baileys.svg)](https://nodejs.org/)
[![Downloads](https://img.shields.io/npm/dm/@dnuzi/baileys.svg)](https://npmjs.com/package/@dnuzi/baileys)

<p align="center">
  <img src="https://github.com/dnuzi/mova-npm-media/blob/main/Electric%20energy%20in%20black%20and%20white.png" alt="@dnuzi/baileys" width="500" />
</p>

**@dnuzi/baileys** is a cutting-edge, open-source Node.js library for seamless WhatsApp automation and integration. Built on WebSocket technology, it bypasses browser dependencies to deliver lightweight, high-performance connections. Ideal for developers crafting bots, chat automations, customer service platforms, and dynamic communication tools.

> **Developer**: [@DanuZz](https://danuzz.movanest.xyz) | **Package**: [npmjs.com/package/@dnuzi/baileys](https://npmjs.com/package/@dnuzi/baileys)

---

## ⚙️ Changes from Upstream

### 🛠️ Internal Adjustments
- 🖼️ Fixed an issue where media could not be sent to newsletters due to an upstream issue.
- 📁 Reintroduced `makeInMemoryStore` with a minimal ESM adaptation and small adjustments for Baileys v7.
- 📦 Switched FFmpeg execution from `exec` to `spawn` for safer process handling.
- 🗃️ Added `@napi-rs/image` as a supported image processing backend in `getImageProcessingLibrary()`.

### 📨 Message Handling & Compatibility
- 👉 Added support for sending interactive message types (button, list, interactive, template, carousel).
- 📩 Added support for:
  - Album messages
  - Group status messages
  - Status mention messages
  - Sticker pack messages
  - Event messages **[NEW]**
  - Rich response messages **[NEW]**
  - Messages with code blocks **[NEW]**
  - Messages with tables **[NEW]**
  - Poll update messages **[NEW]**
  - Button/list/flow response messages **[NEW]**
  - Several payment-related messages (request payment, payment invite, order, invoice)
- 📰 Simplified sending messages with ad thumbnails via `externalAdReply` without requiring manual `contextInfo`.

### 🧩 Additional Message Options
- 👁️ Added optional boolean flags: `ai`, `mentionAll` **[NEW]**, `ephemeral`, `groupStatus`, `viewOnce`, `viewOnceV2`, `viewOnceV2Extension`, `interactiveAsTemplate`, `secureMetaServiceLabel` **[NEW]**, `raw`.

---

## 🚀 Installation

```bash
# npm
npm install @dnuzi/baileys

# yarn
yarn add @dnuzi/baileys

# pnpm
pnpm add @dnuzi/baileys
```

Via `package.json`:

```json
{
  "dependencies": {
    "@dnuzi/baileys": "latest"
  }
}
```

**Requirements**: Node.js ≥ 20.x

---

## 🧩 Import (ESM & CJS)

```javascript
// ESM
import { makeWASocket } from '@dnuzi/baileys'

// CJS (tested and working on Node.js 24 ✅)
const { makeWASocket } = require('@dnuzi/baileys')
```

---

## 🌐 Connect to WhatsApp

```javascript
import { makeWASocket, delay, DisconnectReason, useMultiFileAuthState } from '@dnuzi/baileys'
import { Boom } from '@hapi/boom'
import pino from 'pino'

const myPhoneNumber = '6288888888888'
const logger = pino({ level: 'silent' })

const connectToWhatsApp = async () => {
  const { state, saveCreds } = await useMultiFileAuthState('session')

  const sock = makeWASocket({ logger, auth: state })

  sock.ev.on('creds.update', saveCreds)

  sock.ev.on('connection.update', async (update) => {
    const { connection, lastDisconnect } = update
    if (connection === 'connecting' && !sock.authState.creds.registered) {
      await delay(1500)
      const code = await sock.requestPairingCode(myPhoneNumber)
      console.log('🔗 Pairing code:', code)
    } else if (connection === 'close') {
      const shouldReconnect = new Boom(lastDisconnect?.error)?.output?.statusCode !== DisconnectReason.loggedOut
      console.log('⚠️ Connection closed, reconnecting:', shouldReconnect)
      if (shouldReconnect) connectToWhatsApp()
    } else if (connection === 'open') {
      console.log('✅ Successfully connected to WhatsApp')
    }
  })

  sock.ev.on('messages.upsert', async ({ messages }) => {
    for (const message of messages) {
      if (!message.message) continue
      console.log('🔔 Got new message:', message)
      await sock.sendMessage(message.key.remoteJid, { text: '👋🏻 Hello world' })
    }
  })
}

connectToWhatsApp()
```

---

## 🗄️ Implementing a Data Store

> [!CAUTION]
> Keeping an entire chat history in memory can lead to excessive RAM usage. Build your own data store for production.

```javascript
import { makeWASocket, makeInMemoryStore, useMultiFileAuthState } from '@dnuzi/baileys'
import pino from 'pino'

const storePath = './store.json'
const logger = pino({ level: 'silent' })

const connectToWhatsApp = async () => {
  const { state, saveCreds } = await useMultiFileAuthState('session')
  const sock = makeWASocket({ logger, auth: state })

  const store = makeInMemoryStore({ logger, socket: sock })
  store.bind(sock.ev)

  sock.ev.on('creds.update', saveCreds)

  sock.ev.on('chats.upsert', () => {
    console.log('✉️ Got chats', store.chats.all())
  })

  sock.ev.on('contacts.upsert', () => {
    console.log('👥 Got contacts', Object.values(store.contacts))
  })

  // Read store from file on startup
  store.readFromFile(storePath)

  // Auto-save every 3 minutes
  setInterval(() => store.writeToFile(storePath), 180000)
}

connectToWhatsApp()
```

---

## 🪪 WhatsApp IDs (JID) Formats

| Type | Format |
|------|--------|
| Private chat | `19999999999@s.whatsapp.net` |
| LID | `12699999999@lid` |
| Group | `123456789-123345@g.us` |
| Meta AI | `11111111111@bot` |
| Broadcast | `[timestamp]@broadcast` |
| Stories | `status@broadcast` |
| Newsletter | `1234XXXX@newsletter` |

---

## ✉️ Sending Messages

### 🔠 Text

```javascript
sock.sendMessage(jid, {
  text: '👋🏻 Hello'
}, {
  quoted: message
})
```

### 🔔 Mention

```javascript
// Regular mention
sock.sendMessage(jid, {
  text: '👋🏻 Hello @628123456789',
  mentions: ['628123456789@s.whatsapp.net']
}, {
  quoted: message
})

// Mention all (no JIDs needed)
sock.sendMessage(jid, {
  text: '👋🏻 Hello @all',
  mentionAll: true
}, {
  quoted: message
})
```

### 😁 Reaction

```javascript
sock.sendMessage(jid, {
  react: {
    key: message.key,
    text: '✨'
  }
})
```

### 📌 Pin Message

```javascript
sock.sendMessage(jid, {
  pin: message.key,
  time: 86400, // 86400 (1d), 604800 (7d), 2592000 (30d)
  type: 1      // 0 to unpin
})
```

### 👤 Contact

```javascript
const vcard = 'BEGIN:VCARD\n'
            + 'VERSION:3.0\n'
            + 'FN:Lia Wynn\n'
            + 'ORG:Waitress;\n'
            + 'TEL;type=CELL;type=VOICE;waid=628123456789:+62 8123 4567 89\n'
            + 'END:VCARD'

sock.sendMessage(jid, {
  contacts: {
    displayName: 'Lia',
    contacts: [{ vcard }]
  }
}, {
  quoted: message
})
```

### 📍 Location

```javascript
sock.sendMessage(jid, {
  location: {
    degreesLatitude: 24.121231,
    degreesLongitude: 55.1121221,
    name: '👋🏻 I am here'
  }
}, {
  quoted: message
})
```

### 🗓️ Event

```javascript
sock.sendMessage(jid, {
  event: {
    name: '🎶 Meet & Mingle Party',
    description: 'Meet & Mingle Party is a fun, casual gathering to connect, chat, and build new relationships within the community.',
    call: 'audio', // Or "video", this field is optional
    startDate: new Date(Date.now() + 3600000),
    endDate: new Date(Date.now() + 28800000),
    isCancelled: false,       // Optional
    isScheduleCall: false,    // Optional
    extraGuestsAllowed: false, // Optional
    location: {
      name: 'Jakarta',
      degreesLatitude: -6.2,
      degreesLongitude: 106.8
    }
  }
}, {
  quoted: message
})
```

### 📊 Polls

```javascript
// Regular poll
sock.sendMessage(jid, {
  poll: {
    name: '🔥 Voting time',
    values: ['Yes', 'No'],
    selectableCount: 1,
    toAnnouncementGroup: false
  }
}, {
  quoted: message
})

// Quiz (newsletter only)
sock.sendMessage('1211111111111@newsletter', {
  poll: {
    name: '🔥 Quiz',
    values: ['Yes', 'No'],
    correctAnswer: 'Yes',
    pollType: 1
  }
})

// Poll result
sock.sendMessage(jid, {
  pollResult: {
    name: '📝 Poll Result',
    votes: [
      { name: 'Nice', voteCount: 10 },
      { name: 'Nah', voteCount: 2 }
    ],
    pollType: 0 // 1 for quiz
  }
})

// Poll update
sock.sendMessage(jid, {
  pollUpdate: {
    metadata: {},
    key: message.key,
    vote: {
      enclv: /* <Buffer> */,
      encPayload: /* <Buffer> */
    }
  }
}, {
  quoted: message
})
```

### 💭 Response

```javascript
// Using buttonsResponseMessage
sock.sendMessage(jid, {
  type: 'plain',
  buttonReply: {
    id: '#Menu',
    displayText: '✨ Interesting Menu'
  }
}, {
  quoted: message
})

// Using interactiveResponseMessage
sock.sendMessage(jid, {
  flowReply: {
    format: 0,
    text: '💭 Response',
    name: 'menu_options',
    paramsJson: JSON.stringify({
      id: '#Menu',
      description: '✨ Interesting Menu'
    })
  }
}, {
  quoted: message
})

// Using listResponseMessage
sock.sendMessage(jid, {
  listReply: {
    title: '📄 See More',
    description: '✨ Interesting Menu',
    id: '#Menu'
  }
}, {
  quoted: message
})

// Using templateButtonReplyMessage
sock.sendMessage(jid, {
  type: 'template',
  buttonReply: {
    id: '#Menu',
    displayText: '✨ Interesting Menu',
    index: 1
  }
}, {
  quoted: message
})
```

---

## 📁 Sending Media Messages

> [!NOTE]
> For media, you can pass a `Buffer`, `{ stream: Readable }`, or `{ url: string }` (local path or HTTP URL).

### 🖼️ Image

```javascript
sock.sendMessage(jid, {
  image: { url: './path/to/image.jpg' },
  caption: '🔥 Superb'
}, {
  quoted: message
})
```

### 🎥 Video

```javascript
sock.sendMessage(jid, {
  video: { url: './path/to/video.mp4' },
  gifPlayback: false, // true → send as GIF
  ptv: false,         // true → Picture-in-Picture
  caption: '🔥 Superb'
}, {
  quoted: message
})
```

### 📃 Sticker

```javascript
sock.sendMessage(jid, {
  sticker: { url: './path/to/sticker.webp' }
}, {
  quoted: message
})
```

### 💽 Audio

```javascript
sock.sendMessage(jid, {
  audio: { url: './path/to/audio.mp3' },
  ptt: false // true → Voice Note
}, {
  quoted: message
})
```

### 🖼️ Album (Image & Video)

```javascript
sock.sendMessage(jid, {
  album: [{
    image: { url: './path/to/image.jpg' },
    caption: '1st image'
  }, {
    video: { url: './path/to/video.mp4' },
    caption: '1st video'
  }, {
    image: { url: './path/to/image.jpg' },
    caption: '2nd image'
  }, {
    video: { url: './path/to/video.mp4' },
    caption: '2nd video'
  }]
}, {
  quoted: message
})
```

### 📦 Sticker Pack

> [!IMPORTANT]
> If `sharp` or `@napi-rs/image` is not installed, `cover` and `stickers` must already be in WebP format.

```javascript
sock.sendMessage(jid, {
  cover: { url: './path/to/cover.webp' },
  stickers: [
    { data: { url: './path/to/s1.webp' } },
    { data: { url: './path/to/s2.webp' } },
    { data: { url: './path/to/s3.webp' } }
  ],
  name: '📦 My Sticker Pack',
  publisher: '🌟 Lia Wynn',
  description: '@dnuzi/baileys'
}, {
  quoted: message
})
```

### 🎞️ Status Mention

```javascript
sock.sendMessage([jidA, jidB, jidC], {
  text: 'Hello! 👋🏻'
})
```

---

## 👉 Sending Interactive Messages

### 1️⃣ Buttons

```javascript
// Simple buttons
sock.sendMessage(jid, {
  text: '👆🏻 Buttons!',
  footer: '@dnuzi/baileys',
  buttons: [{
    text: '👋🏻 SignUp',
    id: '#SignUp'
  }]
}, {
  quoted: message
})

// Buttons with media & native flow sections
sock.sendMessage(jid, {
  image: { url: './path/to/image.jpg' },
  caption: '👆🏻 Buttons and Native Flow!',
  footer: '@dnuzi/baileys',
  buttons: [{
    text: '👋🏻 Rating',
    id: '#Rating'
  }, {
    text: '📋 Select',
    sections: [{
      title: '✨ Section 1',
      rows: [{
        header: '',
        title: '💭 Secret Ingredient',
        description: '',
        id: '#SecretIngredient'
      }]
    }, {
      title: '✨ Section 2',
      highlight_label: '🔥 Popular',
      rows: [{
        header: '',
        title: '🏷️ Coupon',
        description: '',
        id: '#CouponCode'
      }]
    }]
  }]
}, {
  quoted: message
})
```

### 2️⃣ List

> [!NOTE]
> List messages only work in private chat (`@s.whatsapp.net`).

```javascript
sock.sendMessage(jid, {
  text: '📋 List!',
  footer: '@dnuzi/baileys',
  buttonText: '📋 Select',
  title: '👋🏻 Hello',
  sections: [{
    title: '🚀 Menu 1',
    rows: [{
      title: '✨ AI',
      description: '',
      rowId: '#AI'
    }]
  }, {
    title: '🌱 Menu 2',
    rows: [{
      title: '🔍 Search',
      description: '',
      rowId: '#Search'
    }]
  }]
}, {
  quoted: message
})
```

### 3️⃣ Interactive (Native Flow)

```javascript
sock.sendMessage(jid, {
  image: { url: './path/to/image.jpg' },
  caption: '🗄️ Interactive!',
  footer: '@dnuzi/baileys',
  optionText: '👉🏻 Select Options',   // wraps all native flow into a single list
  optionTitle: '📄 Select Options',
  offerText: '🏷️ Newest Coupon!',
  offerCode: '@dnuzi/baileys',
  offerUrl: 'https://npmjs.com/package/@dnuzi/baileys',
  offerExpiration: Date.now() + 3_600_000,
  nativeFlow: [{
    text: '👋🏻 Greeting',
    id: '#Greeting'
  }, {
    text: '📞 Call',
    call: '628123456789'
  }, {
    text: '📋 Copy',
    copy: '@dnuzi/baileys'
  }, {
    text: '🌐 Source',
    url: 'https://npmjs.com/package/@dnuzi/baileys'
  }, {
    text: '📋 Select',
    sections: [{
      title: '✨ Section 1',
      rows: [{ header: '', title: '🏷️ Coupon', description: '', id: '#CouponCode' }]
    }, {
      title: '✨ Section 2',
      highlight_label: '🔥 Popular',
      rows: [{ header: '', title: '💭 Secret Ingredient', description: '', id: '#SecretIngredient' }]
    }]
  }],
  interactiveAsTemplate: false
}, {
  quoted: message
})
```

### 4️⃣ Carousel

```javascript
sock.sendMessage(jid, {
  text: '🗂️ Interactive with Carousel!',
  footer: '@dnuzi/baileys',
  cards: [{
    image: { url: './path/to/image.jpg' },
    caption: '🖼️ Image 1',
    footer: '🏷️ Pinterest',
    nativeFlow: [{
      text: '🌐 Source',
      url: 'https://npmjs.com/package/@dnuzi/baileys'
    }]
  }, {
    image: { url: './path/to/image.jpg' },
    caption: '🖼️ Image 2',
    footer: '🏷️ Pinterest',
    offerText: '🏷️ New Coupon!',
    offerCode: '@dnuzi/baileys',
    offerUrl: 'https://npmjs.com/package/@dnuzi/baileys',
    offerExpiration: Date.now() + 3_600_000,
    nativeFlow: [{
      text: '🌐 Source',
      url: 'https://npmjs.com/package/@dnuzi/baileys'
    }]
  }, {
    image: { url: './path/to/image.jpg' },
    caption: '🖼️ Image 3',
    footer: '🏷️ Pinterest',
    optionText: '👉🏻 Select Options',
    optionTitle: '📄 Select Options',
    offerText: '🏷️ New Coupon!',
    offerCode: '@dnuzi/baileys',
    offerExpiration: Date.now() + 3_600_000,
    nativeFlow: [{
      text: '🛒 Product',
      id: '#Product'
    }, {
      text: '🌐 Source',
      url: 'https://npmjs.com/package/@dnuzi/baileys'
    }]
  }]
}, {
  quoted: message
})
```

### 5️⃣ Hydrated Template

```javascript
sock.sendMessage(jid, {
  title: '👋🏻 Hello',
  image: { url: './path/to/image.jpg' },
  caption: '🫙 Template!',
  footer: '@dnuzi/baileys',
  templateButtons: [{
    text: '👉🏻 Tap Here',
    id: '#Order'
  }, {
    text: '🌐 Source',
    url: 'https://npmjs.com/package/@dnuzi/baileys'
  }, {
    text: '📞 Call',
    call: '628123456789'
  }]
}, {
  quoted: message
})
```

---

## ✨ Rich & Structured Messages

### ✨ Rich Response

> [!NOTE]
> `richResponse[]` is a representation of `submessages[]` inside `richResponseMessage`. You can still use the original `submessages[]` field directly — the helper below is optional.

```javascript
sock.sendMessage(jid, {
  richResponse: [{
    text: 'Example Usage',
  }, {
    language: 'javascript',
    code: [{
      highlightType: 0,
      codeContent: 'console.log("Hello, World!")'
    }]
  }, {
    text: 'Pretty simple, right?\n'
  }, {
    text: 'Comparison between Node.js, Bun, and Deno',
  }, {
    title: 'Runtime Comparison',
    table: [{
      isHeading: true,
      items: ['', 'Node.js', 'Bun', 'Deno']
    }, {
      isHeading: false,
      items: ['Engine', 'V8 (C++)', 'JavaScriptCore (C++)', 'V8 (C++)']
    }, {
      isHeading: false,
      items: ['Performance', '4/5', '5/5', '4/5']
    }]
  }, {
    text: 'Does this help clarify the differences?'
  }]
})
```

### 🧾 Message with Code Block

```javascript
sock.sendMessage(jid, {
  headerText: '## Example Usage',
  contentText: '---',
  code: 'console.log("Hello, World!")',
  language: 'javascript',
  footerText: 'Pretty simple, right?'
})
```

### 📋 Message with Table

```javascript
sock.sendMessage(jid, {
  headerText: '## Comparison between Node.js, Bun, and Deno',
  contentText: '---',
  title: 'Runtime Comparison',
  table: [
    ['', 'Node.js', 'Bun', 'Deno'],
    ['Engine', 'V8 (C++)', 'JavaScriptCore (C++)', 'V8 (C++)'],
    ['Performance', '4/5', '5/5', '4/5']
  ],
  footerText: 'Does this help clarify the differences?'
})
```

---

## 💳 Sending Payment Messages

### 1️⃣ Payment Invite

```javascript
sock.sendMessage(jid, {
  paymentInviteServiceType: 3 // 1, 2, or 3
})
```

### 2️⃣ Invoice

> [!NOTE]
> Invoice messages are not supported yet.

```javascript
sock.sendMessage(jid, {
  image: { url: './path/to/image.jpg' },
  invoiceNote: '🏷️ Invoice'
})
```

### 3️⃣ Order

```javascript
sock.sendMessage(jid, {
  orderText: '🛍️ Order',
  thumbnail: fs.readFileSync('./path/to/image.jpg') // Must be Buffer
}, {
  quoted: message
})
```

### 4️⃣ Product

```javascript
sock.sendMessage(jid, {
  image: { url: './path/to/image.jpg' },
  product: {
    title: '🛒 My Product'
  },
  businessOwnerJid: '0@s.whatsapp.net' // Required
})
```

### 5️⃣ Request Payment

```javascript
sock.sendMessage(jid, {
  text: '💳 Request Payment',
  requestPaymentFrom: '0@s.whatsapp.net'
})
```

---

## 👁️ Other Message Options

### 1️⃣ AI Label

> [!NOTE]
> Only works in private chat (`@s.whatsapp.net`).

```javascript
sock.sendMessage(jid, {
  image: { url: './path/to/image.jpg' },
  caption: '🤖 AI Labeled!',
  ai: true
}, {
  quoted: message
})
```

### 2️⃣ Ephemeral

```javascript
sock.sendMessage(jid, {
  image: { url: './path/to/image.jpg' },
  caption: '👁️ Ephemeral',
  ephemeral: true
})
```

### 3️⃣ External Ad Reply

```javascript
sock.sendMessage(jid, {
  text: '📰 External Ad Reply',
  externalAdReply: {
    title: '📝 Did you know?',
    body: '❓ I dont know',
    thumbnail: fs.readFileSync('./path/to/image.jpg'), // Buffer
    largeThumbnail: false,
    url: 'https://npmjs.com/package/@dnuzi/baileys'
  }
}, {
  quoted: message
})
```

### 4️⃣ Group Status

> [!NOTE]
> Only works in group chat (`@g.us`).

```javascript
sock.sendMessage(jid, {
  image: { url: './path/to/image.jpg' },
  caption: '👥 Group Status!',
  groupStatus: true
})
```

### 5️⃣ Raw

```javascript
sock.sendMessage(jid, {
  extendedTextMessage: {
    text: '📃 Built manually from scratch using the raw WhatsApp proto structure',
    contextInfo: {
      externalAdReply: {
        title: '@dnuzi/baileys',
        thumbnail: fs.readFileSync('./path/to/image.jpg'),
        sourceApp: 'whatsapp',
        showAdAttribution: true,
        mediaType: 1
      }
    }
  },
  raw: true
}, {
  quoted: message
})
```

### 6️⃣ Secure Meta Service Label

```javascript
sock.sendMessage(jid, {
  text: 'Just a label!',
  secureMetaServiceLabel: true
})
```

### 7️⃣ View Once

```javascript
sock.sendMessage(jid, {
  image: { url: './path/to/image.jpg' },
  caption: '👁️ View Once',
  viewOnce: true
})
```

### 8️⃣ View Once V2

```javascript
sock.sendMessage(jid, {
  image: { url: './path/to/image.jpg' },
  caption: '👁️ View Once V2',
  viewOnceV2: true
})
```

### 9️⃣ View Once V2 Extension

```javascript
sock.sendMessage(jid, {
  image: { url: './path/to/image.jpg' },
  caption: '👁️ View Once V2 Extension',
  viewOnceV2Extension: true
})
```

---

## 🧰 Additional Utilities

### 🏷️ Find User ID (JID / LID)

> [!NOTE]
> The ID must contain numbers only (no `+`, `()`, or `-`) and must include the country code.

```javascript
// By phone number
const ids = await sock.findUserId('6281111111111@s.whatsapp.net')

// By LID
const ids = await sock.findUserId('43411111111111@lid')

console.log(ids)
// Output:
// { phoneNumber: '6281111111111@s.whatsapp.net', lid: '43411111111111@lid' }
// On failure: { phoneNumber: '...', lid: 'id-not-found' }
```

### 🔑 Custom Pairing Code

> [!NOTE]
> Phone number must contain numbers only, no `+`, `()`, or `-`.

```javascript
const phoneNumber = '6281111111111'
const customPairingCode = 'STARFALL'

await sock.requestPairingCode(phoneNumber, customPairingCode)
console.log('🔗 Pairing code:', customPairingCode)
```

### 🖼️ Image Processing

> [!NOTE]
> Automatically uses the best available image processing library: `sharp`, `@napi-rs/image`, or `jimp`.

```javascript
import { getImageProcessingLibrary } from '@dnuzi/baileys'
import { readFile } from 'fs/promises'

const lib = await getImageProcessingLibrary()

const bufferOrFilePath = './path/to/image.jpg'
const width = 512

let output

// If sharp is installed
if (lib.sharp?.default) {
  const img = lib.sharp.default(bufferOrFilePath)
  output = await img.resize(width).jpeg({ quality: 80 }).toBuffer()
}

// If @napi-rs/image is installed
else if (lib.image?.Transformer) {
  // Must be a buffer
  const inputBuffer = Buffer.isBuffer(bufferOrFilePath)
    ? bufferOrFilePath
    : await readFile(bufferOrFilePath)

  const img = new lib.image.Transformer(inputBuffer)
  output = await img.resize(width, undefined, 0).jpeg(50)
}

// If jimp is installed
else if (lib.jimp?.Jimp) {
  const img = await lib.jimp.Jimp.read(bufferOrFilePath)
  output = await img
    .resize({ w: width, mode: lib.jimp.ResizeStrategy.BILINEAR })
    .getBuffer('image/jpeg', { quality: 50 })
}

// Fallback
else {
  throw new Error('No image processing library available')
}

console.log('✅ Process completed!')
console.dir(output, { depth: null })
```

---

## 📣 Newsletter Management

```javascript
// Create
sock.newsletterCreate('@dnuzi/baileys')

// Get info
sock.newsletterMetadata('1231111111111@newsletter')

// Demote admin
sock.newsletterDemote('1231111111111@newsletter', '6281111111111@s.whatsapp.net')

// Change owner
sock.newsletterChangeOwner('1231111111111@newsletter', '6281111111111@s.whatsapp.net')

// Update name & description
sock.newsletterUpdateName('1231111111111@newsletter', '📦 @dnuzi/baileys')
sock.newsletterUpdateDescription('1231111111111@newsletter', '📣 Fresh updates weekly')

// Update / remove photo
sock.newsletterUpdatePicture('1231111111111@newsletter', { url: './image.jpg' })
sock.newsletterRemovePicture('1231111111111@newsletter')

// React to a message
sock.newsletterReactMessage('1231111111111@newsletter', '100', '💛')

// Get all subscribed newsletters
const newsletters = await sock.newsletterSubscribed()
console.dir(newsletters, { depth: null })
```

---

## 👥 Group Management

```javascript
// Create and add participants
sock.groupCreate('@dnuzi/baileys', ['628123456789@s.whatsapp.net'])

// Get info / invite
sock.groupMetadata(jid)
sock.groupInviteCode(jid)
sock.groupRevokeInvite(jid)
sock.groupLeave(jid)
sock.groupAcceptInvite(code)

// Get group info from invite link
const group = await sock.groupGetInviteInfo('https://chat.whatsapp.com/ABC123')
console.log('👥 Got group info from link:', group)

// Members
sock.groupParticipantsUpdate(jid, ['628123456789@s.whatsapp.net'], 'add')
sock.groupParticipantsUpdate(jid, ['628123456789@s.whatsapp.net'], 'remove')
sock.groupParticipantsUpdate(jid, ['628123456789@s.whatsapp.net'], 'promote')
sock.groupParticipantsUpdate(jid, ['628123456789@s.whatsapp.net'], 'demote')

// Info
sock.groupUpdateSubject(jid, '📦 @dnuzi/baileys')
sock.groupUpdateDescription(jid, 'Updated description')
sock.updateProfilePicture(jid, { url: './image.jpg' })
sock.removeProfilePicture(jid)

// Settings
sock.groupSettingUpdate(jid, 'announcement')     // admin only chat
sock.groupSettingUpdate(jid, 'not_announcement') // open chat
sock.groupSettingUpdate(jid, 'locked')           // admin only info edit
sock.groupSettingUpdate(jid, 'unlocked')         // all can edit info
sock.groupMemberAddMode(jid, 'admin_add')        // admin only can add
sock.groupMemberAddMode(jid, 'all_member_add')   // all can add

// Disappearing messages
sock.groupToggleEphemeral(jid, 86400) // enable 1 day
sock.groupToggleEphemeral(jid, 0)     // disable

// Approval mode
sock.groupJoinApprovalMode(jid, 'on')
sock.groupJoinApprovalMode(jid, 'off')

// Fetch all
const groups = await sock.groupFetchAllParticipating()
console.dir(groups, { depth: null })

const invites = await sock.groupGetInviteInfo(code)
console.dir(invites, { depth: null })
```

---

## 📦 Fork Base

> [!NOTE]
> This fork is based on [Baileys (GitHub)](https://github.com/WhiskeySockets/Baileys)

## 📣 Credits

> [!IMPORTANT]
> This fork uses Protocol Buffer definitions maintained by [WPP Connect](https://github.com/wppconnect-team) via [`wa-proto`](https://github.com/wppconnect-team/wa-proto)
>
> All rights belong to the original Baileys maintainers and contributors:
> - [WhiskeySockets/Baileys](https://github.com/WhiskeySockets/Baileys)
> - [purpshell](https://github.com/purpshell)
> - [jlucaso1](https://github.com/jlucaso1)
> - [adiwajshing](https://github.com/adiwajshing)

---

## 📄 License

MIT © [DanuZz](https://danuzz.movanest.xyz) — See [LICENSE](LICENSE) for details.

---

## 📞 Support & Contact

- **Main Site**: [MovaNest](https://www.movanest.xyz)
- **Contact**: [@DanuZz](https://danuzz.movanest.xyz)

**Built with ❤️ for the WhatsApp dev community. Let's automate the future! 🚀**
