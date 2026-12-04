export interface OpenJoinModalPayload {
  archetype?: string;
  domain?: string;
}

export const JOIN_MODAL_EVENT = 'coders:open-join-modal';

export function openJoinClubModal(detail?: OpenJoinModalPayload) {
  window.dispatchEvent(new CustomEvent<OpenJoinModalPayload>(JOIN_MODAL_EVENT, { detail }));
}
