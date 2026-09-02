"use client";

import { useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import { Award, Waves, Bike, Footprints, Download, Loader2 } from 'lucide-react';

export default function CertificateDownloader({ athlete, race, result }: { athlete: any, race: any, result: any }) {
  const certificateRef = useRef<HTMLDivElement>(null);
  const [isDownloading, setIsDownloading] = useState(false);

  const handleDownload = async () => {
    if (certificateRef.current) {
      try {
        setIsDownloading(true);
        // Add a small delay to ensure fonts/images are fully loaded (if any)
        await new Promise(resolve => setTimeout(resolve, 100));
        
        const dataUrl = await toPng(certificateRef.current, {
          cacheBust: true,
          pixelRatio: 2, // High quality
          style: {
            transform: 'scale(1)',
            transformOrigin: 'top left'
          }
        });

        // Safari không kích hoạt tải file đáng tin cậy với data: URI dài (ảnh pixelRatio 2 khá nặng).
        // Chuyển sang blob: URL để tải được trên mọi trình duyệt, kể cả Safari/WebKit.
        const blob = await (await fetch(dataUrl)).blob();
        const blobUrl = URL.createObjectURL(blob);

        const link = document.createElement('a');
        const safeName = athlete.full_name.replace(/[^a-z0-9]/gi, '_').toLowerCase();
        link.download = `BestTriathlon_${safeName}_${race.race_year}.png`;
        link.href = blobUrl;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(blobUrl);
      } catch (err: any) {
        console.error('Failed to download image', err);
        alert('Có lỗi xảy ra khi tải ảnh: ' + (err.message || err.toString()));
      } finally {
        setIsDownloading(false);
      }
    }
  };

  return (
    <>
      <div className="relative z-10 w-full max-w-3xl bg-[#1a1a1a] border border-[#333] shadow-2xl p-2 sm:p-4">
        {/* Certificate Content */}
        <div ref={certificateRef} className="border border-white/10 p-6 sm:p-12 relative overflow-hidden bg-gradient-to-br from-[#1a1a1a] to-[#0a0a0a]">
          
          {/* Watermark */}
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 opacity-[0.03] pointer-events-none">
            <Award size={400} />
          </div>

          {/* Header */}
          <div className="text-center mb-10">
            <div className="inline-block bg-white px-4 py-2 rounded-sm mb-4 border border-white/10">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/logo.png" alt="Triathlon Viet" className="h-8 object-contain" />
            </div>
            <h1 className="text-2xl sm:text-4xl text-white font-black uppercase tracking-widest" style={{ fontFamily: 'var(--font-heading)' }}>
              CHỨNG NHẬN THÀNH TÍCH
            </h1>
            <p className="text-[#ED1B2D] uppercase tracking-widest mt-2 font-bold text-sm sm:text-base">
              CERTIFICATE OF ACHIEVEMENT
            </p>
          </div>

          {/* Athlete Name */}
          <div className="text-center mb-10">
            <p className="text-gray-400 text-sm uppercase tracking-wider mb-2">Trao tặng cho vận động viên</p>
            <h2 className="text-3xl sm:text-5xl font-black text-white capitalize leading-tight" style={{ fontFamily: 'var(--font-heading)' }}>
              {athlete.full_name}
            </h2>
            <div className="flex items-center justify-center gap-3 mt-3">
              <span className="text-sm font-bold bg-white/10 px-3 py-1 text-gray-300 uppercase tracking-wider">{athlete.gender === 'M' ? 'NAM' : 'NỮ'}</span>
              <span className="text-sm font-bold bg-white/10 px-3 py-1 text-gray-300 uppercase tracking-wider">🇻🇳 {athlete.country_code}</span>
            </div>
          </div>

          {/* Race Info */}
          <div className="text-center mb-10">
            <p className="text-gray-400 text-sm uppercase tracking-wider mb-2">Đã hoàn thành xuất sắc giải đấu</p>
            <div className="inline-flex items-center gap-2 justify-center">
              <span className={`text-sm sm:text-base font-black px-3 py-1 uppercase ${
                race.distance_type === '140.6' ? 'bg-[#ED1B2D] text-white' : 'bg-white text-[#1a1a1a]'
              }`} style={{ fontFamily: 'var(--font-heading)' }}>
                {race.distance_type}
              </span>
              <h3 className="text-xl sm:text-2xl font-bold text-white leading-tight">
                {race.race_name}
              </h3>
            </div>
          </div>

          {/* Core Stats Box */}
          <div className="bg-black/50 border border-white/10 p-6 rounded-sm mb-8 text-center">
            <p className="text-gray-400 text-sm uppercase tracking-wider mb-2">Thành tích tổng (Finish Time)</p>
            <div className="text-4xl sm:text-6xl font-black text-[#ED1B2D]" style={{ fontFamily: 'var(--font-heading)' }}>
              {result.time_converted}
            </div>
            <div className="flex flex-wrap items-center justify-center gap-6 mt-4">
              {result.age_group_rank > 0 && result.age_group_rank < 99999 && (
                <div className="text-center">
                  <p className="text-[10px] text-gray-500 uppercase tracking-wider">Hạng Nhóm Tuổi</p>
                  <p className="text-lg font-bold text-white">#{result.age_group_rank}</p>
                </div>
              )}
              {result.gender_rank > 0 && result.gender_rank < 99999 && (
                <div className="text-center">
                  <p className="text-[10px] text-gray-500 uppercase tracking-wider">Hạng Giới Tính</p>
                  <p className="text-lg font-bold text-white">#{result.gender_rank}</p>
                </div>
              )}
              {result.age_group && (
                <div className="text-center">
                  <p className="text-[10px] text-gray-500 uppercase tracking-wider">Nhóm Tuổi</p>
                  <p className="text-lg font-bold text-white">{result.age_group}</p>
                </div>
              )}
              {result.vietnam_rank && (
                <div className="text-center">
                  <p className="text-[10px] text-gray-500 uppercase tracking-wider">Hạng Việt Nam</p>
                  <p className="text-lg font-bold text-white">#{result.vietnam_rank}</p>
                </div>
              )}
            </div>
          </div>

          {/* Split Times Grid */}
          <div className="grid grid-cols-3 gap-4 mb-4">
            <div className="col-span-1 text-center p-4 bg-white/5 border border-white/5 rounded-sm flex flex-col items-center justify-center gap-2">
              <Waves size={20} className="text-[#ED1B2D]" />
              <p className="text-[10px] sm:text-xs text-gray-500 uppercase tracking-wider">BƠI</p>
              <p className="font-mono text-lg sm:text-xl font-bold text-white">{result.swim_time || '-'}</p>
            </div>
            <div className="col-span-1 text-center p-4 bg-white/5 border border-white/5 rounded-sm flex flex-col items-center justify-center gap-2">
              <Bike size={20} className="text-[#ED1B2D]" />
              <p className="text-[10px] sm:text-xs text-gray-500 uppercase tracking-wider">ĐẠP</p>
              <p className="font-mono text-lg sm:text-xl font-bold text-white">{result.bike_time || '-'}</p>
            </div>
            <div className="col-span-1 text-center p-4 bg-white/5 border border-white/5 rounded-sm flex flex-col items-center justify-center gap-2">
              <Footprints size={20} className="text-[#ED1B2D]" />
              <p className="text-[10px] sm:text-xs text-gray-500 uppercase tracking-wider">CHẠY</p>
              <p className="font-mono text-lg sm:text-xl font-bold text-white">{result.run_time || '-'}</p>
            </div>
          </div>

          {/* Bottom Signature / Verification */}
          <div className="flex items-end justify-between mt-12 pt-6 border-t border-white/10">
            <div>
              <p className="text-[10px] text-gray-500 uppercase tracking-widest">Xác nhận bởi</p>
              <p className="font-bold text-sm text-gray-300" style={{ fontFamily: 'var(--font-heading)' }}>BEST TRIATHLON VN</p>
            </div>
            <div className="text-right">
              <p className="text-[10px] text-gray-500 uppercase tracking-widest font-black" style={{ fontFamily: 'var(--font-heading)' }}>BEST TRIATHLON VN</p>
            </div>
          </div>

        </div>
      </div>

      {/* Download Button */}
      <div className="mt-8 flex justify-center gap-4 z-10">
        <button 
          onClick={handleDownload} 
          disabled={isDownloading}
          className="flex items-center gap-2 bg-[#ED1B2D] text-white px-6 py-3 font-bold uppercase tracking-wider hover:bg-red-700 transition-colors rounded-sm text-sm shadow-xl disabled:opacity-70 disabled:cursor-not-allowed"
        >
          {isDownloading ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />} 
          {isDownloading ? 'Đang xử lý ảnh...' : 'Tải chứng nhận'}
        </button>
      </div>
    </>
  );
}
