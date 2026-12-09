import { Bone, repeat } from '@/components/ui/Skeleton';
import { AdminPageSk, DlSk, SaveBarSk } from '@/components/admin/Skeletons';

/** 12 スクリーン編集の読み込み中 */
export default function Loading() {
  return (
    <AdminPageSk title="スクリーン編集" crumbs={['スクリーン', 'スクリーン編集']}>
      <div className="adm-stack" aria-hidden="true">
        <div className="adm-panel">
          <DlSk terms={['スクリーン名', '種類', '座席数']} />
        </div>
        <div className="adm-field">
          <span className="adm-label">状態</span>
          <div className="adm-choices">
            <Bone w={64} h={14} />
            <Bone w={52} h={14} />
          </div>
        </div>
        <div>
          <h2 className="adm-section-title">視点プレビュー</h2>
          <div className="adm-stack" style={{ marginTop: 12 }}>
            {repeat(2, (i) => (
              <div key={i} className="adm-panel" style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'flex-start' }}>
                <Bone w={220} h={124} r={2} />
                <div style={{ flex: '1 1 220px', display: 'grid', gap: 10 }}>
                  <Bone w="40%" h={12} />
                  <Bone w="100%" h={38} r={2} />
                  <Bone w="70%" h={12} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
      <SaveBarSk />
    </AdminPageSk>
  );
}
