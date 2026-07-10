import { createClient } from '@supabase/supabase-js';
import Link from 'next/link';
import { Metadata } from 'next';
import { ChevronLeft } from 'lucide-react';
import { notFound } from 'next/navigation';
import CertificateDownloader from '@/components/CertificateDownloader';

async function getResultDetails(resultId: string) {
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
  
  const { data, error } = await supabase
    .from('results')
    .select(`
      *,
      athletes(full_name, gender, country_code),
      races(race_name, race_year, distance_type)
    `)
    .eq('id', resultId)
    .single();

  if (error || !data) return null;

  // Tính Hạng Việt Nam (Vietnam Rank)
  const { count } = await supabase
    .from('results')
    .select('*', { count: 'exact', head: true })
    .eq('race_id', data.race_id)
    .lt('time_in_seconds', data.time_in_seconds);

  return {
    ...data,
    vietnam_rank: (count || 0) + 1
  };
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const result = await getResultDetails(id);
  
  if (!result) return { title: 'Chứng nhận không tồn tại' };

  const athlete = result.athletes;
  const race = result.races;

  return {
    title: `Chứng nhận: ${athlete.full_name} - ${race.race_name}`,
    description: `Xem chứng nhận thành tích của vận động viên ${athlete.full_name} tại giải ${race.race_name}.`,
    openGraph: {
      title: `Chứng nhận thành tích: ${athlete.full_name}`,
      description: `Kết quả thi đấu Triathlon tại ${race.race_name}.`,
    }
  };
}

export default async function CertificatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const result = await getResultDetails(id);
  
  if (!result) return notFound();

  const athlete = result.athletes;
  const race = result.races;

  return (
    <>
      {/* Navbar Minimalist */}
      <nav className="bg-[#1a1a1a] sticky top-0 z-50 shadow-lg">
        <div className="max-w-[1400px] mx-auto px-4 h-14 flex items-center justify-between">
          <Link href="/" className="text-white text-xl font-black uppercase tracking-wider" style={{ fontFamily: 'var(--font-heading)' }}>
            BEST <span className="text-[#ED1B2D]">TRIATHLON</span>.VN
          </Link>
          <Link href={`/athlete/${result.athlete_id}`} className="text-gray-300 text-sm font-semibold uppercase hover:text-white flex items-center gap-1 transition-colors">
            <ChevronLeft size={16} /> Quay lại hồ sơ
          </Link>
        </div>
      </nav>

      {/* Certificate Viewer Area */}
      <main className="min-h-screen bg-[#111] py-10 px-4 flex flex-col items-center justify-center relative overflow-hidden">
        
        {/* Background decorative elements */}
        <div className="absolute top-0 left-0 w-full h-full overflow-hidden opacity-20 pointer-events-none">
          <div className="absolute top-[-20%] right-[-10%] w-[50%] h-[50%] bg-[#ED1B2D] blur-[150px] rounded-full"></div>
          <div className="absolute bottom-[-20%] left-[-10%] w-[40%] h-[40%] bg-[#ED1B2D] blur-[120px] rounded-full"></div>
        </div>

        {/* Client Component for Downloadable Certificate */}
        <CertificateDownloader athlete={athlete} race={race} result={result} />

      </main>
    </>
  );
}
