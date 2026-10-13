'use client';

import { ROLES } from '@epuyen/shared';
import { createOperatorAction } from '@/features/admin/actions';
import { esAR } from '@/i18n/es-AR';
import { AdminActionForm, FieldError, fieldA11y, INPUT_CLASS, PRIMARY_BUTTON_CLASS } from './admin-action-form';

const copy = esAR.admin.operators;

// Form props - org areas offered as the optional first membership.
type OperatorCreateFormProps = {
  areas: { id: string; name: string }[];
};

// Create-operator form - username + initial password delivered in person (D16); cleared after success.
export function OperatorCreateForm({ areas }: OperatorCreateFormProps) {
  return (
    <AdminActionForm action={createOperatorAction} resetOnSuccess label={copy.createTitle} className="flex flex-col gap-3">
      {({ pending, fieldErrors }) => (
        <>
          <h2 className="text-base font-semibold">{copy.createTitle}</h2>
          <div className="grid gap-3 md:grid-cols-2">
            {/* Identity - username (login identifier) and display name. */}
            <div className="flex flex-col gap-1">
              <label htmlFor="operator-username" className="text-sm font-medium">
                {copy.usernameLabel}
              </label>
              <input
                id="operator-username"
                name="username"
                type="text"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                className={INPUT_CLASS}
                {...fieldA11y('operator-username-error', fieldErrors.username)}
              />
              <p className="text-xs text-muted">{copy.usernameHint}</p>
              <FieldError id="operator-username-error" message={fieldErrors.username} />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="operator-full-name" className="text-sm font-medium">
                {copy.fullNameLabel}
              </label>
              <input
                id="operator-full-name"
                name="fullName"
                type="text"
                autoComplete="off"
                className={INPUT_CLASS}
                {...fieldA11y('operator-full-name-error', fieldErrors.fullName)}
              />
              <FieldError id="operator-full-name-error" message={fieldErrors.fullName} />
            </div>

            {/* Access - role and initial password. */}
            <div className="flex flex-col gap-1">
              <label htmlFor="operator-role" className="text-sm font-medium">
                {copy.roleLabel}
              </label>
              <select
                id="operator-role"
                name="role"
                defaultValue="operator"
                className={INPUT_CLASS}
                {...fieldA11y('operator-role-error', fieldErrors.role)}
              >
                {ROLES.map((role) => (
                  <option key={role} value={role}>
                    {esAR.roles[role]}
                  </option>
                ))}
              </select>
              <FieldError id="operator-role-error" message={fieldErrors.role} />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="operator-password" className="text-sm font-medium">
                {copy.passwordLabel}
              </label>
              <input
                id="operator-password"
                name="password"
                type="password"
                autoComplete="new-password"
                className={INPUT_CLASS}
                {...fieldA11y('operator-password-error', fieldErrors.password)}
              />
              <p className="text-xs text-muted">{copy.passwordHint}</p>
              <FieldError id="operator-password-error" message={fieldErrors.password} />
            </div>

            {/* First area - optional initial membership. */}
            <div className="flex flex-col gap-1">
              <label htmlFor="operator-area" className="text-sm font-medium">
                {copy.areaLabel}
              </label>
              <select
                id="operator-area"
                name="areaId"
                defaultValue=""
                className={INPUT_CLASS}
                {...fieldA11y('operator-area-error', fieldErrors.areaId)}
              >
                <option value="">{copy.noArea}</option>
                {areas.map((area) => (
                  <option key={area.id} value={area.id}>
                    {area.name}
                  </option>
                ))}
              </select>
              <FieldError id="operator-area-error" message={fieldErrors.areaId} />
            </div>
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
