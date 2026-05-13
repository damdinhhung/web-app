import { createClient } from '@supabase/supabase-js';
import Link from 'next/link';
import { Metadata } from 'next';
import { ChevronLeft, ChevronRight } from 'lucide-react';

const PAGE_SIZE = 25;

const TITLES: Record<string, Record<string, string>> = {
  full_ironman: { M: 'IRONMAN 140.6 — NAM', F: 'IRONMAN 140.6 — NỮ' },
  half_ironman: { M: 'IRONMAN 70.3 — NAM', F: 'IRONMAN 70.3 — NỮ' },
};
const DISTANCE_MAP: Record<string, string> = { full_ironman: '140.6', half_ironman: '70.3' };

async function getRankings(distanceType: string, gender: string, page: number, q?: string) {
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
  const from = (page - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;
  let query = supabase
    .from('best_results_view').select('*', { count: 'exact' })
    .eq('distance_type', distanceType).eq('gender', gender);
  
  if (q) {
    query = query.ilike('full_name', `%${q}%`);
  }
  
  const { data, count } = await query.order('time_in_seconds', { ascending: true }).range(from, to);
  return { data: data || [], total: count || 0 };
}

export async function generateMetadata({ searchParams }: { searchParams: Promise<{ type?: string; gender?: string }> }): Promise<Metadata> {
  const params = await searchParams;
  const type = params.type || 'full_ironman';
  const gender = params.gender || 'M';
  const title = TITLES[type]?.[gender] || 'Bảng xếp hạng Triathlon';

  return {
    title: `Bảng xếp hạng ${title}`,
    description: `Danh sách các vận động viên dẫn đầu bảng xếp hạng ${title} tại Việt Nam. Cập nhật mới nhất từ BestTriathlon.vn.`,
    openGraph: {
      title: `Bảng xếp hạng ${title} | BestTriathlon.vn`,
      description: `Xem những VĐV nhanh nhất Việt Nam cự ly ${title}.`,
    }
  };
}

export default async function RankingsPage({ searchParams }: { searchParams: Promise<{ type?: string; gender?: string; page?: string; q?: string }> }) {
  const params = await searchParams;
  const type = params.type || 'full_ironman';
  const gender = params.gender || 'M';
  const q = params.q || '';
  const page = parseInt(params.page || '1', 10);
  const distanceType = DISTANCE_MAP[type] || '140.6';
  const { data, total } = await getRankings(distanceType, gender, page, q);
  const totalPages = Math.ceil(total / PAGE_SIZE);
  const title = TITLES[type]?.[gender] || 'BXH Triathlon';

  return (
    <>
      {/* Navbar */}
      <nav className="bg-[#1a1a1a] sticky top-0 z-50 shadow-lg">
        <div className="max-w-[1400px] mx-auto px-4 h-14 flex items-center justify-between">
          <Link href="/" className="text-white text-xl font-black uppercase tracking-wider" style={{ fontFamily: 'var(--font-heading)' }}>
            BEST <span className="text-[#ED1B2D]">TRIATHLON</span>.VN
          </Link>
          <div className="flex items-center gap-8">
            <Link href="/" className="text-white text-sm font-semibold uppercase tracking-wider hover:text-[#ED1B2D] transition-colors border-b-2 border-[#ED1B2D] pb-1">BXH</Link>
            <Link href="/athletes" className="text-gray-300 text-sm font-semibold uppercase tracking-wider hover:text-white transition-colors">VĐV</Link>
            <Link href="/races" className="text-gray-300 text-sm font-semibold uppercase tracking-wider hover:text-white transition-colors">Giải đấu</Link>
          </div>
        </div>
      </nav>



      {/* Header */}
      <div className="bg-[#1a1a1a] py-8">
        <div className="max-w-[1400px] mx-auto px-4">
          <Link href="/" className="inline-flex items-center gap-1 text-gray-400 hover:text-white text-sm mb-4 transition-colors">
            <ChevronLeft size={16} /> Về trang chủ
          </Link>
          <h1 className="text-3xl md:text-4xl font-black text-white uppercase tracking-wider" style={{ fontFamily: 'var(--font-heading)' }}>
            {title}
          </h1>
          <div className="w-12 h-1 bg-[#ED1B2D] mt-3"></div>
          <p className="text-gray-400 mt-3 text-sm">Tổng cộng <span className="text-white font-bold">{total}</span> vận động viên</p>

          {/* Filters and Search */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mt-6">
            <div className="flex flex-wrap gap-2">
              {Object.entries(TITLES).map(([tKey, genders]) =>
                Object.entries(genders).map(([gKey, label]) => {
                  const isActive = tKey === type && gKey === gender;
                  return (
                    <Link key={`${tKey}-${gKey}`} href={`/rankings?type=${tKey}&gender=${gKey}${q ? `&q=${q}` : ''}`}
                      className={`px-4 py-2 text-sm font-bold uppercase tracking-wider transition-all ${
                        isActive ? 'bg-[#ED1B2D] text-white' : 'bg-white/10 text-gray-300 hover:bg-white/20'
                      }`} style={{ fontFamily: 'var(--font-heading)' }}>
                      {label}
                    </Link>
                  );
                })
              )}
            </div>
            
            <form action="/rankings" method="GET" className="flex">
              <input type="hidden" name="type" value={type} />
              <input type="hidden" name="gender" value={gender} />
              <input 
                type="text" 
                name="q" 
                defaultValue={q} 
                placeholder="Tên vận động viên..." 
                className="px-4 py-2 bg-white/10 text-white border border-white/20 focus:border-[#ED1B2D] focus:outline-none placeholder-gray-500"
              />
              <button type="submit" className="bg-[#ED1B2D] text-white px-4 font-bold uppercase" style={{ fontFamily: 'var(--font-heading)' }}>
                Tìm kiếm
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* Table */}
      <main className="max-w-[1400px] mx-auto px-4 py-8">
        <div className="bg-white shadow-sm overflow-x-auto">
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
              {data.map((row: any, i: number) => {
                const rank = (page - 1) * PAGE_SIZE + i + 1;
                return (
                  <tr key={row.id || i}>
                    <td>
                      <span className={`w-8 h-8 flex items-center justify-center font-bold text-sm ${
                        rank === 1 ? 'medal-1' : rank === 2 ? 'medal-2' : rank === 3 ? 'medal-3' : 'text-gray-400 border border-gray-200'
                      }`} style={{ fontFamily: 'var(--font-heading)' }}>{rank}</span>
                    </td>
                    <td>
                      <Link href={`/athlete/${row.athlete_id}`} className="font-bold text-[#1a1a1a] hover:text-[#ED1B2D] transition-colors">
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
                    <td className="text-right font-black text-lg text-[#1a1a1a]" style={{ fontFamily: 'var(--font-heading)' }}>{row.time_converted}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-center gap-2 mt-8">
            {page > 1 && (
              <Link href={`/rankings?type=${type}&gender=${gender}&page=${page - 1}`}
                className="flex items-center gap-1 px-4 py-2 bg-[#1a1a1a] text-white text-sm font-bold uppercase hover:bg-[#ED1B2D] transition" style={{ fontFamily: 'var(--font-heading)' }}>
                <ChevronLeft size={16} /> TRƯỚC
              </Link>
            )}
            {Array.from({ length: totalPages }, (_, i) => i + 1)
              .filter(p => p === 1 || p === totalPages || Math.abs(p - page) <= 2)
              .map((p, idx, arr) => (
                <span key={p}>
                  {idx > 0 && arr[idx - 1] !== p - 1 && <span className="text-gray-400 px-1">...</span>}
                  <Link href={`/rankings?type=${type}&gender=${gender}&page=${p}`}
                    className={`w-10 h-10 flex items-center justify-center text-sm font-bold transition ${
                      p === page ? 'bg-[#ED1B2D] text-white' : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-100'
                    }`} style={{ fontFamily: 'var(--font-heading)' }}>{p}</Link>
                </span>
              ))}
            {page < totalPages && (
              <Link href={`/rankings?type=${type}&gender=${gender}&page=${page + 1}`}
                className="flex items-center gap-1 px-4 py-2 bg-[#1a1a1a] text-white text-sm font-bold uppercase hover:bg-[#ED1B2D] transition" style={{ fontFamily: 'var(--font-heading)' }}>
                SAU <ChevronRight size={16} />
              </Link>
            )}
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="bg-[#1a1a1a] text-white mt-8">
        <div className="max-w-[1400px] mx-auto px-4 py-10 flex flex-col md:flex-row items-center justify-between gap-4">
          <div>
            <div className="text-xl font-black uppercase tracking-wider" style={{ fontFamily: 'var(--font-heading)' }}>
              BEST <span className="text-[#ED1B2D]">TRIATHLON</span>.VN
            </div>
            <p className="text-gray-400 text-sm mt-1">Powered by Coach Nghĩa & AI Agent X</p>
          </div>
          <div className="text-gray-500 text-sm">© 2026 BestTriathlon.vn</div>
        </div>
      </footer>
    </>
  );
}
