export type BadgeTone = 'violet' | 'green' | 'amber' | 'red' | 'blue' | 'slate';

/** Maps a domain status string to a badge tone. */
export function statusTone(status: string): BadgeTone {
  switch (status.toLowerCase()) {
    case 'live':
    case 'confirmed':
    case 'attended':
    case 'active':
      return 'green';
    case 'in progress':
    case 'pending':
    case 'new':
      return 'amber';
    case 'completed':
    case 'read':
      return 'blue';
    case 'cancelled':
      return 'red';
    case 'waitlisted':
      return 'violet';
    default:
      return 'slate';
  }
}
