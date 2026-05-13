import { createClient } from '@supabase/supabase-js';
import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';

const PAGE_SIZE = 50;

async function getAthletes(page: number, q?: string) {
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
  const from = (page - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;

  let query = supabase
    .from('athletes')
    .select('*', { count: 'exact' })
    .eq('country_code', 'VN');
  
  if (q) {
    query = query.ilike('full_name', `%${q}%`);
  }

  const { data, count } = await query.order('full_name').range(from, to);

  // Get race count for each athlete
  const athletes = data || [];
  const athletesWithStats = await Promise.all(
    athletes.map(async (athlete) => {
      const { count: raceCount } = await supabase
        .from('results')
        .select('id', { count: 'exact', head: true })
        .eq('athlete_id', athlete.id)
        .not('time_in_seconds', 'is', null)
        .gt('time_in_seconds', 0);
      return { ...athlete, race_count: raceCount || 0 };
    })
  );

  return { data: athletesWithStats, total: count || 0 };
}

export default async function AthletesPage({ searchParams }: { searchParams: Promise<{ page?: string; q?: string }> }) {
  const params = await searchParams;
  const q = params.q || '';
  const page = parseInt(params.page || '1', 10);
  const { data, total } = await getAthletes(page, q);
  const totalPages = Math.ceil(total / PAGE_SIZE);

  return (
    <>
      {/* Navbar */}
      <nav className="bg-[#1a1a1a] sticky top-0 z-50 shadow-lg">
        <div className="max-w-[1400px] mx-auto px-4 h-14 flex items-center justify-between">
          <Link href="/" className="text-white text-xl font-black uppercase tracking-wider" style={{ fontFamily: 'var(--font-heading)' }}>
            BEST <span className="text-[#ED1B2D]">TRIATHLON</span>.VN
          </Link>
          <div className="flex items-center gap-8">
            <Link href="/" className="text-gray-300 text-sm font-semibold uppercase tracking-wider hover:text-white transition-colors">BXH</Link>
            <Link href="/athletes" className="text-white text-sm font-semibold uppercase tracking-wider hover:text-[#ED1B2D] transition-colors border-b-2 border-[#ED1B2D] pb-1">VĐV</Link>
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
            VẬN ĐỘNG VIÊN VIỆT NAM
          </h1>
          <div className="w-12 h-1 bg-[#ED1B2D] mt-3"></div>
          <p className="text-gray-400 mt-3 text-sm">Tổng cộng <span className="text-white font-bold">{total}</span> vận động viên</p>

          <form action="/athletes" method="GET" className="flex mt-6 max-w-md">
            <input 
              type="text" 
              name="q" 
              defaultValue={q} 
              placeholder="Tên vận động viên..." 
              className="flex-1 px-4 py-2 bg-white/10 text-white border border-white/20 focus:border-[#ED1B2D] focus:outline-none placeholder-gray-500"
            />
            <button type="submit" className="bg-[#ED1B2D] text-white px-4 font-bold uppercase" style={{ fontFamily: 'var(--font-heading)' }}>
              Tìm kiếm
            </button>
          </form>
        </div>
      </div>

      {/* Table */}
      <main className="max-w-[1400px] mx-auto px-4 py-8">
        <div className="bg-white shadow-sm overflow-x-auto">
          <table className="ranking-table min-w-[600px]">
            <thead>
              <tr>
                <th style={{ width: '50px' }}>#</th>
                <th>VẬN ĐỘNG VIÊN</th>
                <th className="text-center">GIỚI TÍNH</th>
                <th className="text-center">SỐ GIẢI ĐÃ THI</th>
              </tr>
            </thead>
            <tbody>
              {data.map((athlete: any, i: number) => {
                const rank = (page - 1) * PAGE_SIZE + i + 1;
                return (
                  <tr key={athlete.id}>
                    <td>
                      <span className="text-gray-400 font-bold text-sm">{rank}</span>
                    </td>
                    <td>
                      <Link href={`/athlete/${athlete.id}`} className="font-bold text-[#1a1a1a] hover:text-[#ED1B2D] transition-colors">
                        {athlete.full_name}
                      </Link>
                      <div className="text-[11px] text-gray-400 uppercase tracking-wider mt-0.5">🇻🇳 VIE</div>
                    </td>
                    <td className="text-center">
                      {athlete.gender === 'M' ? (
                        <span className="inline-block px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-blue-100 text-blue-700">NAM</span>
                      ) : athlete.gender === 'F' ? (
                        <span className="inline-block px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-pink-100 text-pink-700">NỮ</span>
                      ) : (
                        <span className="text-gray-400 text-sm">-</span>
                      )}
                    </td>
                    <td className="text-center font-bold text-[#1a1a1a]" style={{ fontFamily: 'var(--font-heading)' }}>
                      {athlete.race_count}
                    </td>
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
              <Link href={`/athletes?page=${page - 1}${q ? `&q=${q}` : ''}`}
                className="flex items-center gap-1 px-4 py-2 bg-[#1a1a1a] text-white text-sm font-bold uppercase hover:bg-[#ED1B2D] transition" style={{ fontFamily: 'var(--font-heading)' }}>
                <ChevronLeft size={16} /> TRƯỚC
              </Link>
            )}
            {Array.from({ length: totalPages }, (_, i) => i + 1)
              .filter(p => p === 1 || p === totalPages || Math.abs(p - page) <= 2)
              .map((p, idx, arr) => (
                <span key={p}>
                  {idx > 0 && arr[idx - 1] !== p - 1 && <span className="text-gray-400 px-1">...</span>}
                  <Link href={`/athletes?page=${p}${q ? `&q=${q}` : ''}`}
                    className={`w-10 h-10 flex items-center justify-center text-sm font-bold transition ${
                      p === page ? 'bg-[#ED1B2D] text-white' : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-100'
                    }`} style={{ fontFamily: 'var(--font-heading)' }}>{p}</Link>
                </span>
              ))}
            {page < totalPages && (
              <Link href={`/athletes?page=${page + 1}${q ? `&q=${q}` : ''}`}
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
            <p className="text-gray-400 text-sm mt-1">Powered by Coach Nghĩa &amp; AI Agent X</p>
          </div>
          <div className="text-gray-500 text-sm">© 2026 BestTriathlon.vn</div>
        </div>
      </footer>
    </>
  );
}
