import {
  formatRegistrationMessage,
  type OutboundEffect,
  type RegistrationMessageKey,
} from "@epuyen/shared";

// Rendered effect - final text (menus already numbered in i18n) plus optional help image flag.
export type RenderedEffect = {
  text: string;
  sendMedia?: "location_help";
};

// renderEffect - map a state-machine outbound effect to send_outbound text
export function renderEffect(effect: OutboundEffect): RenderedEffect {
  const text = formatRegistrationMessage(
    effect.messageKey as RegistrationMessageKey,
    effect.params,
  );
  return effect.sendMedia ? { text, sendMedia: effect.sendMedia } : { text };
}
