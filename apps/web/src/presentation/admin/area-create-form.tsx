'use client';

import { createAreaAction } from '@/features/admin/actions';
import { esAR } from '@/i18n/es-AR';
import { AdminActionForm, FieldError, fieldA11y, INPUT_CLASS, PRIMARY_BUTTON_CLASS } from './admin-action-form';

const copy = esAR.admin.areas;

// Field definitions - id, form name, label and optional hint for each area input.
const FIELDS = [
  { id: 'area-name', name: 'name', label: copy.nameLabel },
  { id: 'area-slug', name: 'slug', label: copy.slugLabel, hint: copy.slugHint },
  { id: 'area-description', name: 'description', label: copy.descriptionLabel },
  { id: 'area-color', name: 'color', label: copy.colorLabel, placeholder: '#0f766e' },
] as const;

// Create-area form - server-validated; cleared after a successful create.
export function AreaCreateForm() {
  return (
    <AdminActionForm action={createAreaAction} resetOnSuccess label={copy.createTitle} className="flex flex-col gap-3">
      {({ pending, fieldErrors }) => (
        <>
          <h2 className="text-base font-semibold">{copy.createTitle}</h2>
          <div className="grid gap-3 md:grid-cols-2">
            {FIELDS.map((field) => (
              <div key={field.id} className="flex flex-col gap-1">
                <label htmlFor={field.id} className="text-sm font-medium">
                  {field.label}
                </label>
                <input
                  id={field.id}
                  name={field.name}
                  type="text"
                  autoComplete="off"
                  placeholder={'placeholder' in field ? field.placeholder : undefined}
                  className={INPUT_CLASS}
                  {...fieldA11y(`${field.id}-error`, fieldErrors[field.name])}
                />
                {'hint' in field && <p className="text-xs text-muted">{field.hint}</p>}
                <FieldError id={`${field.id}-error`} message={fieldErrors[field.name]} />
              </div>
            ))}
          </div>
          <div>
            <button type="submit" disabled={pending} className={PRIMARY_BUTTON_CLASS}>
              {pending ? copy.creating : copy.create}
            </button>
          </div>
        </>
      )}
    </AdminActionForm>
  );
}
