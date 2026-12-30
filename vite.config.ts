import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, '.', 'VITE_');
  // VITE_ で始まる値は公開した画面から誰でも見られる。
  // パスワード入りの接続文字列を誤って書いたら、起動もビルドも止める
  for (const [name, value] of Object.entries(env)) {
    if (/^postgres(ql)?:/i.test(value.trim())) {
      throw new Error(`${name} にデータベースの接続文字列が入っています。https:// で始まるURLに直してください。`);
    }
  }
  // 接続先がないまま公開しないよう、ビルドを止める
  if (command === 'build' && !(env.VITE_NEON_AUTH_URL && env.VITE_NEON_DATA_API_URL)) {
    throw new Error('VITE_NEON_AUTH_URL と VITE_NEON_DATA_API_URL を設定してください。');
  }
  return {
    // サブフォルダに公開しても動くように相対パスで出力する
    base: './',
    plugins: [react()],
  };
});
