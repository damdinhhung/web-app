import { createClient } from '@supabase/supabase-js';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, MapPin, Calendar } from 'lucide-react';

const PAGE_SIZE = 25;

async function getRaceResults(raceId: string, page: number, q?: string) {
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
  
  const { data: race } = await supabase.from('races').select('*').eq('id', raceId).single();
  if (!race) return { race: null, data: [], total: 0 };

  const from = (page - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;

  let query;
  if (q) {
    query = supabase
      .from('results')
      .select('*, athletes!inner(id, full_name, gender, country_code)', { count: 'exact' })
      .eq('race_id', raceId)
      .not('time_in_seconds', 'is', null)
      .gt('time_in_seconds', 0)
      .ilike('athletes.full_name', `%${q}%`);
  } else {
    query = supabase
      .from('results')
      .select('*, athletes(id, full_name, gender, country_code)', { count: 'exact' })
      .eq('race_id', raceId)
      .not('time_in_seconds', 'is', null)
      .gt('time_in_seconds', 0);
  }

  const { data, count } = await query.order('time_in_seconds', { ascending: true }).range(from, to);
  
  // Get total stats
  const { count: totalMale } = await supabase.from('results').select('id, athletes!inner(gender)', { count: 'exact', head: true }).eq('race_id', raceId).eq('athletes.gender', 'M').not('time_in_seconds', 'is', null).gt('time_in_seconds', 0);
  const { count: totalFemale } = await supabase.from('results').select('id, athletes!inner(gender)', { count: 'exact', head: true }).eq('race_id', raceId).eq('athletes.gender', 'F').not('time_in_seconds', 'is', null).gt('time_in_seconds', 0);

  return { 
    race, 
    data: data || [], 
    total: count || 0,
    totalMale: totalMale || 0,
    totalFemale: totalFemale || 0
  };
}

export default async function RacePage({ params, searchParams }: { params: Promise<{ id: string }>, searchParams: Promise<{ page?: string; q?: string }> }) {
  const { id } = await params;
  const sParams = await searchParams;
  
  const q = sParams.q || '';
  const page = parseInt(sParams.page || '1', 10);

  const { race, data, total, totalMale, totalFemale } = await getRaceResults(id, page, q);

  if (!race) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f5f5f5]">
        <div className="text-center">
          <h1 className="text-2xl font-bold mb-4">Không tìm thấy giải đấu</h1>
          <Link href="/" className="text-[#ED1B2D] hover:underline font-bold">Về trang chủ</Link>
        </div>
      </div>
    );
  }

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
            <Link href="#" className="text-gray-300 text-sm font-semibold uppercase tracking-wider hover:text-white transition-colors">VĐV</Link>
            <Link href="#" className="text-gray-300 text-sm font-semibold uppercase tracking-wider hover:text-white transition-colors">Giải đấu</Link>
          </div>
        </div>
      </nav>

      {/* Banner */}
      <div className="bg-[#111] py-3 flex justify-center">
        <a href="https://besttriathlon.vn" target="_blank" rel="noopener noreferrer">
          <img src="https://besttriathlon.vn/wp-content/uploads/banner_728x90.png" alt="Banner" width={728} height={90} className="max-w-full h-auto" />
        </a>
      </div>

      {/* Race Header */}
      <div className="bg-[#1a1a1a] py-8">
        <div className="max-w-[1400px] mx-auto px-4">
          <Link href="/" className="inline-flex items-center gap-1 text-gray-400 hover:text-white text-sm mb-6 transition-colors">
            <ChevronLeft size={16} /> Về trang chủ
          </Link>
          <div className="flex items-start gap-4">
            <span className={`text-sm font-bold px-3 py-1.5 uppercase mt-1 flex-shrink-0 ${
              race.distance_type === '140.6' ? 'bg-[#ED1B2D] text-white' : 'bg-white text-[#1a1a1a]'
            }`} style={{ fontFamily: 'var(--font-heading)' }}>
              {race.distance_type || 'TRI'}
            </span>
            <div>
              <h1 className="text-3xl md:text-4xl font-black text-white uppercase" style={{ fontFamily: 'var(--font-heading)' }}>
                {race.race_name}
              </h1>
              <div className="flex items-center gap-6 mt-3 text-gray-400 text-sm">
                <span className="flex items-center gap-1"><Calendar size={14} /> {race.race_year}</span>
                <span className="flex items-center gap-1"><MapPin size={14} /> {race.brand || 'Ironman'}</span>
              </div>
            </div>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-3 gap-4 mt-8">
            <div className="bg-white/5 border border-white/10 p-4">
              <div className="text-xs text-gray-400 uppercase tracking-wider font-bold" style={{ fontFamily: 'var(--font-heading)' }}>Tổng VĐV Việt Nam</div>
              <div className="text-2xl font-black text-white mt-1" style={{ fontFamily: 'var(--font-heading)' }}>{totalMale + totalFemale}</div>
            </div>
            <div className="bg-white/5 border border-white/10 p-4">
              <div className="text-xs text-gray-400 uppercase tracking-wider font-bold" style={{ fontFamily: 'var(--font-heading)' }}>Nam</div>
              <div className="text-2xl font-black text-white mt-1" style={{ fontFamily: 'var(--font-heading)' }}>{totalMale}</div>
            </div>
            <div className="bg-white/5 border border-white/10 p-4">
              <div className="text-xs text-gray-400 uppercase tracking-wider font-bold" style={{ fontFamily: 'var(--font-heading)' }}>Nữ</div>
              <div className="text-2xl font-black text-white mt-1" style={{ fontFamily: 'var(--font-heading)' }}>{totalFemale}</div>
            </div>
          </div>
          
          {/* Filters and Search */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mt-8">
            <div className="text-white text-lg font-bold uppercase tracking-wider" style={{ fontFamily: 'var(--font-heading)' }}>
              KẾT QUẢ THI ĐẤU
            </div>
            
            <form action={`/race/${id}`} method="GET" className="flex">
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

      {/* Results Tables */}
      <main className="max-w-[1400px] mx-auto px-4 py-8 space-y-8">
        <div className="bg-white shadow-sm overflow-x-auto">
          <table className="ranking-table min-w-[800px]">
            <thead>
              <tr>
                <th style={{ width: '50px' }}>#</th>
                <th>VẬN ĐỘNG VIÊN</th>
                <th className="text-center">BƠI</th>
                <th className="text-center">ĐẠP</th>
                <th className="text-center">CHẠY</th>
                <th>T1</th>
                <th>T2</th>
                <th className="text-right">THỜI GIAN</th>
              </tr>
            </thead>
            <tbody>
              {data.length === 0 ? (
                <tr><td colSpan={8} className="text-center text-gray-400 py-10 italic">Chưa có dữ liệu.</td></tr>
              ) : (
                data.map((res: any, i: number) => {
                  const rank = (page - 1) * PAGE_SIZE + i + 1;
                  return (
                    <tr key={res.id || i}>
                      <td>
                        <span className={`w-8 h-8 flex items-center justify-center font-bold text-sm ${
                          rank === 1 ? 'medal-1' : rank === 2 ? 'medal-2' : rank === 3 ? 'medal-3' : 'text-gray-400 border border-gray-200'
                        }`} style={{ fontFamily: 'var(--font-heading)' }}>{rank}</span>
                      </td>
                      <td>
                        <Link href={`/athlete/${res.athletes?.id}`} className="font-bold text-[#1a1a1a] hover:text-[#ED1B2D] transition-colors">
                          {res.athletes?.full_name}
                        </Link>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="text-[11px] text-gray-400 uppercase tracking-wider">🇻🇳 VIE</span>
                          {res.athletes?.gender && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-gray-200 text-gray-700 uppercase">
                              {res.athletes.gender === 'M' ? 'NAM' : 'NỮ'}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="text-center font-mono text-gray-600 text-sm">{res.swim_time || '-'}</td>
                      <td className="text-center font-mono text-gray-600 text-sm">{res.bike_time || '-'}</td>
                      <td className="text-center font-mono text-gray-600 text-sm">{res.run_time || '-'}</td>
                      <td className="font-mono text-gray-400 text-sm">{res.t1_time || '-'}</td>
                      <td className="font-mono text-gray-400 text-sm">{res.t2_time || '-'}</td>
                      <td className="text-right font-black text-lg text-[#1a1a1a]" style={{ fontFamily: 'var(--font-heading)' }}>{res.time_converted}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-center gap-2 mt-8">
            {page > 1 && (
              <Link href={`/race/${id}?page=${page - 1}${q ? `&q=${q}` : ''}`}
                className="flex items-center gap-1 px-4 py-2 bg-[#1a1a1a] text-white text-sm font-bold uppercase hover:bg-[#ED1B2D] transition" style={{ fontFamily: 'var(--font-heading)' }}>
                <ChevronLeft size={16} /> TRƯỚC
              </Link>
            )}
            {Array.from({ length: totalPages }, (_, i) => i + 1)
              .filter(p => p === 1 || p === totalPages || Math.abs(p - page) <= 2)
              .map((p, idx, arr) => (
                <span key={p}>
                  {idx > 0 && arr[idx - 1] !== p - 1 && <span className="text-gray-400 px-1">...</span>}
                  <Link href={`/race/${id}?page=${p}${q ? `&q=${q}` : ''}`}
                    className={`w-10 h-10 flex items-center justify-center text-sm font-bold transition ${
                      p === page ? 'bg-[#ED1B2D] text-white' : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-100'
                    }`} style={{ fontFamily: 'var(--font-heading)' }}>{p}</Link>
                </span>
              ))}
            {page < totalPages && (
              <Link href={`/race/${id}?page=${page + 1}${q ? `&q=${q}` : ''}`}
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
