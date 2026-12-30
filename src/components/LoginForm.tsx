import { useState, type FormEvent } from 'react';
import { authErrorMessage, fetchUser, signIn, signUp, type User } from '../lib/auth';

/** ログインと新規登録の画面 */
export function LoginForm({ message, onLogin }: { message: string; onLogin: (user: User) => void }) {
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [notice, setNotice] = useState(message);
  const [busy, setBusy] = useState(false);
  const isNew = mode === 'up';

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice('');
    try {
      await (isNew ? signUp : signIn)(email.trim(), password);
      const user = await fetchUser();
      if (user) {
        onLogin(user);
        return;
      }
      setNotice(isNew
        ? '登録を受け付けました。確認メールが届いた場合は、確認を済ませてからログインしてください。'
        : 'ログイン状態を保存できませんでした。ブラウザがCookieを制限していないか確認してください。');
    } catch (err) {
      console.error('ログインに失敗しました', err);
      setNotice(authErrorMessage(err));
    }
    setBusy(false);
  };

  return (
    <form className="panel login" onSubmit={submit}>
      <h2>{isNew ? '新規登録' : 'ログイン'}</h2>
      {notice && <p className="warn" role="alert">{notice}</p>}
      <fieldset className="stack" disabled={busy}>
        <label className="field">
          <span>メールアドレス</span>
          <input type="email" name="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="field">
          <span>パスワード{isNew && '(8文字以上)'}</span>
          <input type="password" name="password" autoComplete={isNew ? 'new-password' : 'current-password'} required
            minLength={isNew ? 8 : undefined} maxLength={128} value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        <button type="submit" className="primary">{busy ? '確認中…' : isNew ? '登録して始める' : 'ログイン'}</button>
        <button type="button" className="text-button" onClick={() => { setMode(isNew ? 'in' : 'up'); setNotice(''); }}>
          {isNew ? '登録済みの方はログイン' : '初めての方は新規登録'}
        </button>
      </fieldset>
    </form>
  );
}
