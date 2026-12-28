import express from 'express';
import { flows, openapi } from '../services/engineeringDocs.js';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// accountId is set only by the existing Supabase bearer verification middleware.
export function requireOwner(env = process.env) {
  const configured = env.FAHHEM_ADMIN_USER_ID?.trim().toLowerCase();
  const owner = uuid.test(configured || '') ? configured : null;
  return (request, response, next) => {
    response.set('Cache-Control', 'private, no-store');
    response.vary('Authorization');
    if (!request.accountId) return response.status(401).json({ error: 'Sign in first.' });
    if (!owner || request.accountId.toLowerCase() !== owner) return response.status(403).json({ error: 'Owner access only.' });
    next();
  };
}
export function createAdminRouter(env = process.env) {
  const router = express.Router();
  router.use(requireOwner(env));
  router.get('/access', (_request, response) => response.json({ allowed: true }));
  router.get('/explorer', (_request, response) => response.json({ flows, openapi }));
  return router;
}
