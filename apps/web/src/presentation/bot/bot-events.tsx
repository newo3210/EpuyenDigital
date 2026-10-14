import { eventDescription } from '@/features/bot-ops/view-model';
import { formatMessageTime } from '@/features/conversations/view-model';
import { esAR } from '@/i18n/es-AR';
import type { BotEvent } from '@/infrastructure/repositories/bot-ops';

const copy = esAR.bot.events;

// Bot events - latest config changes (send mode, rotation, retry, reset) with date and actor.
export function BotEvents({ events }: { events: BotEvent[] }) {
  return (
    <section aria-labelledby="bot-events-title" className="flex flex-col gap-3">
      <h2 id="bot-events-title" className="font-semibold">
        {copy.title}
      </h2>

      {events.length === 0 ? (
        <p className="text-sm text-muted">{copy.empty}</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-line bg-surface">
          <table aria-label={copy.title} className="w-full text-left text-sm">
            <thead className="border-b border-line text-muted">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">{copy.columns.when}</th>
                <th scope="col" className="px-3 py-2 font-medium">{copy.columns.who}</th>
                <th scope="col" className="px-3 py-2 font-medium">{copy.columns.what}</th>
              </tr>
            </thead>
            <tbody>
              {events.map((event) => (
                <tr key={event.id} className="border-b border-line last:border-0">
                  <td className="px-3 py-2 whitespace-nowrap">{formatMessageTime(event.createdAt)}</td>
                  <td className="px-3 py-2">{event.actorName ?? copy.unknownActor}</td>
                  <td className="px-3 py-2">{eventDescription(event)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
