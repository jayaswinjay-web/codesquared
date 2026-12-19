import { json } from './_utils.js';
import { availablePlans } from './_auth.js';

export async function onRequestGet({ env }) {
  return json({
    ok: true,
    plans: availablePlans(),
    paymentLinks: {
      institution: env.STRIPE_LINK_INSTITUTION || '',
      enterprise: env.STRIPE_LINK_ENTERPRISE || ''
    },
    salesEmail: env.SALES_CONTACT_EMAIL || '',
    billingNote: 'Plan requests are reviewed by a platform administrator and billing is arranged directly.'
  });
}
