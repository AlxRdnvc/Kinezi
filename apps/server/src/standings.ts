import { standings } from "@kinezi/protocol";
import type { Database } from "./db.ts";

const familyNames = ["cole", "sara", "radan"];

export function hasFamilyAccess(normalized: string) {
  return familyNames.includes(normalized);
}

export async function clubStandings(db: Database, viewer: string, family = false) {
  const rows = await db`
    with scores as (
      select r.match_id,r.player_id,sum(r.points) as penalties,count(*) filter(where r.points=0) as deals
      from deal_results r join matches m on m.id=r.match_id
      where m.status='finished'
      group by r.match_id,r.player_id
      having count(*)=9 and count(distinct r.seat)=1
    ), results as (
      select scores.*,bool_and(p.normalized in ${db(familyNames)}) over(partition by match_id) as family,
        min(penalties) over(partition by match_id) as best,
        count(*) over(partition by match_id,penalties) as tied,
        count(*) over(partition by match_id) as seats
      from scores join players p on p.id=scores.player_id
    ), stats as (
      select player_id,count(*)::int as matches,sum(penalties)::int as penalties,sum(deals)::int as deals,
        (count(*) filter(where penalties=best and tied=1))::int as wins,
        (count(*) filter(where penalties=best and tied>1))::int as draws
      from results where seats=3 and family=${family} group by player_id
    )
    select (rank() over(order by penalties::numeric/matches))::int as rank,
      p.name,p.id=${viewer} as self,matches,penalties,wins,draws,deals
    from stats join players p on p.id=player_id
    order by rank,p.normalized`;
  return standings.parse(rows);
}
