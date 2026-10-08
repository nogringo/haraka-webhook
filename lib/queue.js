'use strict'

const fsp = require('node:fs/promises')
const { requestDecision } = require('./decision')
const { isRoleRouted } = require('./routing')
const { commitSpoolItem, createTempSpoolItem, discardSpoolItem } = require('./spool')

function smtpSafeMessage(value, fallback = 'Message rejected') {
  const normalized = String(value || fallback)
    .replace(/[\r\n]+/g, ' ')
    .replace(/[^\x20-\x7e]/g, '')
    .trim()

  return normalized.slice(0, 200) || fallback
}

async function decide(cfg, item, opts) {
  // Role mail (abuse@, postmaster@, ...) must always get through (RFC 2142); the role webhook filters it.
  if (isRoleRouted(cfg, item.meta.recipients)) return { decision: 'allow' }
  const rawMime = await fsp.readFile(item.messagePath)
  return requestDecision(cfg, item.meta, rawMime, opts)
}

async function queueMessage(cfg, connection, opts = {}) {
  const item = await createTempSpoolItem(cfg, connection)

  try {
    const decision = await decide(cfg, item, opts)

    if (decision.decision === 'allow') {
      await commitSpoolItem(item)
      return {
        status: 'queued',
        id: item.id,
        message: `Queued as ${item.id}`,
      }
    }

    await discardSpoolItem(item)

    if (decision.decision === 'deny') {
      return {
        status: 'denied',
        id: item.id,
        reason: decision.reason,
        message: smtpSafeMessage(decision.message || decision.reason),
      }
    }

    if (decision.decision === 'silent_deny') {
      return {
        status: 'silent_denied',
        id: item.id,
        reason: decision.reason,
        message: 'Queued',
        internalMessage: decision.message,
      }
    }

    return {
      status: 'temporary_failure',
      id: item.id,
      reason: decision.reason,
      message: 'Decision service unavailable',
      internalMessage: decision.message,
    }
  } catch (err) {
    await discardSpoolItem(item).catch(() => {})
    throw err
  }
}

module.exports = {
  queueMessage,
  smtpSafeMessage,
}
