import { createClient } from '@supabase/supabase-js';
import Link from 'next/link';
import { ChevronLeft, MapPin, Calendar, Users } from 'lucide-react';

async function getRaces(q?: string) {
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
  
  let query = supabase
    .from('races')
    .select('*')
    .in('distance_type', ['140.6', '70.3']);

  if (q) {
    query = query.ilike('race_name', `%${q}%`);
  }

  const { data } = await query.order('race_year', { ascending: false }).order('race_name');

  // Get result counts per race
  const races = data || [];
  const racesWithCounts = await Promise.all(
    races.map(async (race) => {
      const { count } = await supabase
        .from('results')
        .select('id', { count: 'exact', head: true })
        .eq('race_id', race.id)
        .not('time_in_seconds', 'is', null)
        .gt('time_in_seconds', 0);
      return { ...race, athlete_count: count || 0 };
    })
  );

  return racesWithCounts;
}

export default async function RacesPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const params = await searchParams;
  const q = params.q || '';
  const races = await getRaces(q);

  // Group by year
  const grouped: Record<number, typeof races> = {};
  for (const race of races) {
    const year = race.race_year;
    if (!grouped[year]) grouped[year] = [];
    grouped[year].push(race);
  }
  const years = Object.keys(grouped).map(Number).sort((a, b) => b - a);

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
            <Link href="/athletes" className="text-gray-300 text-sm font-semibold uppercase tracking-wider hover:text-white transition-colors">VĐV</Link>
            <Link href="/races" className="text-white text-sm font-semibold uppercase tracking-wider hover:text-[#ED1B2D] transition-colors border-b-2 border-[#ED1B2D] pb-1">Giải đấu</Link>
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
            DANH SÁCH GIẢI ĐẤU
          </h1>
          <div className="w-12 h-1 bg-[#ED1B2D] mt-3"></div>
          <p className="text-gray-400 mt-3 text-sm">Tổng cộng <span className="text-white font-bold">{races.length}</span> giải đấu</p>

          <form action="/races" method="GET" className="flex mt-6 max-w-md">
            <input 
              type="text" 
              name="q" 
              defaultValue={q} 
              placeholder="Tìm giải đấu..." 
              className="flex-1 px-4 py-2 bg-white/10 text-white border border-white/20 focus:border-[#ED1B2D] focus:outline-none placeholder-gray-500"
            />
            <button type="submit" className="bg-[#ED1B2D] text-white px-4 font-bold uppercase" style={{ fontFamily: 'var(--font-heading)' }}>
              Tìm kiếm
            </button>
          </form>
        </div>
      </div>

      {/* Content */}
      <main className="max-w-[1400px] mx-auto px-4 py-8">
        {years.map(year => (
          <div key={year} className="mb-10">
            <h2 className="text-2xl font-black uppercase tracking-wider mb-4 flex items-center gap-3" style={{ fontFamily: 'var(--font-heading)' }}>
              <Calendar size={22} className="text-[#ED1B2D]" />
              {year}
              <span className="text-sm font-normal text-gray-400">({grouped[year].length} giải)</span>
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {grouped[year].map(race => (
                <Link key={race.id} href={`/race/${race.id}`}
                  className="bg-white border border-gray-200 p-5 hover:shadow-lg hover:border-[#ED1B2D] transition-all group">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1">
                      <div className="text-xs font-bold uppercase tracking-wider text-[#ED1B2D] mb-1" style={{ fontFamily: 'var(--font-heading)' }}>
                        {race.distance_type === '140.6' ? 'IRONMAN' : 'IRONMAN 70.3'}
                      </div>
                      <div className="font-bold text-[#1a1a1a] group-hover:text-[#ED1B2D] transition-colors leading-tight">
                        {race.race_name}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-4 mt-3 text-xs text-gray-500">
                    <span className="flex items-center gap-1">
                      <Users size={13} />
                      {race.athlete_count} VĐV
                    </span>
                    <span className={`px-2 py-0.5 font-bold uppercase tracking-wider ${
                      race.distance_type === '140.6' ? 'bg-[#1a1a1a] text-white' : 'bg-[#ED1B2D] text-white'
                    }`} style={{ fontFamily: 'var(--font-heading)', fontSize: '10px' }}>
                      {race.distance_type}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        ))}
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
