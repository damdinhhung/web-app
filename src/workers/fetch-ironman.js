const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env.local' });

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const YEARS = [2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025];
const COUNTRY = 'Vietnam';

async function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function fetchAndSync(year, clearFirst = false) {
  console.log(`\n--- Fetching Ironman data for ${year} (with Pagination) ---`);
  
  if (clearFirst) {
    console.log(`Clearing existing data for ${year}...`);
    // Delete results for this year's race
    const { data: race } = await supabase.from('races').select('id').eq('race_year', year).eq('brand', 'Ironman').maybeSingle();
    if (race) {
      await supabase.from('results').delete().eq('race_id', race.id);
    }
  }

  const pageSize = 50;
  let currentPage = 1;
  let totalCount = 0;

  do {
    const url = `https://labs-v2.competitor.com/api/ranks?seasonsname=${year}%20Overall&country=${COUNTRY}&agegroup=All&page=${currentPage}&pageSize=${pageSize}`;
    console.log(`Fetching page ${currentPage}...`);
    
    try {
      const response = await fetch(url);
      const result = await response.json();
      const athletesData = result.resultsJson?.data || [];
      totalCount = result.resultsJson?.totalCount || 0;

      if (currentPage === 1) {
        console.log(`Total athletes to fetch: ${totalCount}`);
      }

      console.log(`Processing ${athletesData.length} athletes from page ${currentPage}...`);

      for (const item of athletesData) {
        // 1. Ensure Athlete exists
        let athleteId;
        const { data: existingAthlete } = await supabase
          .from('athletes')
          .select('id')
          .eq('full_name', item.athlete)
          .maybeSingle();

        if (existingAthlete) {
          athleteId = existingAthlete.id;
        } else {
          const { data: newAthlete, error: aError } = await supabase
            .from('athletes')
            .insert({
              full_name: item.athlete,
              country_code: item.CountryISO2,
              gender: item.Gender,
            })
            .select()
            .single();
          if (aError) console.error('Error creating athlete:', aError);
          athleteId = newAthlete?.id;
        }

        if (!athleteId) continue;

        // 2. Ensure Race exists
        let raceId;
        const { data: existingRace } = await supabase
          .from('races')
          .select('id')
          .eq('race_name', `${year} Ironman Overall`)
          .eq('race_year', year)
          .maybeSingle();

        if (existingRace) {
          raceId = existingRace.id;
        } else {
          const { data: newRace, error: rError } = await supabase
            .from('races')
            .insert({
              race_name: `${year} Ironman Overall`,
              race_year: year,
              brand: 'Ironman',
            })
            .select()
            .single();
          if (rError) console.error('Error creating race:', rError);
          raceId = newRace?.id;
        }

        if (!raceId) continue;

        // 3. Insert Result
        const { error: resError } = await supabase
          .from('results')
          .upsert({
            athlete_id: athleteId,
            race_id: raceId,
            source_rank_id: item.RankId,
            time_converted: item.TimeConverted,
            time_in_seconds: item.TimeInSeconds,
            points: item.Points,
            age_group: item.AgeGroup,
            age_group_rank: item.AgeGroupRank,
            overall_rank: item.CountryAgeGroupRank,
          }, { onConflict: 'source_rank_id' });

        if (resError) console.error('Error inserting result:', resError);
      }

      currentPage++;
      await delay(1000); // Throttling between pages
    } catch (error) {
      console.error(`Failed to fetch page ${currentPage} for ${year}:`, error);
      break;
    }
  } while ((currentPage - 1) * pageSize < totalCount);

  console.log(`Completed sync for ${year}.`);
}

async function run() {
  // Test với năm 2025 trước theo yêu cầu của Hưng
  await fetchAndSync(2025, true); 
  console.log('\n--- SYNC COMPLETED ---');
}

run();
