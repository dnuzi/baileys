# 🌟 @dnuzi/baileys

[![npm version](https://badge.fury.io/js/@dnuzi%2Fbaileys.svg)](https://badge.fury.io/js/@dnuzi/baileys)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Node.js Version](https://img.shields.io/node/v/@dnuzi/baileys.svg)](https://nodejs.org/)
[![Downloads](https://img.shields.io/npm/dm/@dnuzi/baileys.svg)](https://npmjs.com/package/@dnuzi/baileys)

<p align="center">
  <img src="https://github.com/dnuzi/mova-npm-media/blob/main/baileyz.gif" alt="@dnuzi/baileys Thumbnail" width="500" />
</p>

**@dnuzi/baileys** is a powerful, lightweight, and actively maintained fork of Baileys — a WebSocket-based Node.js library for seamless WhatsApp automation. It delivers high performance without browser dependencies and includes many enhancements for modern WhatsApp features.

Ideal for bots, customer service tools, interactive automations, e-commerce, and more.

### ⚙️ Key Enhancements

- **Advanced Pairing**: Custom alphanumeric pairing codes with improved reliability.
- **Rich Interactive Messages**: Buttons, lists, native flows, carousels, limited-time offers, polls, events, and more.
- **Media & Albums**: Full album (carousel) support, HD profile pics, thumbnails, buffer-only documents.
- **Newsletter/Channel Tools**: Create, update, react, and manage WhatsApp Channels.
- **Extra Message Types**: Group status, AI labels, view-once variants, external ad replies, payment messages, sticker packs, and raw proto support.
- **Utilities**: `findUserId`, custom pairing, better session management, and more.
- **Multi-Device Ready** with stable reconnection.

> **Developer**: [@DanuZz](https://danuzz.movanest.xyz)  
> **Repository**: [npmjs.com/package/@dnuzi/baileys](https://npmjs.com/package/@dnuzi/baileys)

---

## 🚀 Installation

```bash
npm install @dnuzi/baileys
# or
yarn add @dnuzi/baileys
# or
pnpm add @dnuzi/baileys
```

**Requirements**: Node.js ≥ 20.x  
Recommended: `pino`, `@hapi/boom`, `delay` (built-in).

---

## 🔧 Quick Start

```javascript
import { makeWASocket, delay, DisconnectReason, useMultiFileAuthState } from '@dnuzi/baileys';
import { Boom } from '@hapi/boom';
import pino from 'pino';

const logger = pino({ level: 'silent' });

const connectToWhatsApp = async () => {
  const { state, saveCreds } = await useMultiFileAuthState('auth_info_baileys');

  const sock = makeWASocket({
    logger,
    auth: state,
    printQRInTerminal: false,
    syncFullHistory: false,
  });

  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', (update) => {
    const { connection, lastDisconnect } = update;

    if (connection === 'close') {
      const shouldReconnect = new Boom(lastDisconnect?.error)?.output?.statusCode !== DisconnectReason.loggedOut;
      console.log('Connection closed due to', lastDisconnect?.error, '— reconnecting:', shouldReconnect);
      if (shouldReconnect) connectToWhatsApp();
    } else if (connection === 'open') {
      console.log('✅ Connected to WhatsApp');
    }
  });

  // Generate pairing code on first connection
  sock.ev.on('connection.update', async (update) => {
    if (update.connection === 'connecting' && !sock.authState.creds.registered) {
      await delay(1500);
      const code = await sock.requestPairingCode('94XXXXXXXXXX'); // Your number with country code, no '+'
      console.log('🔗 Pairing Code:', code);
    }
  });

  // Example message handler
  sock.ev.on('messages.upsert', async ({ messages }) => {
    for (const m of messages) {
      if (!m.message) continue;
      const jid = m.key.remoteJid;
      await sock.sendMessage(jid, { text: '👋 Hello from @dnuzi/baileys!' });
    }
  });

  return sock;
};

connectToWhatsApp();
```

---

## 📖 All Examples (Click to Expand)

### 📬 Basic Text, Mention, Reaction, Location & Poll

<details>
<summary>Click to view basic messaging examples</summary>

```javascript
// Text message
await sock.sendMessage(jid, { text: '👋 Hello from @dnuzi/baileys' }, { quoted: m });

// Mention
await sock.sendMessage(jid, {
  text: 'Hello @628123456789',
  mentions: ['628123456789@s.whatsapp.net']
});

// Mention All
await sock.sendMessage(jid, {
  text: 'Hello everyone!',
  mentionAll: true
});

// Reaction
await sock.sendMessage(jid, {
  react: { key: m.key, text: '❤️' }
});

// Location
await sock.sendMessage(jid, {
  location: {
    degreesLatitude: 37.422,
    degreesLongitude: -122.084,
    name: 'Googleplex'
  }
});

// Poll
await sock.sendMessage(jid, {
  poll: {
    name: 'Favorite Color?',
    values: ['Red', 'Blue', 'Green'],
    selectableCount: 1
  }
});
```
</details>

### 🖼️ Media Messages (Image, Video, Audio, Sticker, Album)

<details>
<summary>Click to view media sending examples</summary>

```javascript
// Image
await sock.sendMessage(jid, {
  image: { url: './image.jpg' },
  caption: 'Beautiful image'
});

// Video
await sock.sendMessage(jid, {
  video: { url: './video.mp4' },
  caption: 'Cool video',
  gifPlayback: false
});

// Sticker
await sock.sendMessage(jid, {
  sticker: { url: './sticker.webp' }
});

// Audio / Voice Note
await sock.sendMessage(jid, {
  audio: { url: './audio.mp3' },
  ptt: true // true = voice note
});

// Album (Carousel)
await sock.sendMessage(jid, {
  album: [
    { image: { url: './pic1.jpg' }, caption: 'Photo 1' },
    { video: { url: './clip.mp4' }, caption: 'Video 1' }
  ]
});
```
</details>

### 👉🏻 Interactive Messages (Buttons, List, Native Flow, Carousel)

<details>
<summary>Click to view interactive message examples</summary>

```javascript
// Simple Buttons
await sock.sendMessage(jid, {
  text: 'Choose one:',
  footer: '@dnuzi/baileys',
  buttons: [
    { text: 'Click Me', id: 'btn1' },
    { text: 'Visit Site', id: 'btn2' }
  ]
});

// List (works best in private chats)
await sock.sendMessage(jid, {
  text: 'Select option',
  footer: '@dnuzi/baileys',
  buttonText: 'Select',
  sections: [{
    title: 'Menu',
    rows: [{ title: 'Option A', rowId: 'opt1' }]
  }]
});

// Advanced Interactive with Native Flow + Carousel
await sock.sendMessage(jid, {
  text: 'Explore options',
  footer: '@dnuzi/baileys',
  cards: [ /* array of card objects with image, caption, nativeFlow */ ]
});
```
</details>

### 💳 Payment & Product Messages

<details>
<summary>Click to view payment & product examples</summary>

```javascript
// Request Payment
await sock.sendMessage(jid, {
  requestPaymentFrom: 'recipient@s.whatsapp.net',
  amount: 49900,
  currency: 'USD'
});

// Product Message
await sock.sendMessage(jid, {
  image: { url: './prod.jpg' },
  product: { title: 'Baileyz Enterprise' },
  businessOwnerJid: '0@s.whatsapp.net'
});
```
</details>

### 📣 Newsletter / Channel Management

<details>
<summary>Click to view newsletter examples</summary>

```javascript
// Create newsletter
await sock.newsletterCreate('My Channel');

// Update description
await sock.newsletterUpdateDescription('1234XXXX@newsletter', 'Daily updates!');

// React to channel message
await sock.newsletterReactMessage('1234XXXX@newsletter', '192', '💜');

// Get subscribed newsletters
const newsletters = await sock.newsletterSubscribed();
```
</details>

### 👥 Group Management

<details>
<summary>Click to view group examples</summary>

```javascript
// Create group
const group = await sock.groupCreate('My Group', ['94XXXXXXXXXX@s.whatsapp.net']);

// Add member
await sock.groupParticipantsUpdate(group.id, ['number@s.whatsapp.net'], 'add');

// Update subject / description / picture
await sock.groupUpdateSubject(group.id, 'New Name');
await sock.groupUpdateDescription(group.id, 'Group description');
await sock.updateProfilePicture(group.id, { url: './photo.jpg' });
```
</details>

### 🔧 Utility & Special Features

<details>
<summary>Click to view utility examples</summary>

```javascript
// Custom Pairing Code
const code = await sock.requestPairingCode('94XXXXXXXXXX', 'THANKUU1');
console.log('Pairing Code:', code);

// Find User ID (PN <-> LID)
const ids = await sock.findUserId('94XXXXXXXXXX@s.whatsapp.net');
console.log(ids);

// AI Label
await sock.sendMessage(jid, {
  text: 'AI generated message',
  ai: true
});

// Group Status Message
await sock.sendMessage(jid, {
  groupStatus: true,
  image: { url: './status.jpg' },
  caption: 'Group update!'
});

// External Ad Reply
await sock.sendMessage(jid, {
  text: 'Check this out',
  externalAdReply: {
    title: 'Special Offer',
    thumbnail: fs.readFileSync('./thumb.jpg')
  }
});
```
</details>

### 📊 More Advanced Message Types (View Once, Ephemeral, Raw, etc.)

<details>
<summary>Click to view advanced wrappers</summary>

```javascript
// View Once
await sock.sendMessage(jid, {
  image: { url: './secret.jpg' },
  viewOnce: true
});

// Ephemeral
await sock.sendMessage(jid, {
  text: 'This will disappear',
  ephemeral: true
});

// Raw (manual proto)
await sock.sendMessage(jid, {
  extendedTextMessage: { text: 'Custom message' },
  raw: true
});
```
</details>

---

## 🚀 Why @dnuzi/baileys?

- **High Stability** — Fixed pairing and reconnection issues.
- **Feature-Rich** — Many extensions not available in the base library.
- **Developer Friendly** — Clean API, TypeScript support, and modular design.
- **Production Proven** — Powers real-world bots and services.

**Built with ❤️** for the WhatsApp automation community.

---

## 📄 License
MIT © [@DanuZz](https://danuzz.movanest.xyz)

## 📞 Support & Contact
- **Website**: [MovaNest](https://www.movanest.xyz)
- **Developer**: [@DanuZz](https://danuzz.movanest.xyz)

Let's automate the future together! 🚀
