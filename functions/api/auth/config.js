import { json, bad } from '../_utils.js';
import { getSettings, truthy } from '../_auth.js';
import { ssoStatus as getSsoProviders } from '../_jwt.js';

export async function onRequestGet({ env }) {
  const settings = await getSettings(env);
  let bootstrapSuperadmin = false;
  let superadminCount = 0;
  if (env.DB) {
    try {
      const row = await env.DB.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'superadmin'").first();
      superadminCount = Number(row?.n || 0);
      bootstrapSuperadmin = superadminCount === 0;
    } catch (_) { bootstrapSuperadmin = false; }
  }
  const sso = getSsoProviders(env);
  return json({
    ok: true,
    db: !!env.DB,
    signupEnabled: truthy(settings.signup_enabled),
    signupRequireInvite: truthy(settings.signup_require_invite),
    leaderboardPublic: truthy(settings.leaderboard_public),
    bootstrapSuperadmin,
    superadminCount,
    turnstileSiteKey: env.TURNSTILE_SITE_KEY && env.TURNSTILE_SECRET_KEY ? String(env.TURNSTILE_SITE_KEY) : '',
    passwordPolicy: { minLength: 10, requiresLetterAndNumber: true },
    sso: sso.providers
  });
}
