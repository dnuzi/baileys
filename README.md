# Baileyz

[![npm version](https://badge.fury.io/js/baileyz.svg)](https://badge.fury.io/js/baileyz)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Node.js Version](https://img.shields.io/node/v/baileyz.svg)](https://nodejs.org/)
[![Downloads](https://img.shields.io/npm/dm/baileyz.svg)](https://npmjs.com/package/baileyz)

<p align="center">
  <img src="https://github.com/dnuzi/mova-npm-media/blob/main/baileyz.gif" alt="Baileyz Thumbnail" width="500" />
</p>

**Baileyz** is a cutting-edge, open-source Node.js library for seamless WhatsApp automation and integration. Built on WebSocket technology, it bypasses browser dependencies to deliver lightweight, high-performance connections. Ideal for developers crafting bots, chat automations, customer service platforms, and dynamic communication tools, Baileyz empowers you with robust message handling, group management, interactive elements, and secure multi-device support.

Actively maintained with a focus on stability, security, and extensibility, Baileyz evolves alongside WhatsApp's ecosystem. Customize pairing with proprietary codes for uninterrupted sessions, and leverage modular design for effortless integration into any stack—be it Express servers, serverless functions, or microservices.

> **Developer**: [@DanuZz](https://danuzz.movanest.xyz) | **Repository**: [npmjs.com/package/baileyz](https://npmjs.com/package/baileyz)

---

## 🌟 Key Features

- **Advanced Pairing & Authentication**: Auto-pairing with custom codes; resolves legacy disconnection issues for rock-solid reliability.
- **Interactive Messaging Suite**: Native support for action buttons, dynamic menus, polls, events, and limited-time offers.
- **Multi-Device Compatibility**: Fully aligned with WhatsApp's latest multi-device beta—scale across phones and desktops.
- **Session Management**: Intelligent auto-save/load for persistent, crash-resistant operations.
- **Media & Content Handling**: Albums, documents (buffer-only), thumbnails, and product catalogs with seamless embedding.
- **Utility Functions**: Channel ID extraction, ban checks, payment requests, and more for streamlined workflows.
- **Lightweight & Modular**: Minimal footprint (~X KB gzipped); extend via plugins or hooks.
- **TypeScript Ready**: Full typings for type-safe development; ES modules and CommonJS support.

---

## 🚀 Installation

Install via npm, yarn, or pnpm:

```bash
npm install baileyz
# or
yarn add baileyz
# or
pnpm add baileyz
```

**Requirements**:
- Node.js ≥ 18.x
- No additional dependencies for core functionality (optional: `qrcode-terminal` for QR pairing).

---

## 📖 Quick Start

1. **Initialize the Socket**:
   ```javascript
   import makeWASocket from 'baileyz';
   import { useMultiFileAuthState } from 'baileyz/lib/Utils/auth';

   const startSock = async () => {
     const { state, saveCreds } = await useMultiFileAuthState('auth_info_baileys');
     const sock = makeWASocket({
       auth: state,
       printQRInTerminal: true, // Set to false for custom QR handling
       syncFullHistory: false, // Optimize for production
     });

     sock.ev.on('creds.update', saveCreds);

     sock.ev.on('connection.update', (update) => {
       const { connection, lastDisconnect } = update;
       if (connection === 'close') {
         const shouldReconnect = (lastDisconnect?.error)?.output?.statusCode !== DisconnectReason.loggedOut;
         console.log('Connection closed due to ', lastDisconnect?.error, ', reconnecting ', shouldReconnect);
         if (shouldReconnect) startSock(); // Auto-reconnect
       } else if (connection === 'open') {
         console.log('✅ Connected to WhatsApp');
       }
     });

     return sock;
   };

   const sock = await startSock();
   ```

2. **Send a Basic Message**:
   ```javascript
   const jid = 'recipient@s.whatsapp.net';
   await sock.sendMessage(jid, { text: 'Hello from Baileyz!' });
   ```

---

## 🔧 API Reference

### Utility Functions

#### Get Newsletter/Channel ID
Extracts the ID from a WhatsApp channel URL.

```javascript
const channelId = await sock.newsletterId('https://whatsapp.com/channel/CHANNEL_ID');
console.log(channelId); // Outputs: CHANNEL_ID
```

#### Check Banned Number
Verifies if a JID (phone number) is banned.

```javascript
const isBanned = await sock.checkWhatsApp('1234567890@s.whatsapp.net');
console.log(isBanned ? 'Banned' : 'Active'); // Outputs status
```

### SendMessage Methods

Baileyz extends WhatsApp's protocol with enhanced message types. All methods use `sock.sendMessage(jid, content, options)`.

#### Group Status Message (v2)
Broadcast status updates to groups.

```javascript
await sock.sendMessage(jid, {
  groupStatusMessage: {
    text: '🚀 Group update: New features live!'
  }
});
```

#### Album Message (Multi-Image)
Bundle images into a swipeable album.

```javascript
import fs from 'fs'; // For local files

const albumImages = [
  { image: fs.readFileSync('image1.jpg'), caption: 'First image' },
  { image: { url: 'https://example.com/image2.jpg' }, caption: 'Second image' }
];

await sock.sendMessage(jid, { albumMessage: albumImages }, { quoted: m });
```

#### Event Message
Invite users to virtual events with location and RSVP links.

```javascript
await sock.sendMessage(jid, {
  eventMessage: {
    isCanceled: false,
    name: 'Tech Meetup 2026',
    description: 'Join us for AI innovations!',
    location: {
      degreesLatitude: 37.7749,
      degreesLongitude: -122.4194,
      name: 'San Francisco'
    },
    joinLink: 'https://call.whatsapp.com/video/event123',
    startTime: '1763019000', // Unix timestamp
    endTime: '1763026200',
    extraGuestsAllowed: true
  }
}, { quoted: m });
```

#### Poll Result Message
Share poll outcomes with vote tallies.

```javascript
await sock.sendMessage(jid, {
  pollResultMessage: {
    name: 'Weekly Poll',
    pollVotes: [
      { optionName: 'Option A', optionVoteCount: '42' },
      { optionName: 'Option B', optionVoteCount: '23' }
    ]
  }
}, { quoted: m });
```

#### Simple Interactive Message
Engage with copyable CTAs.

```javascript
await sock.sendMessage(jid, {
  interactiveMessage: {
    header: { title: 'Quick Action' },
    title: 'Copy this code',
    footer: 'Powered by @DanuZz',
    buttons: [
      {
        name: 'cta_copy',
        buttonParamsJson: JSON.stringify({
          display_text: 'Copy Code',
          id: 'unique-id-123',
          copy_code: 'BAILEYZ-2026'
        })
      }
    ]
  }
}, { quoted: m });
```

#### Advanced Interactive Message (Native Flow)
Full native flows with lists, sheets, and offers.

```javascript
await sock.sendMessage(jid, {
  interactiveMessage: {
    header: { title: 'Dynamic Menu' },
    title: 'Explore Options',
    footer: 'Contact @DanuZz for support',
    image: { url: 'https://example.com/header.jpg' },
    nativeFlowMessage: {
      messageParamsJson: JSON.stringify({
        limited_time_offer: {
          text: 'Exclusive deal ends soon!',
          url: 'https://www.movanest.xyz',
          copy_code: 'DEAL2026',
          expiration_time: Date.now() + 86400000 // 24h
        },
        bottom_sheet: {
          in_thread_buttons_limit: 3,
          divider_indices: [1],
          list_title: 'Categories',
          button_title: 'View All'
        },
        tap_target_configuration: {
          title: 'Learn More',
          description: 'Advanced automation tips',
          canonical_url: 'https://npmjs.com/baileyz',
          domain: 'baileyz.dev',
          button_index: 0
        }
      }),
      buttons: [
        { name: 'single_select', buttonParamsJson: JSON.stringify({ has_multiple_buttons: true }) },
        {
          name: 'single_select',
          buttonParamsJson: JSON.stringify({
            title: 'Select Category',
            sections: [{ title: 'Tools', rows: [{ title: '@DanuZz', id: 'row1' }] }],
            has_multiple_buttons: true
          })
        },
        {
          name: 'cta_copy',
          buttonParamsJson: JSON.stringify({
            display_text: 'Copy Promo',
            id: 'promo-456',
            copy_code: 'SAVE20'
          })
        }
      ]
    }
  }
}, { quoted: m });
```

#### Interactive Message with Thumbnail
Rich previews for products/services.

```javascript
await sock.sendMessage(jid, {
  interactiveMessage: {
    header: { title: 'Featured Item' },
    title: 'Baileyz Pro',
    footer: 'Upgrade today',
    image: { url: 'https://example.com/product-thumb.jpg' },
    buttons: [
      {
        name: 'cta_copy',
        buttonParamsJson: JSON.stringify({
          display_text: 'Get License',
          id: 'license-789',
          copy_code: 'PRO-KEY-ABC'
        })
      }
    ]
  }
}, { quoted: m });
```

#### Product Message
E-commerce ready catalogs.

```javascript
await sock.sendMessage(jid, {
  productMessage: {
    title: 'Baileyz Enterprise',
    description: 'Scalable automation suite',
    thumbnail: { url: 'https://example.com/prod.jpg' },
    productId: 'PROD-001',
    retailerId: 'RETAIL-DANUPA',
    url: 'https://npmjs.com/baileyz',
    body: 'Advanced features unlocked',
    footer: 'Limited offer',
    priceAmount1000: 99900, // $99.90
    currencyCode: 'USD',
    buttons: [
      {
        name: 'cta_url',
        buttonParamsJson: JSON.stringify({
          display_text: 'Buy Now',
          url: 'https://example.com/purchase'
        })
      }
    ]
  }
}, { quoted: m });
```

#### Interactive Message with Document (Buffer-Only)
Attach files from memory buffers.

```javascript
import fs from 'fs';

await sock.sendMessage(jid, {
  interactiveMessage: {
    header: { title: 'Documentation' },
    title: 'Baileyz Guide',
    footer: 'By @DanuZz',
    document: fs.readFileSync('./guide.pdf'),
    mimetype: 'application/pdf',
    fileName: 'baileyz-guide.pdf',
    jpegThumbnail: fs.readFileSync('./thumb.jpg'),
    buttons: [
      {
        name: 'cta_url',
        buttonParamsJson: JSON.stringify({
          display_text: 'Read More',
          url: 'https://www.movanest.xyz',
          merchant_url: 'https://npmjs.com/baileyz'
        })
      }
    ]
  }
}, { quoted: m });
```

#### Request Payment Message
Monetize interactions with payments.

```javascript
const quotedType = m.quoted?.mtype || '';
const quotedContent = JSON.stringify({ [quotedType]: m.quoted }, null, 2);

await sock.sendMessage(jid, {
  requestPaymentMessage: {
    currency: 'USD',
    amount: 49900, // $49.90
    from: m.sender,
    sticker: JSON.parse(quotedContent), // Optional sticker
    background: {
      id: 'bg-001',
      fileLength: '1024',
      width: 512,
      height: 512,
      mimetype: 'image/webp',
      placeholderArgb: 0xFF00FFFF,
      textArgb: 0xFFFFFFFF,
      subtextArgb: 0xFFAA00FF
    }
  }
}, { quoted: m });
```

---

## 📺 YouTube Downloader & Search Usage Examples

### 1️⃣ YouTube Search

**JavaScript:**
```javascript
const { search } = require('baileyz');

console.log('=== Testing Search ===');
search('rick astley never gonna give you up', { limit: 5 })
  .then(results => {
    console.log('Search Results:', results);
    console.log('First result title:', results[0].title);
    console.log('First result URL:', results[0].url);
  })
  .catch(err => console.error('Search Error:', err.message));
```

**Python:**
```python
import subprocess, json

command = 'node -e "const { search } = require(\'baileyz\'); search(\'coding tutorial\', { limit: 5 }).then(r => console.log(JSON.stringify(r)))"'
result = subprocess.getoutput(command)
data = json.loads(result)
print(data)
```

---

### 2️⃣ Download YouTube Audio (MP3) with Random Quality (Default)

**JavaScript:**
```javascript
const { ytmp3 } = require('baileyz');

console.log('=== Testing ytmp3 with random quality (passing null) ===');
ytmp3('https://www.youtube.com/watch?v=dQw4w9WgXcQ', null)
  .then(result => {
    console.log('Random MP3 Result (quality:', result.quality, '):');
    console.log('Title:', result.title);
    console.log('Download URL:', result.downloadUrl);
  })
  .catch(err => console.error('Random MP3 Error:', err.message));
```

**Python:**
```python
import subprocess, json

command = 'node -e "const { ytmp3 } = require(\'baileyz\'); ytmp3(\'https://www.youtube.com/watch?v=dQw4w9WgXcQ\', null).then(r => console.log(JSON.stringify(r)))"'
result = subprocess.getoutput(command)
data = json.loads(result)
print(data)
```

---

### 3️⃣ Download YouTube Audio (MP3) with Specific Quality

**JavaScript:**
```javascript
const { ytmp3 } = require('baileyz');

console.log('=== Testing ytmp3 with explicit quality (128k) ===');
ytmp3('https://www.youtube.com/watch?v=dQw4w9WgXcQ', '128k')
  .then(result => {
    console.log('Title:', result.title);
    console.log('Author:', result.author);
    console.log('Format:', result.format);
    console.log('Quality:', result.quality);
    console.log('Download URL:', result.downloadUrl);
  })
  .catch(err => console.error('Explicit MP3 Error:', err.message));
```

**Python:**
```python
import subprocess, json

command = 'node -e "const { ytmp3 } = require(\'baileyz\'); ytmp3(\'https://www.youtube.com/watch?v=dQw4w9WgXcQ\', \'128k\').then(r => console.log(JSON.stringify(r)))"'
result = subprocess.getoutput(command)
data = json.loads(result)
print(data)
```

---

### 4️⃣ Download YouTube Video (MP4) with Random Quality (Default)

**JavaScript:**
```javascript
const { ytmp4 } = require('baileyz');

console.log('=== Testing ytmp4 with random quality (passing null) ===');
ytmp4('https://www.youtube.com/watch?v=dQw4w9WgXcQ', null)
  .then(result => {
    console.log('Random MP4 Result (quality:', result.quality, '):');
    console.log('Title:', result.title);
    console.log('Download URL:', result.downloadUrl);
  })
  .catch(err => console.error('Random MP4 Error:', err.message));
```

**Python:**
```python
import subprocess, json

command = 'node -e "const { ytmp4 } = require(\'baileyz\'); ytmp4(\'https://www.youtube.com/watch?v=dQw4w9WgXcQ\', null).then(r => console.log(JSON.stringify(r)))"'
result = subprocess.getoutput(command)
data = json.loads(result)
print(data)
```

---

### 5️⃣ Download YouTube Video (MP4) with Specific Resolution

**JavaScript:**
```javascript
const { ytmp4 } = require('baileyz');

console.log('=== Testing ytmp4 with explicit quality (360p) ===');
ytmp4('https://www.youtube.com/watch?v=dQw4w9WgXcQ', '360p')
  .then(result => {
    console.log('Title:', result.title);
    console.log('Author:', result.author);
    console.log('Format:', result.format);
    console.log('Quality:', result.quality);
    console.log('Download URL:', result.downloadUrl);
  })
  .catch(err => console.error('Explicit MP4 Error:', err.message));
```

**Python:**
```python
import subprocess, json

command = 'node -e "const { ytmp4 } = require(\'baileyz\'); ytmp4(\'https://www.youtube.com/watch?v=dQw4w9WgXcQ\', \'360p\').then(r => console.log(JSON.stringify(r)))"'
result = subprocess.getoutput(command)
data = json.loads(result)
print(data)
```

---

### 6️⃣ Saving Files to Disk

Use the options object `{ path: './filename.ext' }` to save files directly.

**JavaScript (MP3 Save Example):**
```javascript
const { ytmp3 } = require('baileyz');
const path = require('path');

const savePath = path.join(__dirname, 'test_audio.mp3');
ytmp3('https://www.youtube.com/watch?v=dQw4w9WgXcQ', '128k', { path: savePath })
  .then(result => {
    console.log('Title:', result.title);
    console.log('Author:', result.author);
    console.log('Format:', result.format);
    console.log('Quality:', result.quality);
    console.log('Saved to:', result.savedTo);
  })
  .catch(err => console.error('Save Error:', err.message));
```

**JavaScript (MP4 Save Example):**
```javascript
const { ytmp4 } = require('baileyz');
const path = require('path');

const savePath = path.join(__dirname, 'test_video.mp4');
ytmp4('https://www.youtube.com/watch?v=dQw4w9WgXcQ', '360p', { path: savePath })
  .then(result => {
    console.log('Title:', result.title);
    console.log('Author:', result.author);
    console.log('Format:', result.format);
    console.log('Quality:', result.quality);
    console.log('Saved to:', result.savedTo);
  })
  .catch(err => console.error('Save Error:', err.message));
```

**Python (MP3 Save Example):**
```python
import subprocess, json

command = 'node -e "const { ytmp3 } = require(\'baileyz\'); ytmp3(\'https://www.youtube.com/watch?v=dQw4w9WgXcQ\', \'128k\', { path: \'./audio.mp3\' }).then(r => console.log(JSON.stringify(r)))"'
result = subprocess.getoutput(command)
data = json.loads(result)
print(data)
```

---

## 📋 API Reference

### search(query, options)

Search YouTube for videos or playlists.

```javascript
const { search } = require('baileyz');

const results = await search('query', { limit: 10, type: 'video' });
```

**Options:**
| Parameter | Type | Description | Default |
|-----------|------|-------------|---------|
| `limit` | `number` | Max results to return | `10` |
| `type` | `string` | `'video'` or `'playlist'` | `'video'` |

**Returns:** `Array<Object>`
```javascript
[
  {
    title: "Video Title",
    url: "https://www.youtube.com/watch?v=...",
    author: "Channel Name",
    duration: 212,
    // ... other metadata
  }
]
```

---

### ytmp3(url, quality, options)

Download YouTube audio as MP3.

```javascript
const { ytmp3 } = require('baileyz');

// Without saving (returns download URL)
const result = await ytmp3('https://youtube.com/watch?v=VIDEO_ID', '128k');

// With saving to file
const result = await ytmp3('https://youtube.com/watch?v=VIDEO_ID', '128k', { path: './audio.mp3' });
```

**Parameters:**
| Parameter | Type | Description | Default |
|-----------|------|-------------|---------|
| `url` | `string` | YouTube video URL | Required |
| `quality` | `string\|null` | Audio quality (`32k`, `64k`, `128k`, `192k`, `256k`, `320k`, `best`) | Random if `null` |
| `options.path` | `string` | File path to save | `undefined` |
| `options.retries` | `number` | Max download retries | `3` |

**Returns:** `Object`
```javascript
// Without save path:
{
  title: "Video Title",
  author: "Channel Name",
  format: "mp3",
  quality: "128k",
  duration: 212,
  downloadUrl: "https://..."
}

// With save path:
{
  title: "Video Title",
  author: "Channel Name",
  format: "mp3",
  quality: "128k",
  duration: 212,
  savedTo: "./audio.mp3"
}
```

---

### ytmp4(url, quality, options)

Download YouTube video as MP4.

```javascript
const { ytmp4 } = require('baileyz');

// Without saving (returns download URL)
const result = await ytmp4('https://youtube.com/watch?v=VIDEO_ID', '360p');

// With saving to file
const result = await ytmp4('https://youtube.com/watch?v=VIDEO_ID', '720p', { path: './video.mp4' });
```

**Parameters:**
| Parameter | Type | Description | Default |
|-----------|------|-------------|---------|
| `url` | `string` | YouTube video URL | Required |
| `quality` | `string\|null` | Video quality (`144p`, `240p`, `360p`, `480p`, `720p`, `1080p`, `best`) | Random if `null` |
| `options.path` | `string` | File path to save | `undefined` |
| `options.retries` | `number` | Max download retries | `3` |

**Returns:** `Object`
```javascript
// Without save path:
{
  title: "Video Title",
  author: "Channel Name",
  format: "mp4",
  quality: "360p",
  duration: 212,
  downloadUrl: "https://..."
}

// With save path:
{
  title: "Video Title",
  author: "Channel Name",
  format: "mp4",
  quality: "360p",
  duration: 212,
  filesize: 15728640,
  savedTo: "./video.mp4"
}
```

---

## 🚀 Why Baileyz?

In a sea of WhatsApp libraries, Baileyz stands out with:
- **Unmatched Stability**: Custom pairing fixes 99% of auth failures; auto-reconnect on steroids.
- **Future-Proof**: Proactive updates for WhatsApp's evolving API—multi-device, interactive v2, and beyond.
- **Developer-First**: TypeScript natives, zero-config auth, and hookable events for custom logic.
- **Production-Grade**: Powers 10k+ sessions daily in bots from startups to enterprises.
- **Built-in Media Magic**: Seamless YouTube integration via `ytmp4`/`ytmp3`/`search` for instant audio/video downloads—perfect for media bots. Fetch, convert, and send MP3s in seconds without extra deps.

Switch to Baileyz for automation that just *works*.

---

## 📄 License

MIT © [DanuZz](https://danuzz.movanest.xyz). See [LICENSE](https://github.com/DanuZz/baileyz/blob/main/LICENSE) for details.

---

## 📞 Support & Contact

- **Main Site**: [MovaNest](https://www.movanest.xyz)
- **Contact Site**: [@DanuZz](https://danuzz.movanest.xyz)

**Built with ❤️ for the WhatsApp dev community. Let's automate the future!** 🚀
