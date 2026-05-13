import { MetadataRoute } from 'next';
import { createClient } from '@supabase/supabase-js';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = 'https://besttriathlon.vn';
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  // 1. Static Routes
  const staticRoutes: MetadataRoute.Sitemap = [
    { url: baseUrl, lastModified: new Date(), changeFrequency: 'daily', priority: 1 },
    { url: `${baseUrl}/athletes`, lastModified: new Date(), changeFrequency: 'daily', priority: 0.8 },
    { url: `${baseUrl}/races`, lastModified: new Date(), changeFrequency: 'daily', priority: 0.8 },
    { url: `${baseUrl}/rankings`, lastModified: new Date(), changeFrequency: 'daily', priority: 0.9 },
  ];

  // 2. Dynamic Athlete Routes
  const { data: athletes } = await supabase.from('athletes').select('id');
  const athleteRoutes: MetadataRoute.Sitemap = (athletes || []).map((athlete) => ({
    url: `${baseUrl}/athlete/${athlete.id}`,
    lastModified: new Date(),
    changeFrequency: 'weekly',
    priority: 0.7,
  }));

  // 3. Dynamic Race Routes
  const { data: races } = await supabase.from('races').select('id');
  const raceRoutes: MetadataRoute.Sitemap = (races || []).map((race) => ({
    url: `${baseUrl}/race/${race.id}`,
    lastModified: new Date(),
    changeFrequency: 'monthly',
    priority: 0.6,
  }));

  return [...staticRoutes, ...athleteRoutes, ...raceRoutes];
}
