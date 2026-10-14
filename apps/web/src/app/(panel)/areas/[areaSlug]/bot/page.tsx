import type { Metadata } from 'next';
import { paginationSchema } from '@/contracts/registrations';
import { requireArea } from '@/features/areas/server';
import { getCurrentOperator } from '@/features/auth/server';
import { sendModeBanner, workerStatus } from '@/features/bot-ops/health';
import { canManageBot, canOperateArea } from '@/features/bot-ops/permissions';
import { esAR } from '@/i18n/es-AR';
import {
  getAreaBotHealth,
  getLatestHeartbeat,
  getSendSettings,
  isAreaLead,
  listAreaLineStatus,
  listFailedJobs,
  listRecentBotEvents,
} from '@/infrastructure/repositories/bot-ops';
import { createServerSupabase } from '@/infrastructure/supabase/server';
import { BotEvents } from '@/presentation/bot/bot-events';
import { FailedJobsTable } from '@/presentation/bot/failed-jobs-table';
import { HealthSummary } from '@/presentation/bot/health-summary';
import { RotationPanel } from '@/presentation/bot/rotation-panel';
import { SendModeSwitch } from '@/presentation/bot/send-mode-switch';
import { SessionsOverview } from '@/presentation/bot/sessions-overview';
import { AutoRefresh } from '@/presentation/conversations/auto-refresh';

const copy = esAR.bot;

export const metadata: Metadata = { title: copy.title };

// Page props - Next 15 async params (area slug) and search params (?page= of failed jobs).
type BotPageProps = {
  params: Promise<{ areaSlug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

// Bot page - health, kill switch, sessions, failed jobs, rotation and events of the area; RLS-scoped, refreshed every 15 s.
export default async function BotPage({ params, searchParams }: BotPageProps) {
  const area = await requireArea((await params).areaSlug);
  const { page } = paginationSchema.parse(await searchParams);
  const caller = await getCurrentOperator();
  const supabase = await createServerSupabase();

  const [health, lines, lastSeenAt, settings, failed, events, isLead] = await Promise.all([
    getAreaBotHealth(supabase, area.id),
    listAreaLineStatus(supabase, area.id),
    getLatestHeartbeat(supabase, caller.orgId),
    getSendSettings(supabase, caller.orgId),
    listFailedJobs(supabase, area.id, page),
    listRecentBotEvents(supabase, area.id),
    isAreaLead(supabase, area.id),
  ]);

  const canManage = canManageBot(caller);
  const canOperate = canOperateArea(caller, isLead);
  const basePath = `/areas/${area.slug}/bot`;

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-xl font-semibold">{copy.title}</h1>
        <p className="text-sm text-muted">{copy.subtitle}</p>
      </header>

      {/* Health - worker, kill-switch banner, job counts and line connection. */}
      <HealthSummary
        worker={workerStatus(lastSeenAt, new Date())}
        banner={sendModeBanner(settings)}
        sendMode={settings?.sendMode ?? 'dry_run'}
        jobs={health.jobs}
        lines={lines}
      />

      {/* Controls - send mode for everyone to see, rotation per line for admins only. */}
      <SendModeSwitch
        sendMode={settings?.sendMode ?? null}
        allowlistSize={settings?.allowlistSize ?? 0}
        updatedAt={settings?.updatedAt ?? null}
        canManage={canManage}
        areaSlug={area.slug}
      />
      {canManage &&
        lines.map((line) => <RotationPanel key={line.id} lineId={line.id} lineName={line.name} areaSlug={area.slug} />)}

      {/* Operations - sessions by step, stuck sessions, failed jobs and the latest config events. */}
      <SessionsOverview byStep={health.sessionsByStep} stuck={health.stuckSessions} canOperate={canOperate} areaSlug={area.slug} />
      <FailedJobsTable
        jobs={failed.jobs}
        canOperate={canOperate}
        areaSlug={area.slug}
        page={page}
        hasNextPage={failed.hasNextPage}
        hrefFor={(next) => `${basePath}?page=${next}`}
      />
      <BotEvents events={events} />
      <AutoRefresh />
    </div>
  );
}
