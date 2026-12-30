import { requireNeon } from './neon';

// ログインに関する処理をまとめたファイル

export interface User { id: string; email: string }

/** ログイン中の利用者を返す。ログインしていなければ null */
export async function fetchUser(): Promise<User | null> {
  const { data, error } = await requireNeon().auth.getSession();
  if (error) throw error;
  return data?.user ? { id: data.user.id, email: data.user.email } : null;
}

export async function signIn(email: string, password: string): Promise<void> {
  const { error } = await requireNeon().auth.signIn.email({ email, password });
  if (error) throw error;
}

export async function signUp(email: string, password: string): Promise<void> {
  // 名前は必須だが画面では使わないため、メールアドレスの@より前を入れる
  const { error } = await requireNeon().auth.signUp.email({ email, password, name: email.split('@')[0] });
  if (error) throw error;
}

export async function signOut(): Promise<void> {
  const { error } = await requireNeon().auth.signOut();
  if (error) throw error;
}

/** 認証のエラーを、利用者に伝わる文に直す */
export function authErrorMessage(e: unknown): string {
  // SDKは、サーバーが返した元のコードを error の中に入れる
  type AuthError = { code?: string; status?: number };
  const outer = (e ?? {}) as AuthError & { error?: AuthError };
  const { code = '', status } = outer.error ?? outer;
  const key = String(code).toUpperCase();
  if (key.startsWith('USER_ALREADY_EXISTS')) return 'このメールアドレスは登録済みです。「ログイン」から入ってください。';
  if (key === 'INVALID_EMAIL') return 'メールアドレスの形式を確認してください。';
  if (key === 'EMAIL_NOT_VERIFIED') return 'メールアドレスの確認が済んでいません。届いたメールを確認してください。';
  if (key === 'INVALID_ORIGIN') return 'このサイトのURLが、Neonの許可ドメインに登録されていません。';
  if (key.startsWith('PASSWORD_TOO')) return 'パスワードは8〜128文字にしてください。';
  if (status === 401 || key.startsWith('INVALID_')) return 'メールアドレスかパスワードが違います。';
  if (status === 429) return '試した回数が多すぎます。少し待ってから、もう一度お試しください。';
  return '接続できませんでした。通信状態を確認して、もう一度お試しください。';
}
