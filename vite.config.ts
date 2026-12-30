import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  // VITE_ で始まる値は公開した画面から誰でも見られる。
  // パスワード入りの接続文字列を誤って書いたら、起動もビルドも止める
  for (const [name, value] of Object.entries(loadEnv(mode, '.', 'VITE_'))) {
    if (/^postgres(ql)?:/i.test(value.trim())) {
      throw new Error(`${name} にデータベースの接続文字列が入っています。https:// で始まるURLに直してください。`);
    }
  }
  return {
    // サブフォルダに公開しても動くように相対パスで出力する
    base: './',
    plugins: [react()],
  };
});
