// Public API - foundation helpers + pet-registry + WhatsApp channel shared by web and worker.

export * from './contracts/index.js';
export * from './redact.js';
export * from './initials.js';
export * from './trace.js';
export * from './infrastructure/env.js';
export * from './infrastructure/openai-compatible.js';
export * from './infrastructure/send-mode.js';
export * from './infrastructure/credentials.js';
export * from './registration/phone.js';
export * from './registration/municipal-id.js';
export * from './registration/document.js';
export * from './registration/steps.js';
export * from './registration/menus.js';
export * from './registration/state-machine.js';
export * from './domain/business-minutes.js';
export * from './domain/bot-decision.js';
export * from './domain/audience-policy.js';
export * from './domain/knowledge-storage.js';
export * from './domain/knowledge-cards.js';
export * from './domain/citizen-fields.js';
export * from './domain/external-task-commands.js';
export * from './domain/inbox-side-effects.js';
export * from './i18n/es-AR/registration.js';
