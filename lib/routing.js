'use strict'

// Lowercased local-part (before the last '@'). Defensive against malformed addresses.
function localPart(address) {
  const s = String(address || '')
  const at = s.lastIndexOf('@')
  return (at === -1 ? s : s.slice(0, at)).trim().toLowerCase()
}

// route-if-any-role: true when a role webhook URL is configured AND at least one
// recipient is a role address.
function isRoleRouted(cfg, recipients = []) {
  if (!cfg.roleWebhookUrl) return false
  return recipients.some((addr) => cfg.roleAddresses.has(localPart(addr)))
}

function resolveWebhookUrl(cfg, recipients = []) {
  return isRoleRouted(cfg, recipients) ? cfg.roleWebhookUrl : cfg.webhookUrl
}

module.exports = { isRoleRouted, localPart, resolveWebhookUrl }
