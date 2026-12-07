import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseDriver, getDb } from './client.js';
import { runMigrations } from './migrate.js';

const __filename = fileURLToPath(import.meta.url);

// Deterministic UUIDs so seeding is 100% idempotent
export const SEED_IDS = {
  orgId: '11111111-1111-4111-8111-111111111111',
  teams: {
    naSales: '22222222-2222-4222-8222-222222222201',
    emeaSales: '22222222-2222-4222-8222-222222222202',
    marketing: '22222222-2222-4222-8222-222222222203',
    support: '22222222-2222-4222-8222-222222222204',
  },
  users: {
    admin: '33333333-3333-4333-8333-333333333301',
    manager: '33333333-3333-4333-8333-333333333302',
    repPriya: '33333333-3333-4333-8333-333333333303',
    repDavid: '33333333-3333-4333-8333-333333333304',
    marketing: '33333333-3333-4333-8333-333333333305',
    support: '33333333-3333-4333-8333-333333333306',
  },
  pipelineId: '44444444-4444-4444-8444-444444444401',
  stages: {
    qualification: '44444444-4444-4444-8444-444444444501',
    discovery: '44444444-4444-4444-8444-444444444502',
    proposal: '44444444-4444-4444-8444-444444444503',
    negotiation: '44444444-4444-4444-8444-444444444504',
    won: '44444444-4444-4444-8444-444444444505',
    lost: '44444444-4444-4444-8444-444444444506',
  },
};

export const SEED_DEFAULT_PASSWORD = process.env.SEED_USER_PASSWORD ?? 'ClientSphere#2026';

export async function seedDatabase(dbInstance?: DatabaseDriver): Promise<{ skipped: boolean }> {
  const db = dbInstance ?? (await getDb());
  await runMigrations(db);

  const existingOrg = await db.query<{ id: string }>(
    'SELECT id FROM organizations WHERE id = $1',
    [SEED_IDS.orgId]
  );
  if (existingOrg.rows.length > 0) {
    return { skipped: true };
  }

  const passwordHash = await bcrypt.hash(SEED_DEFAULT_PASSWORD, 10);

  await db.withTransaction(async (tx) => {
    await tx.query(
      `INSERT INTO organizations (id, name, slug, domain, plan)
       VALUES ($1, $2, $3, $4, $5)`,
      [SEED_IDS.orgId, 'Meridian Enterprise Group', 'meridian-enterprise', 'clientsphere.io', 'enterprise']
    );

    const teamRows = [
      [SEED_IDS.teams.naSales, 'North America Enterprise', 'NA'],
      [SEED_IDS.teams.emeaSales, 'EMEA Growth', 'EMEA'],
      [SEED_IDS.teams.marketing, 'Revenue Marketing', 'Global'],
      [SEED_IDS.teams.support, 'Customer Success & Support', 'Global'],
    ];
    for (const [id, name, region] of teamRows) {
      await tx.query(
        'INSERT INTO teams (id, organization_id, name, region) VALUES ($1, $2, $3, $4)',
        [id, SEED_IDS.orgId, name, region]
      );
    }

    const userRows = [
      [SEED_IDS.users.admin, SEED_IDS.teams.naSales, 'elena.vance@clientsphere.io', 'Elena Vance', 'crm_admin', 1],
      [SEED_IDS.users.manager, SEED_IDS.teams.naSales, 'marcus.chen@clientsphere.io', 'Marcus Chen', 'sales_manager', 2],
      [SEED_IDS.users.repPriya, SEED_IDS.teams.naSales, 'priya.nair@clientsphere.io', 'Priya Nair', 'sales_rep', 3],
      [SEED_IDS.users.repDavid, SEED_IDS.teams.emeaSales, 'david.okafor@clientsphere.io', 'David Okafor', 'sales_rep', 4],
      [SEED_IDS.users.marketing, SEED_IDS.teams.marketing, 'sophie.laurent@clientsphere.io', 'Sophie Laurent', 'marketing_user', 5],
      [SEED_IDS.users.support, SEED_IDS.teams.support, 'carlos.mendez@clientsphere.io', 'Carlos Mendez', 'support_user', 6],
    ];
    for (const [id, teamId, email, fullName, role, rrOrder] of userRows) {
      await tx.query(
        `INSERT INTO users (id, organization_id, team_id, email, email_normalized, full_name, password_hash, role, round_robin_order)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [id, SEED_IDS.orgId, teamId, email, String(email).toLowerCase(), fullName, passwordHash, role, rrOrder]
      );
    }

    // Pipeline & Stages
    await tx.query(
      'INSERT INTO pipelines (id, organization_id, name, is_default) VALUES ($1, $2, $3, TRUE)',
      [SEED_IDS.pipelineId, SEED_IDS.orgId, 'Enterprise B2B Pipeline']
    );

    const stages = [
      [SEED_IDS.stages.qualification, 'Qualification', 1, 15, false, false],
      [SEED_IDS.stages.discovery, 'Discovery', 2, 30, false, false],
      [SEED_IDS.stages.proposal, 'Solution Proposal', 3, 50, false, false],
      [SEED_IDS.stages.negotiation, 'Security & Legal Review', 4, 75, false, false],
      [SEED_IDS.stages.won, 'Closed Won', 5, 100, true, false],
      [SEED_IDS.stages.lost, 'Closed Lost', 6, 0, false, true],
    ];
    for (const [id, name, pos, prob, isWon, isLost] of stages) {
      await tx.query(
        `INSERT INTO pipeline_stages (id, pipeline_id, name, position, probability, is_won, is_lost)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [id, SEED_IDS.pipelineId, name, pos, prob, isWon, isLost]
      );
    }

    // Companies
    const compIds = [
      '55555555-5555-4555-8555-555555555501',
      '55555555-5555-4555-8555-555555555502',
      '55555555-5555-4555-8555-555555555503',
      '55555555-5555-4555-8555-555555555504',
      '55555555-5555-4555-8555-555555555505',
    ];
    const companyData = [
      [compIds[0], SEED_IDS.users.repPriya, SEED_IDS.teams.naSales, 'Northstar Logistics', 'northstarlogistics.com', 'Supply Chain & Logistics', 1400, 185000000, 'US', 'Chicago'],
      [compIds[1], SEED_IDS.users.repPriya, SEED_IDS.teams.naSales, 'Helios Cloud Systems', 'helioscloud.io', 'Cloud Infrastructure', 620, 74000000, 'US', 'Austin'],
      [compIds[2], SEED_IDS.users.repDavid, SEED_IDS.teams.emeaSales, 'Vanguard BioLabs', 'vanguardbiolabs.eu', 'Biotechnology', 950, 112000000, 'DE', 'Munich'],
      [compIds[3], SEED_IDS.users.repDavid, SEED_IDS.teams.emeaSales, 'Kestrel Manufacturing', 'kestrelmfg.co.uk', 'Industrial Automation', 2200, 260000000, 'UK', 'Manchester'],
      [compIds[4], SEED_IDS.users.manager, SEED_IDS.teams.naSales, 'Aurelia FinTech', 'aureliafintech.com', 'Financial Services', 410, 52000000, 'US', 'New York'],
    ];
    for (const [id, ownerId, teamId, name, domain, industry, emp, rev, country, city] of companyData) {
      await tx.query(
        `INSERT INTO companies (id, organization_id, owner_id, team_id, name, domain, domain_normalized, industry, employee_count, annual_revenue, country, city, dedup_key)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
        [id, SEED_IDS.orgId, ownerId, teamId, name, domain, String(domain).toLowerCase(), industry, emp, rev, country, city, `domain:${String(domain).toLowerCase()}`]
      );
    }

    // Contacts (including sensitive fields to demonstrate masking & audit logging)
    const contactIds = [
      '66666666-6666-4666-8666-666666666601',
      '66666666-6666-4666-8666-666666666602',
      '66666666-6666-4666-8666-666666666603',
      '66666666-6666-4666-8666-666666666604',
      '66666666-6666-4666-8666-666666666605',
      '66666666-6666-4666-8666-666666666606',
    ];
    const contactData = [
      [contactIds[0], SEED_IDS.users.repPriya, SEED_IDS.teams.naSales, 'Hannah', 'Lindqvist', 'h.lindqvist@northstarlogistics.com', '+13125550141', 'VP of Operations', '+13125559901', '4821', 'TIN-99-4821'],
      [contactIds[1], SEED_IDS.users.repPriya, SEED_IDS.teams.naSales, 'Devon', 'Brooks', 'dbrooks@helioscloud.io', '+15125550188', 'Chief Technology Officer', '+15125558812', '7319', 'TIN-88-7319'],
      [contactIds[2], SEED_IDS.users.repDavid, SEED_IDS.teams.emeaSales, 'Lukas', 'Weber', 'l.weber@vanguardbiolabs.eu', '+49895550133', 'Head of IT & Compliance', '+49895557701', '1044', 'DE-441022'],
      [contactIds[3], SEED_IDS.users.repDavid, SEED_IDS.teams.emeaSales, 'Amara', 'Patel', 'amara.patel@kestrelmfg.co.uk', '+441615550192', 'Director of Procurement', '+441615557711', '8920', 'UK-778920'],
      [contactIds[4], SEED_IDS.users.manager, SEED_IDS.teams.naSales, 'Victor', 'Alvarez', 'valvarez@aureliafintech.com', '+12125550164', 'Chief Revenue Officer', '+12125556640', '3305', 'TIN-77-3305'],
      [contactIds[5], SEED_IDS.users.repPriya, SEED_IDS.teams.naSales, 'Claire', 'beaumont', 'c.beaumont@helioscloud.io', '+15125550175', 'Board Advisor', '+15125556622', '5519', 'TIN-66-5519'],
    ];
    for (const [id, ownerId, teamId, fn, ln, email, phone, title, pphone, ssn, tax] of contactData) {
      const norm = String(email).toLowerCase();
      await tx.query(
        `INSERT INTO contacts (id, organization_id, owner_id, team_id, first_name, last_name, email, email_normalized, phone, phone_normalized, job_title, personal_phone, ssn_last4, tax_id, dedup_key)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
        [id, SEED_IDS.orgId, ownerId, teamId, fn, ln === 'beaumont' ? 'Beaumont' : ln, email, norm, phone, phone, title, pphone, ssn, tax, `email:${norm}`]
      );
    }

    // Many-to-many contact <-> companies (Notice Devon Brooks & Claire Beaumont span multiple companies!)
    const contactCompanies = [
      [contactIds[0], compIds[0], 'VP of Operations', 'Operations', true],
      [contactIds[1], compIds[1], 'Chief Technology Officer', 'Engineering', true],
      [contactIds[1], compIds[4], 'Technical Advisor', 'Advisory Board', false],
      [contactIds[2], compIds[2], 'Head of IT & Compliance', 'IT', true],
      [contactIds[3], compIds[3], 'Director of Procurement', 'Supply Chain', true],
      [contactIds[4], compIds[4], 'Chief Revenue Officer', 'Executive', true],
      [contactIds[5], compIds[1], 'Fractional CFO', 'Finance', true],
      [contactIds[5], compIds[0], 'Audit Committee Member', 'Governance', false],
    ];
    for (const [contactId, companyId, roleTitle, dept, isPrimary] of contactCompanies) {
      await tx.query(
        `INSERT INTO contact_companies (id, organization_id, contact_id, company_id, role_title, department, is_primary)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [crypto.randomUUID(), SEED_IDS.orgId, contactId, companyId, roleTitle, dept, isPrimary]
      );
    }

    // Opportunities across pipeline stages
    const oppIds = [
      '77777777-7777-4777-8777-777777777701',
      '77777777-7777-4777-8777-777777777702',
      '77777777-7777-4777-8777-777777777703',
      '77777777-7777-4777-8777-777777777704',
      '77777777-7777-4777-8777-777777777705',
      '77777777-7777-4777-8777-777777777706',
    ];
    const oppData = [
      [oppIds[0], compIds[0], contactIds[0], SEED_IDS.stages.negotiation, SEED_IDS.users.repPriya, SEED_IDS.teams.naSales, 'Northstar Global Fleet Telemetry Rollout', 185000, '2026-12-28', 32.5, null],
      [oppIds[1], compIds[1], contactIds[1], SEED_IDS.stages.proposal, SEED_IDS.users.repPriya, SEED_IDS.teams.naSales, 'Helios Multi-Region CRM Migration', 120000, '2027-01-15', 29.0, null],
      [oppIds[2], compIds[2], contactIds[2], SEED_IDS.stages.discovery, SEED_IDS.users.repDavid, SEED_IDS.teams.emeaSales, 'Vanguard GxP Partner Portal', 94000, '2027-01-30', 26.5, null],
      [oppIds[3], compIds[3], contactIds[3], SEED_IDS.stages.qualification, SEED_IDS.users.repDavid, SEED_IDS.teams.emeaSales, 'Kestrel EMEA Dealer Automation', 68000, '2027-02-18', 24.0, null],
      [oppIds[4], compIds[4], contactIds[4], SEED_IDS.stages.won, SEED_IDS.users.manager, SEED_IDS.teams.naSales, 'Aurelia Enterprise RevOps Suite', 210000, '2026-12-01', 35.0, '2026-12-01T16:00:00Z'],
      [oppIds[5], compIds[0], contactIds[5], SEED_IDS.stages.lost, SEED_IDS.users.repPriya, SEED_IDS.teams.naSales, 'Northstar Legacy Warehouse Sync', 45000, '2026-11-20', 20.0, '2026-11-22T11:30:00Z'],
    ];
    for (const [id, compId, contId, stageId, ownerId, teamId, title, amt, closeDate, margin, closedAt] of oppData) {
      await tx.query(
        `INSERT INTO opportunities (id, organization_id, company_id, primary_contact_id, pipeline_id, stage_id, owner_id, team_id, title, amount, expected_close_date, internal_margin_pct, closed_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
        [id, SEED_IDS.orgId, compId, contId, SEED_IDS.pipelineId, stageId, ownerId, teamId, title, amt, closeDate, margin, closedAt]
      );
    }

    // Many-to-many Opportunity Team Members (collaborative selling across reps/managers)
    const oppTeams = [
      [oppIds[0], SEED_IDS.users.repPriya, 'lead_owner', 70, true],
      [oppIds[0], SEED_IDS.users.manager, 'executive_sponsor', 30, true],
      [oppIds[1], SEED_IDS.users.repPriya, 'lead_owner', 60, true],
      [oppIds[1], SEED_IDS.users.repDavid, 'co_seller', 40, true],
      [oppIds[2], SEED_IDS.users.repDavid, 'lead_owner', 80, true],
      [oppIds[2], SEED_IDS.users.repPriya, 'solutions_engineer', 20, false],
    ];
    for (const [oppId, userId, role, splitPct, canEdit] of oppTeams) {
      await tx.query(
        `INSERT INTO opportunity_team_members (id, organization_id, opportunity_id, user_id, role, split_pct, can_edit)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [crypto.randomUUID(), SEED_IDS.orgId, oppId, userId, role, splitPct, canEdit]
      );
    }

    // Leads with explainable scores
    const leadData = [
      ['88888888-8888-4888-8888-888888888801', SEED_IDS.users.repPriya, SEED_IDS.teams.naSales, 'Rachel', 'Kim', 'rachel.kim@stratosair.com', '+14155550129', 'Stratos Aviation', 'stratosair.com', 'VP of Digital Transformation', 'Aviation', 'webinar', 'qualified', 145000, 88, [{ factor: 'Executive title', points: 25 }, { factor: 'Budget >= $100k', points: 30 }, { factor: 'High-intent webinar source', points: 20 }, { factor: 'Complete contact profile', points: 13 }]],
      ['88888888-8888-4888-8888-888888888802', SEED_IDS.users.repDavid, SEED_IDS.teams.emeaSales, 'Matteo', 'Rossi', 'm.rossi@veridianenergy.eu', '+39025550190', 'Veridian Energy', 'veridianenergy.eu', 'Director of Operations', 'Energy', 'partner_referral', 'contacted', 95000, 79, [{ factor: 'Director seniority', points: 20 }, { factor: 'Partner referral channel', points: 25 }, { factor: 'Budget >= $50k', points: 20 }, { factor: 'Verified corporate domain', points: 14 }]],
      ['88888888-8888-4888-8888-888888888803', SEED_IDS.users.repPriya, SEED_IDS.teams.naSales, 'Jordan', 'Taylor', 'jtaylor@oakridgehealth.org', '+16175550114', 'Oakridge Health Network', 'oakridgehealth.org', 'IT Systems Manager', 'Healthcare', 'inbound_demo', 'new', 60000, 72, [{ factor: 'Inbound demo request', points: 25 }, { factor: 'Budget >= $50k', points: 20 }, { factor: 'Manager seniority', points: 15 }, { factor: 'Complete contact profile', points: 12 }]],
      ['88888888-8888-4888-8888-888888888804', SEED_IDS.users.marketing, SEED_IDS.teams.marketing, 'Nadia', 'Kowalski', 'n.kowalski@nordicretail.se', '+4685550177', 'Nordic Retail Group', 'nordicretail.se', 'Marketing Coordinator', 'Retail', 'ebook_download', 'new', 18000, 46, [{ factor: 'Ebook download', points: 12 }, { factor: 'Mid-tier budget', points: 10 }, { factor: 'Verified corporate domain', points: 14 }, { factor: 'Coordinator title', points: 10 }]],
    ];
    for (const [id, ownerId, teamId, fn, ln, email, phone, cname, cdom, title, ind, src, status, budget, score, factors] of leadData) {
      const norm = String(email).toLowerCase();
      await tx.query(
        `INSERT INTO leads (id, organization_id, owner_id, team_id, first_name, last_name, email, email_normalized, phone, phone_normalized, company_name, company_domain, job_title, industry, source, status, estimated_budget, score, score_factors, dedup_key)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19::jsonb, $20)`,
        [id, SEED_IDS.orgId, ownerId, teamId, fn, ln, email, norm, phone, phone, cname, cdom, title, ind, src, status, budget, score, JSON.stringify(factors), `email:${norm}`]
      );
    }

    // Activities & Tasks
    await tx.query(
      `INSERT INTO activities (id, organization_id, entity_type, entity_id, activity_type, subject, body, duration_seconds, created_by)
       VALUES
       ($1, $2, 'opportunity', $3, 'call', 'Security architecture review with InfoSec', 'Reviewed SOC2 controls and SSO requirements with Northstar InfoSec lead.', 1840, $4),
       ($5, $2, 'opportunity', $6, 'meeting', 'Multi-region migration scoping workshop', 'Confirmed data volume (~420k contacts) and FastAPI scoring rules.', 2700, $4),
       ($7, $2, 'contact', $8, 'email', 'Sent revised MSA redlines', 'Shared updated DPA appendix with legal counsel.', null, $9)`,
      [
        crypto.randomUUID(), SEED_IDS.orgId, oppIds[0], SEED_IDS.users.repPriya,
        crypto.randomUUID(), oppIds[1],
        crypto.randomUUID(), contactIds[0], SEED_IDS.users.manager,
      ]
    );

    await tx.query(
      `INSERT INTO tasks (id, organization_id, assigned_to, created_by, entity_type, entity_id, title, description, priority, status, due_at)
       VALUES
       ($1, $2, $3, $4, 'opportunity', $5, 'Finalize Northstar order form & billing schedule', 'Confirm net-30 terms with procurement before Friday close.', 'high', 'in_progress', NOW() + INTERVAL '2 days'),
       ($6, $2, $7, $4, 'lead', '88888888-8888-4888-8888-888888888802', 'Follow up with Matteo Rossi on EU data residency', 'Share Frankfurt cluster specs and schedule technical walkthrough.', 'medium', 'open', NOW() + INTERVAL '3 days')`,
      [
        crypto.randomUUID(), SEED_IDS.orgId, SEED_IDS.users.repPriya, SEED_IDS.users.manager, oppIds[0],
        crypto.randomUUID(), SEED_IDS.users.repDavid,
      ]
    );

    // Automation Rules
    await tx.query(
      `INSERT INTO automation_rules (id, organization_id, name, description, trigger_event, conditions, actions, delay_ms, max_retries, is_active, created_by)
       VALUES
       ($1, $2, 'High-Intent Lead Immediate Follow-Up', 'Creates an urgent follow-up task and dispatches welcome email when a lead scores >= 75.', 'lead.created', $3::jsonb, $4::jsonb, 0, 3, TRUE, $5),
       ($6, $2, 'Deal Stage Negotiation Executive Alert', 'Notifies sales leadership when an opportunity enters Security & Legal Review.', 'opportunity.stage_changed', $7::jsonb, $8::jsonb, 0, 3, TRUE, $5)`,
      [
        '99999999-9999-4999-8999-999999999901',
        SEED_IDS.orgId,
        JSON.stringify([{ field: 'score', operator: 'gte', value: 75 }]),
        JSON.stringify([
          { type: 'create_task', title: 'High-priority lead outreach', priority: 'high' },
          { type: 'send_email_sandbox', subject: 'Welcome to ClientSphere', template: 'lead_welcome' },
        ]),
        SEED_IDS.users.admin,
        '99999999-9999-4999-8999-999999999902',
        JSON.stringify([{ field: 'stage_name', operator: 'eq', value: 'Security & Legal Review' }]),
        JSON.stringify([{ type: 'create_task', title: 'Legal & security sign-off checklist', priority: 'urgent' }]),
      ]
    );

    // Consent Records
    await tx.query(
      `INSERT INTO consent_records (id, organization_id, contact_id, channel, status, source, updated_by)
       VALUES
       ($1, $2, $3, 'email', 'opted_in', 'web_preference_center', $4),
       ($5, $2, $6, 'email', 'opted_in', 'contract_onboarding', $4),
       ($7, $2, $8, 'marketing', 'opted_out', 'unsubscribe_link', $4)`,
      [
        crypto.randomUUID(), SEED_IDS.orgId, contactIds[0], SEED_IDS.users.marketing,
        crypto.randomUUID(), contactIds[1],
        crypto.randomUUID(), contactIds[3],
      ]
    );

    // Field Policies (Assessment 04)
    await tx.query(
      `INSERT INTO field_policies (id, organization_id, entity_type, field_name, allowed_roles, mask_style)
       VALUES
       ($1, $2, 'contact', 'ssn_last4', '["crm_admin", "sales_manager"]'::jsonb, 'redact'),
       ($3, $2, 'contact', 'tax_id', '["crm_admin", "sales_manager"]'::jsonb, 'redact'),
       ($4, $2, 'contact', 'personal_phone', '["crm_admin", "sales_manager", "sales_rep"]'::jsonb, 'mask_last4'),
       ($5, $2, 'opportunity', 'internal_margin_pct', '["crm_admin", "sales_manager"]'::jsonb, 'omit')`,
      [
        crypto.randomUUID(), SEED_IDS.orgId,
        crypto.randomUUID(),
        crypto.randomUUID(),
        crypto.randomUUID(),
      ]
    );

    // Sharing Rule: Share EMEA deals read-only with North America for cross-region SE support
    await tx.query(
      `INSERT INTO sharing_rules (id, organization_id, entity_type, source_team_id, target_team_id, access_level)
       VALUES ($1, $2, 'opportunity', $3, $4, 'read')`,
      [crypto.randomUUID(), SEED_IDS.orgId, SEED_IDS.teams.emeaSales, SEED_IDS.teams.naSales]
    );

    // Initial Audit Log
    await tx.query(
      `INSERT INTO audit_logs (id, organization_id, actor_user_id, actor_role, action, entity_type, entity_id, request_id, changes)
       VALUES ($1, $2, $3, 'crm_admin', 'SYSTEM_SEED_INITIALIZED', 'organization', $4, 'seed-init', '{"version":"1.0.0"}'::jsonb)`,
      [crypto.randomUUID(), SEED_IDS.orgId, SEED_IDS.users.admin, SEED_IDS.orgId]
    );
  });

  return { skipped: false };
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectRun) {
  seedDatabase()
    .then(async (res) => {
      console.log(res.skipped ? 'Database already seeded.' : 'Database seeded successfully.');
      const db = await getDb();
      await db.close();
      process.exit(0);
    })
    .catch((err) => {
      console.error('Seeding failed:', err);
      process.exit(1);
    });
}
