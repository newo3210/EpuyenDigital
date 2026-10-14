import { render, screen, within } from '@testing-library/react';
import { esAR } from '@/i18n/es-AR';
import { BotEvents } from './bot-events';

const copy = esAR.bot.events;

// Bot events - latest config changes with date, actor and description.
describe('BotEvents', () => {
  it('lists events with actor and description', () => {
    render(
      <BotEvents
        events={[
          {
            id: 'e1',
            eventType: 'send_mode_changed',
            details: { from: 'production', to: 'dry_run' },
            createdAt: '2026-10-13T14:00:00Z',
            actorName: 'Ana Admin',
          },
          {
            id: 'e2',
            eventType: 'webhook_secret_rotated',
            details: { line_id: 'x' },
            createdAt: '2026-10-13T13:00:00Z',
            actorName: null,
          },
        ]}
      />,
    );

    const table = screen.getByRole('table', { name: copy.title });
    const rows = within(table).getAllByRole('row');
    expect(rows[1]).toHaveTextContent('13/10/2026 11:00');
    expect(rows[1]).toHaveTextContent('Ana Admin');
    expect(rows[1]).toHaveTextContent('Modo de envío: producción → simulación');
    expect(rows[2]).toHaveTextContent(copy.unknownActor);
    expect(rows[2]).toHaveTextContent(copy.types.webhook_secret_rotated);
  });

  it('shows the empty state', () => {
    render(<BotEvents events={[]} />);

    expect(screen.getByText(copy.empty)).toBeInTheDocument();
  });
});
