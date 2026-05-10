import { createClient } from '@supabase/supabase-js';
import Link from 'next/link';
import Image from 'next/image';
import { ChevronRight } from 'lucide-react';

async function getTop5(distanceType: string, gender: string) {
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
  const { data } = await supabase
    .from('best_results_view')
    .select('*')
    .eq('distance_type', distanceType)
    .eq('gender', gender)
    .order('time_in_seconds', { ascending: true })
    .limit(5);
  return data || [];
}

function RankBadge({ rank }: { rank: number }) {
  if (rank <= 3) {
    const cls = rank === 1 ? 'medal-1' : rank === 2 ? 'medal-2' : 'medal-3';
    return (
      <span className={`${cls} w-8 h-8 flex items-center justify-center font-bold text-sm`}
        style={{ fontFamily: 'var(--font-heading)' }}>
        {rank}
      </span>
    );
  }
  return (
    <span className="w-8 h-8 flex items-center justify-center text-gray-400 font-bold text-sm border border-gray-200"
      style={{ fontFamily: 'var(--font-heading)' }}>
      {rank}
    </span>
  );
}

function LeaderboardSection({
  title, data, linkType, gender,
}: {
  title: string; data: any[]; linkType: string; gender: string;
}) {
  return (
    <div className="bg-white shadow-sm">
      {/* Section Header */}
      <div className="bg-[#1a1a1a] px-5 py-3 flex items-center justify-between">
        <h2 className="text-white text-lg font-bold uppercase tracking-wider" style={{ fontFamily: 'var(--font-heading)' }}>
          {title}
        </h2>
        <Link href={`/rankings?type=${linkType}&gender=${gender}`} className="btn-ironman text-xs">
          XEM TẤT CẢ <ChevronRight size={14} />
        </Link>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="ranking-table min-w-[800px]">
          <thead>
            <tr>
              <th style={{ width: '50px' }}>#</th>
              <th>VẬN ĐỘNG VIÊN</th>
              <th className="text-center">BƠI</th>
              <th className="text-center">ĐẠP</th>
              <th className="text-center">CHẠY</th>
              <th>SỰ KIỆN</th>
              <th className="text-right">THỜI GIAN</th>
            </tr>
          </thead>
          <tbody>
            {data.length === 0 ? (
              <tr>
                <td colSpan={7} className="text-center text-gray-400 py-10 italic">
                  Chưa có dữ liệu cho hạng mục này.
                </td>
              </tr>
            ) : (
              data.map((row: any, i: number) => (
                <tr key={row.id || i}>
                  <td><RankBadge rank={i + 1} /></td>
                  <td>
                    <Link href={`/athlete/${row.athlete_id}`}
                      className="font-bold text-[#1a1a1a] hover:text-[#ED1B2D] transition-colors">
                      {row.full_name}
                    </Link>
                    <div className="text-[11px] text-gray-400 uppercase tracking-wider mt-0.5">🇻🇳 VIE</div>
                  </td>
                  <td className="text-center font-mono text-gray-600 text-sm">{row.swim_time || '-'}</td>
                  <td className="text-center font-mono text-gray-600 text-sm">{row.bike_time || '-'}</td>
                  <td className="text-center font-mono text-gray-600 text-sm">{row.run_time || '-'}</td>
                  <td className="text-sm text-gray-600">
                    <Link href={`/race/${row.race_id}`} className="text-[#ED1B2D] hover:underline transition-colors font-medium">{row.race_name}</Link>
                  </td>
                  <td className="text-right font-black text-lg text-[#1a1a1a]" style={{ fontFamily: 'var(--font-heading)' }}>
                    {row.time_converted}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default async function HomePage() {
  const [full_m, full_f, half_m, half_f] = await Promise.all([
    getTop5('140.6', 'M'),
    getTop5('140.6', 'F'),
    getTop5('70.3', 'M'),
    getTop5('70.3', 'F'),
  ]);

  return (
    <>
      {/* ===== NAVBAR ===== */}
      <nav className="bg-[#1a1a1a] sticky top-0 z-50 shadow-lg">
        <div className="max-w-[1400px] mx-auto px-4 h-14 flex items-center justify-between">
          <Link href="/" className="text-white text-xl font-black uppercase tracking-wider" style={{ fontFamily: 'var(--font-heading)' }}>
            BEST <span className="text-[#ED1B2D]">TRIATHLON</span>.VN
          </Link>
          <div className="flex items-center gap-8">
            <Link href="/" className="text-white text-sm font-semibold uppercase tracking-wider hover:text-[#ED1B2D] transition-colors border-b-2 border-[#ED1B2D] pb-1">BXH</Link>
            <Link href="#" className="text-gray-300 text-sm font-semibold uppercase tracking-wider hover:text-white transition-colors">VĐV</Link>
            <Link href="#" className="text-gray-300 text-sm font-semibold uppercase tracking-wider hover:text-white transition-colors">Giải đấu</Link>
          </div>
        </div>
      </nav>

      {/* ===== BANNER AD ===== */}
      <div className="bg-[#111] py-3 flex justify-center">
        <a href="https://besttriathlon.vn" target="_blank" rel="noopener noreferrer">
          <img
            src="https://besttriathlon.vn/wp-content/uploads/banner_728x90.png"
            alt="Best Triathlon Vietnam Banner"
            width={728}
            height={90}
            className="max-w-full h-auto"
          />
        </a>
      </div>

      {/* ===== HERO ===== */}
      <div className="bg-[#1a1a1a] py-12 text-center">
        <h1 className="text-4xl md:text-5xl font-black text-white uppercase tracking-wider" style={{ fontFamily: 'var(--font-heading)' }}>
          BẢNG XẾP HẠNG TRIATHLON VIỆT NAM
        </h1>
        <div className="w-16 h-1 bg-[#ED1B2D] mx-auto mt-4"></div>
        <p className="text-gray-400 mt-4 text-sm max-w-xl mx-auto">
          Hệ thống tổng hợp tự động thành tích tốt nhất của các vận động viên người Việt. Dữ liệu được cập nhật liên tục từ hệ thống Ironman.
        </p>
      </div>

      {/* ===== RANKINGS GRID ===== */}
      <main className="max-w-[1400px] mx-auto px-4 py-10">
        <div className="grid grid-cols-1 gap-8">
          <LeaderboardSection title="IRONMAN 140.6 — NAM" data={full_m} linkType="full_ironman" gender="M" />
          <LeaderboardSection title="IRONMAN 140.6 — NỮ" data={full_f} linkType="full_ironman" gender="F" />
          <LeaderboardSection title="IRONMAN 70.3 — NAM" data={half_m} linkType="half_ironman" gender="M" />
          <LeaderboardSection title="IRONMAN 70.3 — NỮ" data={half_f} linkType="half_ironman" gender="F" />
        </div>
      </main>

      {/* ===== FOOTER ===== */}
      <footer className="bg-[#1a1a1a] text-white mt-8">
        <div className="max-w-[1400px] mx-auto px-4 py-10">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            <div>
              <div className="text-xl font-black uppercase tracking-wider" style={{ fontFamily: 'var(--font-heading)' }}>
                BEST <span className="text-[#ED1B2D]">TRIATHLON</span>.VN
              </div>
              <p className="text-gray-400 text-sm mt-1">Powered by Coach Nghĩa & AI Agent X</p>
            </div>
            <div className="text-gray-500 text-sm">
              © 2026 BestTriathlon.vn — All rights reserved.
            </div>
          </div>
        </div>
      </footer>
    </>
  );
}
