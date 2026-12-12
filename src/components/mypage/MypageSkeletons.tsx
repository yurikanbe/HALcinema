import { Bone, BoneText, repeat } from '@/components/ui/Skeleton';
import account from './AccountPanel.module.css';
import faq from './FaqList.module.css';
import history from './HistoryList.module.css';
import inbox from './NotificationInbox.module.css';
import toggles from './NotificationToggles.module.css';
import ticket from './TicketCard.module.css';

/** 予約履歴の一覧（絞り込み・ポスター・作品名・日時・座席・状態）の骨組み */
export function HistoryListSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div aria-hidden="true">
      <div className={history.filterRow}>
        {['すべて', '今後の予約', '使用済み'].map((label, i) => (
          <span key={label} className={`${history.filterBtn}${i === 0 ? ` ${history.filterBtnActive}` : ''}`}>
            {label}
          </span>
        ))}
      </div>
      <div className={history.list}>
        {repeat(count, (i) => (
          <div key={i} className={history.item}>
            <div className={history.itemLink}>
              <Bone w={72} h={100} r={6} />
              <div>
                <Bone w={['62%', '48%', '70%', '54%'][i % 4]} h={17} style={{ marginBottom: 10 }} />
                <BoneText widths={['46%', '58%', '30%']} fontSize={13} />
              </div>
              <Bone w={64} h={24} shape="pill" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** 電子チケットの骨組み（濃紺のチケット面に、作品名・日時・座席・QR） */
export function TicketCardSkeleton() {
  return (
    <div aria-hidden="true">
      <div className={ticket.card}>
        <div className={ticket.header}>
          <div className={ticket.eyebrow}>HAL CINEMA — E-TICKET</div>
          <Bone w="72%" h={24} dark style={{ margin: '10px 0 8px' }} />
          <Bone w="48%" h={13} dark />
        </div>
        <div className={ticket.perforation}>
          <div className={ticket.notchLeft} />
          <div className={ticket.notchRight} />
        </div>
        <div className={ticket.details}>
          {['日付', '時間', '座席', 'スクリーン'].map((label) => (
            <div key={label}>
              <div className={ticket.detailLabel}>{label}</div>
              <Bone w="70%" h={16} dark style={{ marginTop: 6 }} />
            </div>
          ))}
        </div>
        <div className={ticket.qrArea}>
          <div className={ticket.qrLabel}>入場用 QRコード</div>
          <Bone w={150} h={150} r={8} />
          <Bone w={120} h={11} />
        </div>
      </div>
      <div className={ticket.actions}>
        <Bone w="50%" h={42} r={2} />
        <Bone w="50%" h={42} r={2} />
      </div>
    </div>
  );
}

/** 会員情報（プロフィール・氏名とパスワードの変更）の骨組み。項目名は本物と同じ */
export function AccountPanelSkeleton() {
  /** ラベルつき入力欄の骨組み */
  const field = (label: string) => (
    <div key={label} className={account.field}>
      <div className={account.fieldLabel}>{label}</div>
      <Bone w="100%" h={42} r={8} />
    </div>
  );
  return (
    <div className={account.shell} aria-hidden="true">
      <div className={account.panel}>
        <div className={account.badge}>Member Profile</div>
        <Bone w="56%" h={28} style={{ margin: '12px 0 10px' }} />
        <Bone w="72%" h={12} />
        <Bone w="40%" h={11} style={{ marginTop: 22 }} />
        <Bone w="64%" h={14} style={{ marginTop: 6 }} />
      </div>
      <div className={account.column}>
        <div className={account.panel}>
          <div className={account.sectionTitle}>氏名の変更</div>
          <div className={account.form}>{['氏名'].map(field)}</div>
        </div>
        <div className={account.panel}>
          <div className={account.sectionTitle}>パスワードの変更</div>
          <div className={account.form}>{['今のパスワード', '新しいパスワード', '新しいパスワード（確認）'].map(field)}</div>
        </div>
      </div>
    </div>
  );
}

/** 通知の受信箱（未読数・更新ボタン・通知の一覧）の骨組み */
export function NotificationInboxSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className={inbox.wrap} aria-hidden="true">
      <div className={inbox.toolbar}>
        <Bone w={150} h={38} shape="pill" />
      </div>
      <div className={inbox.list}>
        {repeat(count, (i) => (
          <div key={i} className={inbox.item}>
            <Bone w={42} h={42} shape="circle" />
            <div>
              <Bone w={110} h={11} />
              <Bone w={['54%', '68%', '46%'][i % 3]} h={16} style={{ margin: '8px 0' }} />
              <BoneText widths={['100%', '72%']} fontSize={13} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** 通知設定（種類ごとのオン・オフ）の骨組み */
export function NotificationTogglesSkeleton({ count = 2 }: { count?: number }) {
  return (
    <div className={toggles.panel} aria-hidden="true">
      <div className={toggles.grid}>
        {repeat(count, (i) => (
          <div key={i} className={toggles.card}>
            <div style={{ flex: 1 }}>
              <Bone w={['52%', '64%', '44%'][i % 3]} h={15} style={{ marginBottom: 8 }} />
              <Bone w="86%" h={11} />
            </div>
            <Bone w={44} h={24} shape="pill" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** よくある質問（カテゴリ・質問の一覧）の骨組み */
export function FaqListSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div aria-hidden="true">
      <div className={faq.cats}>
        {[52, 72, 64, 80, 56].map((w, i) => (
          <Bone key={i} w={w} h={29} shape="pill" />
        ))}
      </div>
      <div className={faq.list}>
        {repeat(count, (i) => (
          <div key={i} className={faq.item}>
            <div className={faq.question}>
              <span className={faq.qMark}>Q</span>
              <Bone w={['64%', '48%', '72%', '56%'][i % 4]} h={14} style={{ alignSelf: 'center' }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** 「← マイページに戻る」の位置 */
export function BackSk({ className }: { className?: string }) {
  return (
    <span className={className} style={{ display: 'inline-block' }}>
      <Bone w={140} h={13} />
    </span>
  );
}

