import { Github, Globe, Linkedin, Mail, Phone } from 'lucide-react';
import type { PublicConstellationNode } from '../../lib/publicMembers';
import { safeMailto } from '../../lib/safeUrl';

export function MemberSocialLinks({
  member,
  compact = false,
}: {
  member: PublicConstellationNode;
  compact?: boolean;
}) {
  const hasAny =
    Boolean(member.email) ||
    Boolean(member.phone) ||
    Boolean(member.githubUrl) ||
    Boolean(member.linkedinUrl) ||
    Boolean(member.instagramUrl);

  if (!hasAny) return null;
  const mailto = safeMailto(member.email);

  const btnClass = compact
    ? 'inline-flex items-center gap-1 rounded-md border border-white/12 bg-white/[0.04] px-2 py-1 font-mono-tech text-[9.5px] text-white/75 transition-colors hover:border-violet/50 hover:text-white'
    : 'inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.04] px-3 py-1.5 font-mono-tech text-[10px] tracking-[0.08em] text-white/80 transition-all hover:border-violet/55 hover:bg-violet/15 hover:text-white';

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {mailto && (
        <a href={mailto} className={btnClass} title={member.email ?? undefined}>
          <Mail className="h-3 w-3 text-violet-soft" />
          <span className="max-w-[155px] truncate">{compact ? 'Email' : member.email}</span>
        </a>
      )}
      {member.phone && (
        <span className={btnClass}>
          <Phone className="h-3 w-3 text-terminal" />
          <span>{member.phone}</span>
        </span>
      )}
      {member.githubUrl && (
        <a
          href={member.githubUrl}
          target="_blank"
          rel="noreferrer noopener"
          className={btnClass}
          aria-label={`${member.name} GitHub`}
        >
          <Github className="h-3 w-3" />
          <span>GitHub</span>
        </a>
      )}
      {member.linkedinUrl && (
        <a
          href={member.linkedinUrl}
          target="_blank"
          rel="noreferrer noopener"
          className={btnClass}
          aria-label={`${member.name} LinkedIn`}
        >
          <Linkedin className="h-3 w-3 text-[#7cc0ff]" />
          <span>LinkedIn</span>
        </a>
      )}
      {member.instagramUrl && (
        <a
          href={member.instagramUrl}
          target="_blank"
          rel="noreferrer noopener"
          className={btnClass}
          aria-label={`${member.name} profile link`}
        >
          <Globe className="h-3 w-3 text-violet-soft" />
          <span>Profile</span>
        </a>
      )}
    </div>
  );
}
