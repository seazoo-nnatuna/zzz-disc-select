import { useCallback, useEffect, useRef, useState } from 'react';
import { AddTab } from './components/AddTab';
import { DeleteTab } from './components/DeleteTab';
import { LoginForm } from './components/LoginForm';
import { SetTab } from './components/SetTab';
import { fetchUser, signOut, type User } from './lib/auth';
import { neon } from './lib/neon';
import { useDiscs } from './lib/useDiscs';

const TABS = [
  { id: 'set', label: 'ディスクセット' },
  { id: 'add', label: 'ディスク追加' },
  { id: 'del', label: 'ディスク削除' },
] as const;
type TabId = (typeof TABS)[number]['id'];

export function App() {
  // 再読み込みしても同じタブを開くため、URLの末尾に記録する
  const [tab, setTab] = useState<TabId>(() => TABS.find((t) => `#${t.id}` === location.hash)?.id ?? 'set');
  useEffect(() => history.replaceState(null, '', `#${tab}`), [tab]);

  // undefined はログイン状態を確認中
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);

  const checkUser = useCallback(async () => {
    setFailed(false);
    try {
      setUser(await fetchUser());
    } catch (e) {
      console.error('ログイン状態を確認できませんでした', e);
      setFailed(true);
    }
  }, []);
  useEffect(() => { if (neon) void checkUser(); }, [checkUser]);

  const logout = async () => {
    try {
      await signOut();
      setMessage('');
      setUser(null);
    } catch (e) {
      console.error('ログアウトに失敗しました', e);
      window.alert('ログアウトできませんでした。通信状態を確認して、もう一度お試しください。');
    }
  };

  // 読み書きに失敗したとき、原因がログイン切れならログイン画面に戻す
  const checkExpired = useCallback(async () => {
    const current = await fetchUser().catch(() => undefined);
    if (current === null) {
      setMessage('ログインの期限が切れました。もう一度ログインしてください。');
      setUser(null);
    }
  }, []);

  let content;
  if (!neon) {
    content = <p className="empty">Neonの接続設定がありません。<br />READMEの手順で .env.local を作り、開発サーバーを起動し直してください。</p>;
  } else if (failed) {
    content = <LoadError text="ログイン状態を確認できませんでした。通信状態とNeonの設定を確認してください。" onRetry={checkUser} />;
  } else if (user === undefined) {
    content = <p className="empty" role="status">読み込んでいます…</p>;
  } else if (!user) {
    content = <LoginForm message={message} onLogin={setUser} />;
  } else {
    content = <Tabs key={user.id} tab={tab} onFailure={checkExpired} />;
  }

  return (
    <>
      <header className="top">
        <div className="wrap">
          <div className="title">
            <h1>ゼンレスゾーンゼロ 自動ディスクセットツール</h1>
            {user && <button type="button" className="text-button" title={user.email} onClick={logout}>ログアウト</button>}
          </div>
          {user && <div className="tabs" role="tablist">
            {TABS.map((t) => (
              <button key={t.id} type="button" role="tab" id={`tab-${t.id}`} aria-controls={`panel-${t.id}`}
                aria-selected={tab === t.id} onClick={() => setTab(t.id)}>{t.label}</button>
            ))}
          </div>}
        </div>
      </header>
      <main className="wrap">{content}</main>
    </>
  );
}

function LoadError({ text, onRetry }: { text: string; onRetry: () => void }) {
  return (
    <div className="empty" role="alert">
      <p>{text}</p>
      <button type="button" className="primary retry" onClick={onRetry}>もう一度読み込む</button>
    </div>
  );
}

function Tabs({ tab, onFailure }: { tab: TabId; onFailure: () => void }) {
  const { discs, status, retry, add, remove } = useDiscs(onFailure);
  const [toast, setToast] = useState('');
  const timer = useRef<number>(undefined);
  const notify = (text: string) => {
    setToast(text);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setToast(''), 4000);
  };

  if (status === 'loading') return <p className="empty" role="status">ディスクを読み込んでいます…</p>;
  if (status === 'error') {
    return <LoadError text="ディスクを読み込めませんでした。通信状態とNeonの設定を確認してください。" onRetry={retry} />;
  }

  const contents = {
    set: <SetTab discs={discs} />,
    add: <AddTab discs={discs} onAdd={add} notify={notify} />,
    del: <DeleteTab discs={discs} onRemove={remove} notify={notify} />,
  };
  return (
    <>
      {/* タブを切り替えても入力内容が消えないよう、隠すだけにする */}
      {TABS.map((t) => (
        <div key={t.id} role="tabpanel" id={`panel-${t.id}`} aria-labelledby={`tab-${t.id}`} hidden={tab !== t.id}>
          {contents[t.id]}
        </div>
      ))}
      <div id="toast" role="status">{toast}</div>
    </>
  );
}
