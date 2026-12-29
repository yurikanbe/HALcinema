import type { Metadata } from 'next';
import PageHeader from '@/components/admin/PageHeader';
import { prisma } from '@/lib/prisma';
import { adminRoutes } from '@/lib/admin/routes';
import { requireAdminPage } from '@/lib/admin/session';
import RowLink from '@/components/admin/RowLink';
import { screenTypeLabel } from '../validation';

export const metadata: Metadata = { title: 'スクリーン一覧' };

/** 11 スクリーン一覧（権限が必要）。スクリーンは全8つで固定。追加・削除はない */
export default async function Page() {
  await requireAdminPage({ permission: 'screens.manage' });

  const screens = await prisma.screen.findMany({
    orderBy: { screenNumber: 'asc' },
    select: { id: true, conceptName: true, seatCount: true, status: true, _count: { select: { previewAreas: true } } },
  });
  const totalSeats = screens.reduce((sum, s) => sum + s.seatCount, 0);

  return (
    <>
      <PageHeader title="スクリーン一覧" crumbs={[{ label: 'スクリーン' }]} />

      <p className="adm-count">
        全{screens.length}スクリーン・総座席数{totalSeats}席
      </p>

      <div className="adm-table-wrap">
        <table className="adm-table">
          <thead>
            <tr>
              <th>スクリーン名</th>
              <th>種類</th>
              <th className="num">座席数</th>
              <th>視点プレビュー</th>
              <th>状態</th>
            </tr>
          </thead>
          <tbody>
            {screens.map((s) => (
              <RowLink key={s.id.toString()} href={adminRoutes.screenEdit(s.id)}>
                <td>{s.conceptName}</td>
                <td>{screenTypeLabel(s.conceptName)}</td>
                <td className="num">{s.seatCount}</td>
                <td>{s._count.previewAreas > 0 ? '設定済み' : '未設定'}</td>
                <td>
                  <span className={`adm-badge ${s.status === 'ACTIVE' ? 'adm-badge--blue' : 'adm-badge--red'}`}>
                    {s.status === 'ACTIVE' ? '稼働中' : '停止'}
                  </span>
                </td>
              </RowLink>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
