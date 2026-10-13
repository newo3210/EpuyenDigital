import Link from 'next/link';
import { maskPhone } from '@epuyen/shared';
import { formatMessageTime } from '@/features/conversations/view-model';
import { esAR } from '@/i18n/es-AR';
import type { CitizenRow } from '@/infrastructure/repositories/registrations';

const copy = esAR.registrations;

// Table props - area slug for owner-card links and the current page of citizens.
type CitizenTableProps = {
  areaSlug: string;
  rows: CitizenRow[];
};

// Citizens table - masked phone, area animal count and last contact; the name opens the owner card.
export function CitizenTable({ areaSlug, rows }: CitizenTableProps) {
  if (rows.length === 0) {
    return <p className="rounded-lg border border-line bg-surface px-4 py-8 text-center text-sm text-muted">{copy.citizensEmpty}</p>;
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-line bg-surface">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-line text-xs uppercase text-muted">
          <tr>
            <th scope="col" className="px-3 py-2 font-medium">{copy.citizenColumns.fullName}</th>
            <th scope="col" className="px-3 py-2 font-medium">{copy.citizenColumns.document}</th>
            <th scope="col" className="px-3 py-2 font-medium">{copy.citizenColumns.phone}</th>
            <th scope="col" className="px-3 py-2 text-right font-medium">{copy.citizenColumns.animals}</th>
            <th scope="col" className="px-3 py-2 font-medium">{copy.citizenColumns.lastContact}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="border-b border-line last:border-0">
              <td className="px-3 py-2">
                <Link
                  href={`/areas/${areaSlug}/registrations?tab=citizens&citizen=${row.id}`}
                  scroll={false}
                  className="font-semibold text-brand-700 underline-offset-2 hover:underline"
                >
                  {row.fullName ?? copy.notProvided}
                </Link>
              </td>
              <td className="tabular px-3 py-2">{row.documentId ?? copy.notProvided}</td>
              <td className="tabular px-3 py-2">{row.phone ? maskPhone(row.phone) : copy.notProvided}</td>
              <td className="tabular px-3 py-2 text-right">{row.animalCount}</td>
              <td className="tabular whitespace-nowrap px-3 py-2">
                {row.lastContactAt ? formatMessageTime(row.lastContactAt) : copy.notProvided}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
