// Public API - pure domain logic and contracts shared by web and worker.
export * from './contracts';
export * from './redact';
export * from './initials';
export * from './trace';

// Operator auth - username canonicalization and synthetic auth email.
export * from './auth/username';

// Inspectoría registration domain - phones, municipal ids, menus, state machine, i18n.
export * from './registration/phone';
export * from './registration/municipal-id';
export * from './registration/document';
export * from './registration/steps';
export * from './registration/menus';
export * from './registration/state-machine';
export * from './i18n/es-AR/registration';
export * from './i18n/es-AR/privacy-notice';

// Media - image sniffing and storage limits for inbound photos.
export * from './media/sniff-image';
export * from './media/sniff-document';
