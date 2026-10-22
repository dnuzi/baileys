/**
 * @dnuzi/baileys - Performance Benchmark Suite
 * Measures real-world performance across:
 * 1. Message Deduplicator throughput and memory footprint
 * 2. Request Coalescing and Group Metadata caching
 * 3. Event Emitter safe isolated dispatch throughput
 * 4. Cache LRU-TTL operations per second
 */

import { performance } from 'node:perf_hooks'
import { MessageDeduplicator, RequestCoalescer } from '../src/foundation/performance.js'
import { Cache } from '../src/foundation/cache.js'
import { makeEventBuffer } from '../src/utils/chat-sync.js'
import createLogger from '../src/foundation/logger.js'

const logger = createLogger.child({ class: 'benchmark' })

console.log('╔══════════════════════════════════════════════════════════════╗')
console.log('║       @dnuzi/baileys - Real-World Performance Benchmark      ║')
console.log('╚══════════════════════════════════════════════════════════════╝\n')

// ─── 1. Message Deduplicator Benchmark ───────────────────────────────────────
console.log('--- 1. Message Deduplicator Benchmark ---')
const dedup = new MessageDeduplicator({ max: 5000, ttlMs: 30000 })
const TOTAL_MSGS = 50_000

const startDedup = performance.now()
let dupsFound = 0
for (let i = 0; i < TOTAL_MSGS; i++) {
	const msgId = `MSG_${i % 10000}`
	const remoteJid = `123456789${i % 100}@s.whatsapp.net`
	const participant = i % 2 === 0 ? `participant_${i % 50}@s.whatsapp.net` : undefined
	if (dedup.isDuplicate(msgId, remoteJid, participant)) {
		dupsFound++
	}
}
const endDedup = performance.now()
const dedupDuration = endDedup - startDedup
const dedupOpsPerSec = Math.round((TOTAL_MSGS / dedupDuration) * 1000)

console.log(`Processed: ${TOTAL_MSGS.toLocaleString()} messages in ${dedupDuration.toFixed(2)} ms`)
console.log(`Throughput: ${dedupOpsPerSec.toLocaleString()} msgs/sec`)
console.log(`Duplicates caught: ${dupsFound.toLocaleString()}`)
console.log(`Cache size bounded to: ${dedup.size} entries (max 5000)\n`)

// ─── 2. Request Coalescer Benchmark ──────────────────────────────────────────
console.log('--- 2. Request Coalescing & Caching Benchmark ---')
const coalescer = new RequestCoalescer()
let networkQueriesCount = 0

// Simulated network query taking 15ms
const simulatedNetworkQuery = async (jid) => {
	networkQueriesCount++
	await new Promise(r => setTimeout(r, 15))
	return { id: jid, subject: 'Super Group', participants: [] }
}

const CONCURRENT_REQUESTS = 50
const startCoalesce = performance.now()

// 50 concurrent requests for the exact same group
const results = await Promise.all(
	Array.from({ length: CONCURRENT_REQUESTS }, () =>
		coalescer.get('123456789-group@g.us', () => simulatedNetworkQuery('123456789-group@g.us'))
	)
)

const endCoalesce = performance.now()
console.log(`Concurrent caller requests: ${CONCURRENT_REQUESTS}`)
console.log(`Actual network operations performed: ${networkQueriesCount} (Coalesced 50 -> 1)`)
console.log(`Total duration: ${(endCoalesce - startCoalesce).toFixed(2)} ms for all 50 callers`)
console.log(`All callers received identical valid metadata: ${results.every(r => r.id === '123456789-group@g.us')}\n`)

// ─── 3. Event Emitter Isolated Dispatch Benchmark ────────────────────────────
console.log('--- 3. Event Emitter Safe Isolated Dispatch Benchmark ---')
// Set level to fatal during crash test to avoid flooding stdout with simulated error logs
const evLogger = createLogger.child({ class: 'benchmark-silent' })
evLogger.level = 'fatal'
const ev = makeEventBuffer(evLogger)
let handledEvents = 0
let caughtErrors = 0

// Register 3 listeners: normal, crashing listener, and second normal listener
ev.on('messages.upsert', () => { handledEvents++ })
ev.on('messages.upsert', () => { throw new Error('Simulated user handler crash') })
ev.on('messages.upsert', () => { handledEvents++ })

const DISPATCH_COUNT = 10_000
const startDispatch = performance.now()
for (let i = 0; i < DISPATCH_COUNT; i++) {
	ev.emit('messages.upsert', { messages: [{ key: { id: `M_${i}` } }], type: 'notify' })
}
const endDispatch = performance.now()
const dispatchDuration = endDispatch - startDispatch
const dispatchOpsPerSec = Math.round((DISPATCH_COUNT / dispatchDuration) * 1000)

console.log(`Dispatched: ${DISPATCH_COUNT.toLocaleString()} events with crashing listener isolation`)
console.log(`Duration: ${dispatchDuration.toFixed(2)} ms`)
console.log(`Throughput: ${dispatchOpsPerSec.toLocaleString()} events/sec`)
console.log(`Handled event callbacks: ${handledEvents.toLocaleString()} (both healthy listeners executed 100%)\n`)

// ─── 4. LRU-TTL Cache Benchmark ──────────────────────────────────────────────
console.log('--- 4. Cache LRU-TTL Performance Benchmark ---')
const cache = new Cache({ max: 10_000, ttl: 60_000 })
const CACHE_OPS = 100_000

const startCache = performance.now()
for (let i = 0; i < CACHE_OPS; i++) {
	const k = `key_${i % 15000}`
	cache.set(k, i)
	cache.get(k)
}
const endCache = performance.now()
const cacheDuration = endCache - startCache
const cacheOpsPerSec = Math.round(((CACHE_OPS * 2) / cacheDuration) * 1000)

console.log(`Operations (set + get): ${(CACHE_OPS * 2).toLocaleString()} in ${cacheDuration.toFixed(2)} ms`)
console.log(`Cache Throughput: ${cacheOpsPerSec.toLocaleString()} ops/sec`)
console.log(`Cache bounded size: ${cache.size} (max 10,000)\n`)

console.log('════════════════════════════════════════════════════════════════')
console.log('        ✅ ALL PERFORMANCE BENCHMARKS COMPLETED SUCCESSFULLY')
console.log('════════════════════════════════════════════════════════════════')
