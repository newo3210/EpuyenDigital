import { deliveryBadge, type BadgeTone } from '@/features/conversations/view-model';
import { esAR } from '@/i18n/es-AR';

// Tone classes - same palette as the support status badges.
const TONE_CLASS: Record<BadgeTone, string> = {
  ok: 'bg-brand-50 text-brand-700',
  info: 'bg-canvas text-muted',
  warn: 'bg-notice-soft text-notice',
  danger: 'bg-danger-soft text-danger',
};

// Badge props - outbound delivery status and the optional redacted error code.
type DeliveryBadgeProps = {
  status: string | null;
  errorCode?: string | null;
};

// Delivery badge - enviado / simulado / bloqueado / falló; the error code is the hover title.
export function DeliveryBadge({ status, errorCode }: DeliveryBadgeProps) {
  const badge = deliveryBadge(status);
  if (!badge) return null;
  return (
    <span
      title={errorCode ? `${esAR.conversations.errorCode}: ${errorCode}` : undefined}
      className={`rounded-full px-2 py-0.5 text-xs font-semibold ${TONE_CLASS[badge.tone]}`}
    >
      {badge.label}
    </span>
  );
}
