import { createClient } from '@supabase/supabase-js';
import Link from 'next/link';
import { Metadata } from 'next';
import { ChevronLeft, User, Calendar, Award } from 'lucide-react';

export const revalidate = 60; // Tự động làm mới cache mỗi 60s

async function getAthleteProfile(athleteId: string) {
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
  const { data: athlete } = await supabase.from('athletes').select('*').eq('id', athleteId).single();
  if (!athlete) return { athlete: null, results: [] };
  const { data: results } = await supabase
    .from('results').select('*, races(race_name, race_year, distance_type, event_date)')
    .eq('athlete_id', athleteId);
  
  const filteredResults = (results || []).filter((r: any) => r.races?.distance_type !== 'other');
  
  // Sắp xếp theo ngày giải đấu (mới nhất lên đầu)
  filteredResults.sort((a: any, b: any) => {
    const dateA = new Date(a.races?.event_date || `${a.races?.race_year}-01-01`).getTime();
    const dateB = new Date(b.races?.event_date || `${b.races?.race_year}-01-01`).getTime();
    return dateB - dateA;
  });

  return { athlete, results: filteredResults };
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const { athlete } = await getAthleteProfile(id);
  
  if (!athlete) return { title: 'Vận động viên không tồn tại' };

  return {
    title: `${athlete.full_name}`,
    description: `Xem hồ sơ thành tích và lịch sử thi đấu Triathlon của vận động viên ${athlete.full_name} tại BestTriathlon.vn.`,
    openGraph: {
      title: `${athlete.full_name} - Hồ sơ VĐV | BestTriathlon.vn`,
      description: `Thành tích và lịch sử thi đấu của ${athlete.full_name}.`,
    }
  };
}

export default async function AthleteProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { athlete, results } = await getAthleteProfile(id);

  if (!athlete) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f5f5f5]">
        <div className="text-center">
          <h1 className="text-2xl font-bold mb-4">Không tìm thấy vận động viên</h1>
          <Link href="/" className="text-[#ED1B2D] hover:underline font-bold">Về trang chủ</Link>
        </div>
      </div>
    );
  }

  // Tính PB (Chỉ lấy những kết quả FINISHER và thời gian > 0)
  const finishers = results.filter((r: any) => r.status === 'FINISHER' && r.time_in_seconds > 0);
  
  const pb140 = finishers
    .filter((r: any) => r.races?.distance_type === '140.6')
    .sort((a: any, b: any) => Number(a.time_in_seconds) - Number(b.time_in_seconds))[0];

  const pb703 = finishers
    .filter((r: any) => r.races?.distance_type === '70.3')
    .sort((a: any, b: any) => Number(a.time_in_seconds) - Number(b.time_in_seconds))[0];

  return (
    <>
      {/* Navbar */}
      <nav className="bg-[#1a1a1a] sticky top-0 z-50 shadow-lg">
        <div className="max-w-7xl mx-auto px-4 h-14 flex items-center justify-between">
          <Link href="/" className="text-white text-xl font-black uppercase tracking-wider" style={{ fontFamily: 'var(--font-heading)' }}>
            BEST <span className="text-[#ED1B2D]">TRIATHLON</span>.VN
          </Link>
          <div className="flex items-center gap-8">
            <Link href="/" className="text-gray-300 text-sm font-semibold uppercase tracking-wider hover:text-white transition-colors">BXH</Link>
            <Link href="/athletes" className="text-gray-300 text-sm font-semibold uppercase tracking-wider hover:text-white transition-colors">VĐV</Link>
            <Link href="/races" className="text-gray-300 text-sm font-semibold uppercase tracking-wider hover:text-white transition-colors">Giải đấu</Link>
          </div>
        </div>
      </nav>



      {/* Profile Header */}
      <div className="bg-[#1a1a1a] py-8">
        <div className="max-w-[1400px] mx-auto px-4">
          <Link href="/" className="inline-flex items-center gap-1 text-gray-400 hover:text-white text-sm mb-6 transition-colors">
            <ChevronLeft size={16} /> Về trang chủ
          </Link>
          <div className="flex items-start gap-6">
            <div className="w-20 h-20 bg-[#ED1B2D] flex items-center justify-center flex-shrink-0">
              <User size={40} className="text-white" />
            </div>
            <div>
              <h1 className="text-3xl md:text-4xl font-black text-white uppercase" style={{ fontFamily: 'var(--font-heading)' }}>
                {athlete.full_name}
              </h1>
              <div className="flex items-center gap-4 mt-2 text-gray-400 text-sm">
                <span>🇻🇳 Việt Nam</span>
                {athlete.gender && (
                  <span className="bg-white/10 text-xs font-bold px-2 py-1 text-white uppercase" style={{ fontFamily: 'var(--font-heading)' }}>
                    {athlete.gender === 'M' ? 'NAM' : 'NỮ'}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-8">
            <div className="bg-white/5 border border-white/10 p-4">
              <div className="text-xs text-gray-400 uppercase tracking-wider font-bold" style={{ fontFamily: 'var(--font-heading)' }}>Tổng số giải</div>
              <div className="text-2xl font-black text-white mt-1" style={{ fontFamily: 'var(--font-heading)' }}>{results.length}</div>
            </div>
            <div className="bg-white/5 border border-white/10 p-4">
              <div className="text-xs text-gray-400 uppercase tracking-wider font-bold" style={{ fontFamily: 'var(--font-heading)' }}>PB 140.6</div>
              <div className="text-2xl font-black text-[#ED1B2D] mt-1" style={{ fontFamily: 'var(--font-heading)' }}>{pb140?.time_converted || '—'}</div>
            </div>
            <div className="bg-white/5 border border-white/10 p-4">
              <div className="text-xs text-gray-400 uppercase tracking-wider font-bold" style={{ fontFamily: 'var(--font-heading)' }}>PB 70.3</div>
              <div className="text-2xl font-black text-[#ED1B2D] mt-1" style={{ fontFamily: 'var(--font-heading)' }}>{pb703?.time_converted || '—'}</div>
            </div>
            <div className="bg-white/5 border border-white/10 p-4">
              <div className="text-xs text-gray-400 uppercase tracking-wider font-bold" style={{ fontFamily: 'var(--font-heading)' }}>Contact ID</div>
              <div className="text-xs font-mono text-gray-300 mt-2 break-all">{athlete.ironman_contact_id || '—'}</div>
            </div>
          </div>
        </div>
      </div>

      {/* Race History */}
      <main className="max-w-[1400px] mx-auto px-4 py-8">
        <h2 className="text-xl font-black uppercase tracking-wider mb-4" style={{ fontFamily: 'var(--font-heading)' }}>
          <span className="inline-block w-1 h-6 bg-[#ED1B2D] mr-3 align-middle"></span>
          LỊCH SỬ THI ĐẤU
        </h2>

        <div className="bg-white shadow-sm overflow-x-auto">
          <table className="ranking-table min-w-[800px]">
            <thead>
              <tr>
                <th>SỰ KIỆN</th>
                <th>CỰ LY</th>
                <th className="text-center">BƠI</th>
                <th className="text-center">ĐẠP</th>
                <th className="text-center">CHẠY</th>
                <th>T1</th>
                <th>T2</th>
                <th className="text-right">THỜI GIAN</th>
                <th className="text-center" style={{ width: '60px' }}>CHỨNG NHẬN</th>
              </tr>
            </thead>
            <tbody>
              {results.length === 0 ? (
                <tr><td colSpan={9} className="text-center text-gray-400 py-10 italic">Chưa có dữ liệu thi đấu.</td></tr>
              ) : (
                results.map((res: any, i: number) => {
                  const isFinisher = res.status === 'FINISHER' && res.time_in_seconds > 0;
                  return (
                    <tr key={res.id || i}>
                      <td>
                        <Link href={`/race/${res.race_id}`} className="text-[#ED1B2D] hover:underline font-medium text-sm transition-colors">{res.races?.race_name}</Link>
                        <div className="text-xs text-gray-400 mt-0.5 flex items-center gap-1"><Calendar size={11} /> {res.races?.race_year}</div>
                      </td>
                      <td>
                        <span className={`text-xs font-bold px-2 py-1 uppercase ${
                          res.races?.distance_type === '140.6' ? 'bg-[#ED1B2D] text-white' : 'bg-[#1a1a1a] text-white'
                        }`} style={{ fontFamily: 'var(--font-heading)' }}>
                          {res.races?.distance_type}
                        </span>
                      </td>
                      <td className="text-center font-mono text-gray-600 text-sm">{res.swim_time && res.swim_time !== '00:00:00' ? res.swim_time : '-'}</td>
                      <td className="text-center font-mono text-gray-600 text-sm">{res.bike_time && res.bike_time !== '00:00:00' ? res.bike_time : '-'}</td>
                      <td className="text-center font-mono text-gray-600 text-sm">{res.run_time && res.run_time !== '00:00:00' ? res.run_time : '-'}</td>
                      <td className="font-mono text-gray-400 text-sm">{res.t1_time && res.t1_time !== '00:00:00' ? res.t1_time : '-'}</td>
                      <td className="font-mono text-gray-400 text-sm">{res.t2_time && res.t2_time !== '00:00:00' ? res.t2_time : '-'}</td>
                      <td className="text-right font-black text-lg" style={{ fontFamily: 'var(--font-heading)' }}>
                        {isFinisher ? res.time_converted : (
                          <span className="text-gray-400 text-sm font-bold">{res.status || 'DNF'}</span>
                        )}
                      </td>
                    <td className="text-center">
                      <Link href={`/certificate/${res.id}`} title="Xem chứng nhận"
                        className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-[#1a1a1a] text-[#ED1B2D] hover:bg-[#ED1B2D] hover:text-white transition-all group">
                        <Award size={16} />
                      </Link>
                    </td>
                  </tr>
                );
              })
            )}
            </tbody>
          </table>
        </div>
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
