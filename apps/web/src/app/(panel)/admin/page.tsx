import { redirect } from 'next/navigation';

// Admin index - the sidebar links to /admin; areas is the first section.
export default function AdminIndexPage() {
  redirect('/admin/areas');
}
