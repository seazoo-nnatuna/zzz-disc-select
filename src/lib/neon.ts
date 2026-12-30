import { createClient } from '@neon/neon-js';

const authUrl = import.meta.env.VITE_NEON_AUTH_URL;
const dataApiUrl = import.meta.env.VITE_NEON_DATA_API_URL;

/** Neonの認証とデータベースへの窓口。接続設定(.env.local)がないときは null */
export const neon = authUrl && dataApiUrl
  ? createClient({ auth: { url: authUrl }, dataApi: { url: dataApiUrl } })
  : null;

/** 設定済みの窓口を返す */
export function requireNeon() {
  if (!neon) throw new Error('Neonの接続設定がありません');
  return neon;
}
