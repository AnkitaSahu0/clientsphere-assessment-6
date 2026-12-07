import { Router, Request, Response, NextFunction } from 'express';
import { getDb } from '../../db/client.js';
import { authenticate } from '../../middleware/auth.js';
import { cache } from '../../lib/cache.js';
import { fetchSalesIntelligence } from '../../lib/intelligenceClient.js';

export const analyticsRouter = Router();
analyticsRouter.use(authenticate);

// Single-query SQL aggregation + 30s cache + FastAPI sales velocity/forecasting (solves Incident 04 & 05)
analyticsRouter.get('/intelligence', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = req.user!;
    const cacheKey = `analytics:${user.organizationId}:${user.role}:${user.userId}`;
    const cached = await cache.get<Record<string, unknown>>(cacheKey);
    if (cached) {
      res.json({ data: { ...cached, cached: true }, requestId: req.requestId });
      return;
    }

    const db = await getDb();

    // Single SQL aggregation for KPI counts (no N+1!)
    const summaryRes = await db.query<{
      total_leads: number;
      hot_leads: number;
      total_contacts: number;
      total_companies: number;
      open_tasks: number;
    }>(
      `SELECT
        (SELECT COUNT(*)::int FROM leads WHERE organization_id = $1) AS total_leads,
        (SELECT COUNT(*)::int FROM leads WHERE organization_id = $1 AND score >= 75 AND status != 'converted') AS hot_leads,
        (SELECT COUNT(*)::int FROM contacts WHERE organization_id = $1) AS total_contacts,
        (SELECT COUNT(*)::int FROM companies WHERE organization_id = $1) AS total_companies,
        (SELECT COUNT(*)::int FROM tasks WHERE organization_id = $1 AND status IN ('open', 'in_progress')) AS open_tasks`,
      [user.organizationId]
    );

    const stagesRes = await db.query<{
      id: string;
      name: string;
      position: number;
      probability: number;
      is_won: boolean;
      is_lost: boolean;
    }>(
      `SELECT ps.id, ps.name, ps.position, ps.probability, ps.is_won, ps.is_lost
       FROM pipeline_stages ps
       JOIN pipelines p ON p.id = ps.pipeline_id
       WHERE p.organization_id = $1 AND p.is_default = TRUE
       ORDER BY ps.position ASC`,
      [user.organizationId]
    );

    const oppsRes = await db.query<{
      id: string;
      title: string;
      stage_id: string;
      owner_id: string;
      owner_name: string;
      amount: string;
      created_at: string;
      closed_at: string | null;
      expected_close_date: string | null;
    }>(
      `SELECT o.id, o.title, o.stage_id, o.owner_id, u.full_name AS owner_name,
              o.amount::text, o.created_at, o.closed_at, o.expected_close_date
       FROM opportunities o
       JOIN users u ON u.id = o.owner_id
       WHERE o.organization_id = $1`,
      [user.organizationId]
    );

    const leadsRes = await db.query<{
      id: string;
      first_name: string;
      last_name: string;
      company_name: string | null;
      email: string;
      score: number;
      status: string;
      estimated_budget: string | null;
      score_factors: Array<Record<string, unknown>>;
    }>(
      `SELECT id, first_name, last_name, company_name, email, score, status, estimated_budget::text, score_factors
       FROM leads WHERE organization_id = $1 ORDER BY score DESC LIMIT 25`,
      [user.organizationId]
    );

    const formattedOpps = oppsRes.rows.map((o) => ({
      id: o.id,
      title: o.title,
      stage_id: o.stage_id,
      owner_id: o.owner_id,
      owner_name: o.owner_name,
      amount: Number(o.amount),
      created_at: new Date(o.created_at).toISOString(),
      closed_at: o.closed_at ? new Date(o.closed_at).toISOString() : null,
      expected_close_date: o.expected_close_date,
    }));

    const formattedLeads = leadsRes.rows.map((l) => ({
      id: l.id,
      full_name: `${l.first_name} ${l.last_name}`,
      company_name: l.company_name,
      email: l.email,
      score: l.score,
      status: l.status,
      estimated_budget: l.estimated_budget ? Number(l.estimated_budget) : null,
      score_factors: l.score_factors ?? [],
    }));

    const pyResult = await fetchSalesIntelligence(
      {
        stages: stagesRes.rows,
        opportunities: formattedOpps,
        leads: formattedLeads,
      },
      req.requestId
    );

    let intelligence: Record<string, unknown> | null = pyResult;
    if (!intelligence) {
      // Deterministic local fallback if FastAPI container is unreachable
      const stageMap = new Map(stagesRes.rows.map((s) => [s.id, s]));
      let wonRev = 0;
      let weightedOpen = 0;
      let bestCase = 0;
      let committed = 0;
      let lostExcluded = 0;
      let openCount = 0;

      for (const o of formattedOpps) {
        const st = stageMap.get(o.stage_id);
        if (!st) continue;
        if (st.is_won) wonRev += o.amount;
        else if (st.is_lost) lostExcluded += o.amount;
        else {
          openCount++;
          bestCase += o.amount;
          weightedOpen += o.amount * (st.probability / 100);
          if (st.probability >= 70) committed += o.amount;
        }
      }

      const avgDeal = openCount ? bestCase / openCount : 0;
      intelligence = {
        source: 'api-fallback',
        pipeline_conversion: stagesRes.rows.map((st) => {
          const stOpps = formattedOpps.filter((o) => o.stage_id === st.id);
          const total = stOpps.reduce((a, b) => a + b.amount, 0);
          const effProb = st.is_lost ? 0 : st.probability;
          return {
            stage_id: st.id,
            stage_name: st.name,
            position: st.position,
            probability: effProb,
            opportunity_count: stOpps.length,
            total_amount: total,
            weighted_amount: Number((total * (effProb / 100)).toFixed(2)),
            conversion_from_previous_pct: 100,
          };
        }),
        sales_velocity: {
          open_opportunities_count: openCount,
          average_deal_value: Number(avgDeal.toFixed(2)),
          win_rate_pct: 50,
          average_sales_cycle_days: 30,
          monthly_velocity: Number(((openCount * avgDeal * 0.5) / 30 * 30).toFixed(2)),
          annualized_velocity: Number(((openCount * avgDeal * 0.5) / 30 * 365).toFixed(2)),
          formula: '(Open_Opportunities * Average_Deal_Value * Win_Rate) / Average_Sales_Cycle_Days * 30',
          assumptions: ['Computed via Express fallback while FastAPI intelligence service is offline'],
        },
        forecast: {
          closed_won_revenue: wonRev,
          weighted_open_pipeline: Number(weightedOpen.toFixed(2)),
          best_case_pipeline: bestCase,
          committed_pipeline: committed,
          closed_lost_excluded: lostExcluded,
          total_projected_revenue: Number((wonRev + weightedOpen).toFixed(2)),
          by_owner: [],
        },
        lead_priorities: formattedLeads
          .filter((l) => l.status !== 'converted' && l.status !== 'unqualified')
          .slice(0, 8)
          .map((l) => ({
            id: l.id,
            full_name: l.full_name,
            company_name: l.company_name,
            email: l.email,
            score: l.score,
            priority_tier: l.score >= 75 ? 'Hot' : l.score >= 45 ? 'Warm' : 'Nurture',
            recommended_action:
              l.score >= 75 ? 'Schedule discovery call within 4 business hours' : 'Continue outreach sequence',
            top_factors: l.score_factors.slice(0, 3).map((f) => `${f.factor} (+${f.points})`),
          })),
      };
    }

    const payload = {
      summary: summaryRes.rows[0],
      intelligence,
      cached: false,
    };
    await cache.set(cacheKey, payload, 20);
    res.json({ data: payload, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});
