import { json, bad, readJson } from '../_utils.js';
import { getSettings, setSetting, truthy, audit } from '../_auth.js';
import { requireAdmin } from '../_admin.js';
import { ssoStatus } from '../_jwt.js';

const SETTING_KEYS = ['signup_enabled', 'signup_require_invite', 'leaderboard_public', 'allow_domain_autojoin'];

function settingsPayload(settings) {
  return {
    signupEnabled: truthy(settings.signup_enabled),
    signupRequireInvite: truthy(settings.signup_require_invite),
    leaderboardPublic: truthy(settings.leaderboard_public),
    allowDomainAutojoin: truthy(settings.allow_domain_autojoin)
  };
}

function deploymentInfo(env) {
  const sso = ssoStatus(env);
  return {
    sso: sso.providers,
    turnstileEnabled: !!(env.TURNSTILE_SITE_KEY && env.TURNSTILE_SECRET_KEY),
    paymentLinksConfigured: {
      institution: !!env.STRIPE_LINK_INSTITUTION,
      enterprise: !!env.STRIPE_LINK_ENTERPRISE
    },
    salesEmailConfigured: !!env.SALES_CONTACT_EMAIL,
    aiMentorConfigured: !!(env.AI && typeof env.AI.run === 'function') || !!(String(env.AI_API_URL || '').trim() && String(env.AI_API_KEY || '').trim()),
    signupNote: 'Public registration is controlled by signup_enabled; invite-only mode requires a valid invitation code.'
  };
}

export async function onRequestGet({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireAdmin(env, request, ['superadmin']);
  if (auth.error) return auth.error;
  const settings = await getSettings(env);
  return json({ ok: true, settings: settingsPayload(settings), deployment: deploymentInfo(env) });
}

export async function onRequestPatch({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireAdmin(env, request, ['superadmin']);
  if (auth.error) return auth.error;
  const actor = auth.user;
  const body = await readJson(request);
  if (!body) return bad('Invalid JSON body.');
  const current = await getSettings(env);
  const updates = {};
  for (const key of SETTING_KEYS) {
    if (body[key] === undefined) continue;
    const v = body[key];
    let bool;
    if (v === true || v === 'true' || v === 1 || v === '1') bool = true;
    else if (v === false || v === 'false' || v === 0 || v === '0') bool = false;
    else return bad(`Setting ${key} must be true or false.`);
    updates[key] = bool ? 'true' : 'false';
  }
  if (!Object.keys(updates).length) return bad('No recognized settings were provided.');
  const changes = {};
  for (const [key, value] of Object.entries(updates)) {
    if (String(current[key]) !== value) {
      await setSetting(env, key, value, actor.id);
      changes[key] = { from: truthy(current[key]), to: value === 'true' };
    }
  }
  await audit(env, request, actor, 'settings.updated', { targetType: 'settings', targetId: 'platform', details: { changes } });
  const updated = await getSettings(env);
  return json({ ok: true, settings: settingsPayload(updated), changes, deployment: deploymentInfo(env) });
}
