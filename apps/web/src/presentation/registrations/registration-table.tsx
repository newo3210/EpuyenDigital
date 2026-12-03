import Link from 'next/link';
import { formatCalendarDate, formatRegistrationDate, valueLabel } from '@/features/registrations/view-model';
import { esAR } from '@/i18n/es-AR';
import type { RegistrationRow } from '@/infrastructure/repositories/registrations';

const copy = esAR.registrations;

// Table props - area slug for links, current rows and whether a search is active (empty-state wording).
type RegistrationTableProps = {
  areaSlug: string;
  rows: RegistrationRow[];
  searching: boolean;
};

// Registrations table - municipal id links to the animal detail.
export function RegistrationTable({ areaSlug, rows, searching }: RegistrationTableProps) {
  if (rows.length === 0) {
    return (
      <p className="rounded-lg border border-line bg-surface px-4 py-8 text-center text-sm text-muted">
        {searching ? copy.noResults : copy.empty}
      </p>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-line bg-surface">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-line text-xs uppercase text-muted">
          <tr>
            <th scope="col" className="px-3 py-2 font-medium">{copy.columns.municipalId}</th>
            <th scope="col" className="px-3 py-2 font-medium">{copy.columns.name}</th>
            <th scope="col" className="px-3 py-2 font-medium">{copy.columns.species}</th>
            <th scope="col" className="px-3 py-2 font-medium">{copy.columns.owner}</th>
            <th scope="col" className="px-3 py-2 font-medium">{copy.columns.date}</th>
            <th scope="col" className="px-3 py-2 text-right font-medium">{copy.columns.attentionCalls}</th>
            <th scope="col" className="px-3 py-2 text-right font-medium">{copy.columns.infractions}</th>
            <th scope="col" className="px-3 py-2 font-medium">{copy.columns.lastRabies}</th>
            <th scope="col" className="px-3 py-2 text-right font-medium">{copy.columns.photos}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="border-b border-line last:border-0">
              <td className="px-3 py-2">
                <Link
                  href={`/areas/${areaSlug}/registrations/${row.id}`}
                  className="tabular font-mono font-semibold text-brand-700 underline-offset-2 hover:underline"
                >
                  {row.municipalId}
                </Link>
              </td>
              <td className="px-3 py-2">{row.name}</td>
              <td className="px-3 py-2">{valueLabel('species', row.species)}</td>
              <td className="px-3 py-2">{row.ownerName ?? copy.notProvided}</td>
              <td className="tabular whitespace-nowrap px-3 py-2">{formatRegistrationDate(row.createdAt)}</td>
              <td className="tabular px-3 py-2 text-right">{row.attentionCallCount}</td>
              <td className="tabular px-3 py-2 text-right">{row.infractionCount}</td>
              <td className="tabular whitespace-nowrap px-3 py-2">{formatCalendarDate(row.lastRabiesOn)}</td>
              <td className="tabular px-3 py-2 text-right">{row.photoCount}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
