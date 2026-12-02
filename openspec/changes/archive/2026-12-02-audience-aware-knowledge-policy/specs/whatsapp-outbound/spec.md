# whatsapp-outbound Specification (delta)

## Purpose
Gate official knowledge file delivery on citizen WhatsApp so internal corpus files cannot leak through bot or composer paths.

## ADDED Requirements

### Requirement: Official knowledge attach is policy-gated for citizens
Automated or operator-initiated sends of knowledge Storage objects to a citizen conversation SHALL be allowed only when the document is active, in-date, `visibility=public_guidance`, and `citizen_use=attach`. All other knowledge files SHALL be rejected before Evolution is called.

#### Scenario: Public form attach allowed
- **WHEN** send_mode permits delivery and an operator attaches a public_guidance document with `citizen_use=attach`
- **THEN** the media outbound proceeds under the existing send_mode guard

#### Scenario: Internal knowledge attach blocked
- **WHEN** an operator or bot attempts to send an internal knowledge file to a citizen phone
- **THEN** the send is rejected with a validation/authorization error and Evolution is not called
