import { useCallback, useEffect, useRef } from 'react';
import { motion, useScroll, useSpring, useTransform } from 'framer-motion';
import { ArrowUpRight, Calendar, CheckCircle2, CodeXml, Copy, Users } from 'lucide-react';
import { useState } from 'react';
import type { ProjectItem } from '../data/clubData';
import type { Project } from '../admin/lib/types';
import { isSupabaseConfigured, mediaUrl } from '../lib/supabaseConfig';
import { safeExternalUrl, safeImageUrl } from '../lib/safeUrl';
import { useIsMobile, usePrefersReducedMotion } from '../lib/utils';
import { openJoinClubModal } from '../lib/joinModal';
import { Eyebrow, Reveal, StaggerCard, WordReveal } from './ui/Reveal';
import { SegmentedProgress, ShimmerButton, SpotlightCard } from './ui/WatermelonPrimitives';

/**
 * Reference: Watermelon UI `deployment-card` (segmented progress, pipeline
 * steps, status chips) adapted into a build-pipeline panel for the club's
 * featured open-source project, replacing a static tech-stack bar.
 */
function PipelinePanel({ project }: { project: ProjectItem }) {
  const [copied, setCopied] = useState(false);

  const copyClone = async () => {
    try {
      await navigator.clipboard.writeText(project.cloneCmd);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <SpotlightCard className="p-6 sm:p-8" glowColor="rgba(43, 92, 250, 0.14)">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="font-mono-tech text-[10.5px] tracking-[0.24em] text-white/45 uppercase">
          Build pipeline · #{project.id.length > 10 ? project.id.slice(0, 8) : project.id}
        </span>
        <button
          type="button"
          onClick={copyClone}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/10 bg-ink/70 px-3 py-1.5 font-mono-tech text-[10px] tracking-[0.18em] text-white/65 uppercase transition-colors hover:border-violet/50 hover:text-white"
        >
          {copied ? (
            <>
              <CheckCircle2 className="h-3 w-3 text-terminal" />
              <span className="text-terminal">Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              <span>git clone</span>
            </>
          )}
        </button>
      </div>

      <div className="mt-5 space-y-4">
        {project.pipeline.map((step) => (
          <div key={step.id} className="rounded-2xl border border-white/8 bg-ink/70 p-4">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-medium text-white/90">{step.label}</span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-mono-tech text-[9.5px] tracking-[0.18em] uppercase ${
                  step.status === 'verified'
                    ? 'border border-terminal/35 bg-terminal/10 text-terminal'
                    : 'border border-violet/35 bg-violet/10 text-violet-soft'
                }`}
              >
                <CheckCircle2 className="h-3 w-3" />
                {step.status}
              </span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-mist">{step.detail}</p>
            <div className="mt-3 flex items-center gap-3">
              <SegmentedProgress
                progress={step.progress > 1 ? step.progress / 100 : step.progress}
                tone={step.status === 'verified' ? 'terminal' : 'violet'}
              />
              <span className="shrink-0 font-mono-tech text-[9.5px] tracking-[0.16em] text-white/40 uppercase">
                {step.metric}
              </span>
            </div>
          </div>
        ))}
      </div>
    </SpotlightCard>
  );
}

function sanitizeStack(value: Project['stack']): ProjectItem['stack'] {
  if (!Array.isArray(value)) return [{ name: 'Stack TBA', share: 0 }];
  const clean = value
    .filter((s): s is { name: string; share: number } => Boolean(s && typeof s.name === 'string'))
    .map((s) => ({
      name: s.name.slice(0, 60),
      share: Math.min(100, Math.max(0, Number(s.share) || 0)),
    }))
    .slice(0, 30);
  return clean.length ? clean : [{ name: 'Stack TBA', share: 0 }];
}

function sanitizeLinks(value: Project['links']): ProjectItem['links'] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((l): l is { label: string; href: string } => Boolean(l && typeof l.href === 'string'))
    .map((l) => ({ label: String(l.label ?? 'Link').slice(0, 80), href: safeExternalUrl(l.href) }))
    .filter((l): l is { label: string; href: string } => Boolean(l.href))
    .slice(0, 12);
}

function sanitizePipeline(value: Project['pipeline']): ProjectItem['pipeline'] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 30).map((step, i) => ({
    id: String(i),
    label: String(step?.label ?? '').slice(0, 120),
    detail: String(step?.detail ?? '').slice(0, 500),
    progress: Math.min(100, Math.max(0, Number(step?.progress) || 0)),
    status: step?.status === 'verified' ? 'verified' : 'ready',
    metric: String(step?.metric ?? '').slice(0, 60),
  }));
}

function ProjectScrollShowcase({ project }: { project: ProjectItem }) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: stageRef,
    offset: ['start 0.3', 'end end'],
  });
  const smooth = useSpring(scrollYProgress, {
    stiffness: 150,
    damping: 28,
    restDelta: 0.001,
  });

  const scale = useTransform(smooth, [0, 0.82, 1], [0.46, 1, 1]);
  const radius = useTransform(smooth, [0, 0.76, 0.84], [28, 8, 0]);
  const fadeOut = useTransform(smooth, [0, 0.55, 0.8], [0.92, 0.48, 0]);
  const s1 = useTransform(smooth, [0, 0.85], [1, 2.35]);
  const s1x = useTransform(smooth, [0, 0.85], ['0%', '-42%']);
  const s1y = useTransform(smooth, [0, 0.85], ['0%', '-38%']);
  const s2 = useTransform(smooth, [0, 0.85], [1, 2.7]);
  const s2x = useTransform(smooth, [0, 0.85], ['0%', '45%']);
  const s2y = useTransform(smooth, [0, 0.85], ['0%', '-34%']);
  const s3 = useTransform(smooth, [0, 0.85], [1, 3.05]);
  const s3x = useTransform(smooth, [0, 0.85], ['0%', '-46%']);
  const s3y = useTransform(smooth, [0, 0.85], ['0%', '40%']);
  const s4 = useTransform(smooth, [0, 0.85], [1, 3.35]);
  const s4x = useTransform(smooth, [0, 0.85], ['0%', '44%']);
  const s4y = useTransform(smooth, [0, 0.85], ['0%', '42%']);
  const captionOpacity = useTransform(smooth, [0.46, 0.8], [0, 1]);
  const captionY = useTransform(smooth, [0.46, 0.8], [22, 0]);
  const shortId = project.id.length > 10 ? project.id.slice(0, 8) : project.id;

  return (
    <div ref={stageRef} className="relative mt-14 h-[250vh] w-full">
      <div className="sticky top-0 flex h-screen w-full items-center justify-center overflow-hidden bg-ink">
        <div aria-hidden="true" className="bg-grid-lines pointer-events-none absolute inset-0 opacity-35" />

        <motion.div
          aria-hidden="true"
          style={{ scale: s1, x: s1x, y: s1y, opacity: fadeOut, willChange: 'transform, opacity' }}
          className="pointer-events-none absolute top-[12%] left-[7%] h-[24%] w-[23%] overflow-hidden rounded-2xl border border-white/12 bg-ink"
        >
          <picture className="contents">
              <source
                type="image/avif"
                srcSet="/images/parallax-3d-480.avif 480w, /images/parallax-3d-960.avif 960w"
                sizes="(max-width: 640px) 45vw, 23vw"
              />
              <source
                type="image/webp"
                srcSet="/images/parallax-3d-480.webp 480w, /images/parallax-3d-960.webp 960w"
                sizes="(max-width: 640px) 45vw, 23vw"
              />
              <img
                src="/images/parallax-3d.jpg"
                alt=""
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover opacity-80"
              />
            </picture>
          <div className="absolute inset-0 bg-gradient-to-t from-ink/90 via-transparent to-transparent" />
          <span className="absolute bottom-2.5 left-3 font-mono-tech text-[9.5px] tracking-[0.2em] text-violet-soft uppercase">
            OpenGL Mesh Buffer
          </span>
        </motion.div>

        <motion.div
          aria-hidden="true"
          style={{ scale: s2, x: s2x, y: s2y, opacity: fadeOut, willChange: 'transform, opacity' }}
          className="pointer-events-none absolute top-[13%] right-[7%] h-[23%] w-[23%] overflow-hidden rounded-2xl border border-white/12 bg-ink"
        >
          <picture className="contents">
              <source
                type="image/avif"
                srcSet="/images/parallax-code-480.avif 480w, /images/parallax-code-960.avif 960w"
                sizes="(max-width: 640px) 45vw, 23vw"
              />
              <source
                type="image/webp"
                srcSet="/images/parallax-code-480.webp 480w, /images/parallax-code-960.webp 960w"
                sizes="(max-width: 640px) 45vw, 23vw"
              />
              <img
                src="/images/parallax-code.jpg"
                alt=""
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover opacity-80"
              />
            </picture>
          <div className="absolute inset-0 bg-gradient-to-t from-ink/90 via-transparent to-transparent" />
          <span className="absolute bottom-2.5 left-3 font-mono-tech text-[9.5px] tracking-[0.2em] text-terminal uppercase">
            Python 100% · Binary .mef
          </span>
        </motion.div>

        <motion.div
          aria-hidden="true"
          style={{ scale: s3, x: s3x, y: s3y, opacity: fadeOut, willChange: 'transform, opacity' }}
          className="pointer-events-none absolute bottom-[10%] left-[8%] flex h-[22%] w-[23%] flex-col justify-between rounded-2xl border border-violet/25 bg-ink/95 p-4"
        >
          <span className="font-mono-tech text-[9.5px] tracking-[0.22em] text-violet-soft uppercase">Pipeline Spec</span>
          <div className="font-display text-lg font-semibold text-white">Import / Export 3D Pipeline</div>
          <span className="font-mono-tech text-[9px] tracking-[0.18em] text-white/45 uppercase">
            IGI 2: Covert Strike Format
          </span>
        </motion.div>

        <motion.div
          aria-hidden="true"
          style={{ scale: s4, x: s4x, y: s4y, opacity: fadeOut, willChange: 'transform, opacity' }}
          className="pointer-events-none absolute right-[8%] bottom-[10%] h-[23%] w-[22%] overflow-hidden rounded-2xl border border-white/12 bg-ink"
        >
          <picture className="contents">
              <source
                type="image/avif"
                srcSet="/images/parallax-uiux-480.avif 480w, /images/parallax-uiux-960.avif 960w"
                sizes="(max-width: 640px) 45vw, 23vw"
              />
              <source
                type="image/webp"
                srcSet="/images/parallax-uiux-480.webp 480w, /images/parallax-uiux-960.webp 960w"
                sizes="(max-width: 640px) 45vw, 23vw"
              />
              <img
                src="/images/parallax-uiux.webp"
                alt=""
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover opacity-80"
              />
            </picture>
          <div className="absolute inset-0 bg-gradient-to-t from-ink/90 via-transparent to-transparent" />
          <span className="absolute bottom-2.5 left-3 font-mono-tech text-[9.5px] tracking-[0.2em] text-white/80 uppercase">
            3D Viewport Inspector
          </span>
        </motion.div>

        {/* Central featured build — expands smoothly to fill 100vw × 100vh */}
        <motion.div
          style={{ scale, borderRadius: radius, willChange: 'transform, border-radius' }}
          className="relative h-full w-full overflow-hidden border border-white/12 shadow-[0_30px_90px_rgba(0,0,0,0.75)]"
        >
          {project.image === '/images/project-mef.webp' ? (
            <picture className="contents">
              <source
                type="image/avif"
                srcSet="/images/project-mef-640.avif 640w, /images/project-mef-960.avif 960w, /images/project-mef-1376.avif 1376w"
                sizes="100vw"
              />
              <source
                type="image/webp"
                srcSet="/images/project-mef-640.webp 640w, /images/project-mef-960.webp 960w, /images/project-mef-1376.webp 1376w"
                sizes="100vw"
              />
              <img
                src="/images/project-mef.webp"
                alt={`Illustration for ${project.title}`}
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover"
              />
            </picture>
          ) : (
            <img
              src={project.image}
              alt={`Illustration for ${project.title}`}
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/30 to-ink/25" />

          <div className="absolute top-24 left-6 flex items-center gap-2 sm:left-12">
            <span className="rounded-full border border-white/15 bg-ink/75 px-3.5 py-1 font-mono-tech text-[10px] tracking-[0.24em] text-white/85 uppercase backdrop-blur-md">
              #{shortId}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-violet/40 bg-violet/15 px-3.5 py-1 font-mono-tech text-[10px] tracking-[0.24em] text-violet-soft uppercase backdrop-blur-md">
              <CheckCircle2 className="h-3 w-3" />
              {project.status}
            </span>
          </div>

          <motion.div
            style={{ opacity: captionOpacity, y: captionY }}
            className="absolute right-6 bottom-8 left-6 mx-auto flex max-w-[1440px] flex-wrap items-end justify-between gap-4 sm:right-12 sm:bottom-12 sm:left-12"
          >
            <div>
              <div className="font-mono-tech text-[10.5px] tracking-[0.24em] text-violet-soft uppercase">
                {project.year} · {project.domain}
              </div>
              <div className="mt-1 font-display text-3xl font-semibold tracking-tight text-white sm:text-5xl lg:text-6xl">
                {project.title}
              </div>
            </div>
            <span className="rounded-full border border-white/15 bg-ink/80 px-4 py-2 font-mono-tech text-[10px] tracking-[0.22em] text-white/75 uppercase backdrop-blur-md">
              Scroll for architecture & source ↓
            </span>
          </motion.div>
        </motion.div>
      </div>
    </div>
  );
}

export function Projects() {
  const reduced = usePrefersReducedMotion();
  const isMobile = useIsMobile(768);
  const allowParallax = !reduced && !isMobile;
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [error, setError] = useState<string | null>(isSupabaseConfigured ? null : 'Project inventory is not configured.');
  const load = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    try {
      const { fetchPublicProjects } = await import('../lib/publicApi');
      const { data, error: err } = await fetchPublicProjects();
      if (err) setError('Unable to load projects. Please try again later.');
      else { setProjects(data); setError(null); }
    } catch {
      setError('Unable to load projects. Please try again later.');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    let cancelled = false;
    const run = () => {
      if (!cancelled) void load();
    };
    run();
    window.addEventListener('focus', run);
    return () => {
      cancelled = true;
      window.removeEventListener('focus', run);
    };
  }, [load]);
  const row = projects[0];
  const project: ProjectItem | null = row ? {
    id: row.id, title: row.title, status: row.status, year: row.year, domain: row.domain,
    summary: row.summary, contributors: row.contributors, cloneCmd: row.clone_cmd,
    stack: sanitizeStack(row.stack),
    links: sanitizeLinks(row.links),
    image: safeImageUrl(row.image_url) || mediaUrl(row.image_path) || '/logo.svg',
    pipeline: sanitizePipeline(row.pipeline),
  } : null;

  if (!project) return (
    <section id="projects" className="border-b border-white/6 py-24 sm:py-32">
      <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12">
        <Eyebrow index="04">Selected projects</Eyebrow>
        <p role="status" className="mt-10 text-mist">{loading ? 'Loading projects…' : error || 'No projects published yet.'}</p>
      </div>
    </section>
  );

  const shortProjectId = project.id.length > 10 ? project.id.slice(0, 8) : project.id;

  return (
    <section id="projects" className="relative border-b border-white/6 py-24 sm:py-32 lg:py-40">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10"
        style={{ background: 'radial-gradient(80% 55% at 80% 30%, rgba(43,92,250,0.10) 0%, transparent 70%)' }}
      />
      <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12">
        <Eyebrow index="04">Selected projects</Eyebrow>
        {error && <p role="alert" className="mt-4 text-mist">{error}</p>}

        <div className="mt-10 flex flex-col justify-between gap-8 lg:mt-16 lg:flex-row lg:items-end">
          <h2 className="font-display text-[clamp(2.4rem,5.6vw,5.4rem)] leading-[0.92] font-semibold tracking-[-0.04em] text-white">
            <WordReveal text="What we’ve" />{' '}
            <span className="font-editorial text-[1.12em] font-normal text-violet-soft italic">
              <WordReveal text="built." delay={0.12} />
            </span>
          </h2>
          <Reveal delay={0.15}>
            <p className="max-w-md text-[15px] leading-relaxed text-mist">
              Synthesizing complex technical challenges into production-grade solutions. Explore our
              architectural legacy.
            </p>
          </Reveal>
        </div>
      </div>

      {/* Full-bleed sticky scroll-zoom stage so IGI2 MEF Viewer fills the entire screen */}
      {allowParallax && <ProjectScrollShowcase project={project} />}

      <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12">
        <div className={allowParallax ? 'mt-16 lg:mt-24' : 'mt-12 lg:mt-16'}>
          <Reveal className="grid gap-6 lg:grid-cols-12">
            <div className="overflow-hidden rounded-3xl border border-white/10 bg-ink-2 lg:col-span-7">
              <div className="relative min-h-[280px] overflow-hidden sm:min-h-[380px]">
                <img
                  src={project.image}
                  alt={`Illustration for ${project.title}`}
                  loading="lazy"
                  decoding="async"
                  onError={(e) => {
                    // Graceful degradation: a project row can point at an image
                    // that no longer exists (e.g. an asset renamed after the row
                    // was saved). Show the club mark instead of a broken icon.
                    const el = e.currentTarget;
                    if (el.dataset.fallback) return;
                    el.dataset.fallback = '1';
                    el.src = '/logo.svg';
                    el.className = 'absolute inset-0 h-full w-full object-contain p-16 opacity-20';
                  }}
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-1000 hover:scale-[1.03]"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-ink-2 via-transparent to-transparent lg:bg-gradient-to-r lg:from-transparent lg:via-transparent lg:to-ink-2" />
                <div className="absolute top-5 left-5 flex items-center gap-2">
                  <span className="rounded-full border border-white/15 bg-ink/75 px-3 py-1 font-mono-tech text-[10px] tracking-[0.24em] text-white/80 uppercase backdrop-blur-md">
                    #{shortProjectId}
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-violet/40 bg-violet/15 px-3 py-1 font-mono-tech text-[10px] tracking-[0.24em] text-violet-soft uppercase backdrop-blur-md">
                    <CheckCircle2 className="h-3 w-3" />
                    {project.status}
                  </span>
                </div>
              </div>
              <div className="flex flex-col justify-between p-7 sm:p-10">
                <div>
                  <div className="flex items-center gap-3 font-mono-tech text-[11px] tracking-[0.24em] text-white/45 uppercase">
                    <span>{project.year}</span>
                    <span className="h-1 w-1 rounded-full bg-white/30" />
                    <span>{project.domain}</span>
                  </div>
                  <h3 className="mt-5 font-display text-3xl leading-tight font-semibold tracking-tight text-white sm:text-4xl">
                    {project.title}
                  </h3>
                  <p className="mt-4 text-[15px] leading-relaxed text-mist">{project.summary}</p>

                  <div className="mt-8">
                    <div className="flex items-center justify-between font-mono-tech text-[10px] tracking-[0.24em] text-white/45 uppercase">
                      <span>Tech stack</span>
                      <span className="text-white/80">
                        {project.stack[0].name} {project.stack[0].share}%
                      </span>
                    </div>
                    <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/8">
                      <motion.div
                        initial={reduced ? { scaleX: 1 } : { scaleX: 0 }}
                        whileInView={{ scaleX: 1 }}
                        viewport={{ once: true }}
                        transition={{ duration: 1.2 }}
                        className="h-full origin-left rounded-full bg-gradient-to-r from-violet to-electric"
                      />
                    </div>
                  </div>

                  <div className="mt-6 flex items-center gap-6 font-mono-tech text-[11px] tracking-[0.2em] text-white/50 uppercase">
                    <span className="inline-flex items-center gap-2">
                      <Users className="h-3.5 w-3.5 text-violet" />
                      {project.contributors} contributor
                    </span>
                    <span className="inline-flex items-center gap-2">
                      <Calendar className="h-3.5 w-3.5 text-violet" />
                      Class of {project.year}
                    </span>
                  </div>
                </div>
                <div className="mt-10 flex flex-wrap gap-3">
                  {project.links.map((link, idx) => (
                    <a
                      key={link.href}
                      href={link.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`group/btn inline-flex items-center gap-2 rounded-full px-5 py-3 text-[12px] font-semibold tracking-[0.14em] uppercase transition-all duration-300 ${
                        idx === 0
                          ? 'bg-white text-ink hover:bg-violet-soft'
                          : 'border border-white/15 text-white hover:border-violet/60 hover:bg-violet/10'
                      }`}
                    >
                      {idx === 0 && <CodeXml className="h-3.5 w-3.5" />}
                      <span>{link.label}</span>
                      <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-300 group-hover/btn:translate-x-0.5 group-hover/btn:-translate-y-0.5" />
                    </a>
                  ))}
                </div>
              </div>
            </div>

            <div className="lg:col-span-5">
              <PipelinePanel project={project} />
            </div>
          </Reveal>
        </div>

        {projects.length > 1 && (
          <div className="mt-10 grid gap-4 sm:grid-cols-2">
            {projects.slice(1).map((item) => (
              <article key={item.id} className="rounded-3xl border border-white/10 bg-ink-2 p-7">
                <p className="font-mono-tech text-xs text-violet-soft">{item.status} · {item.year} · {item.domain}</p>
                <h3 className="mt-3 font-display text-2xl font-semibold text-white">{item.title}</h3>
                <p className="mt-3 text-sm text-mist">{item.summary}</p>
                <div className="mt-4 flex flex-wrap gap-4">
                  {sanitizeLinks(item.links).map((link, i) => (
                    <a key={`${link.href}-${i}`} href={link.href} target="_blank" rel="noopener noreferrer" className="text-sm text-violet-soft hover:text-white">{link.label} ↗</a>
                  ))}
                </div>
              </article>
            ))}
          </div>
        )}

        <div className="mt-10 grid gap-px overflow-hidden rounded-3xl border border-white/8 bg-white/6 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: 'Total projects', value: projects.length },
            { label: 'Live deployments', value: projects.filter((p) => p.status === 'Live').length },
            { label: 'In progress', value: projects.filter((p) => p.status === 'In progress').length },
            { label: 'Domains covered', value: new Set(projects.map((p) => p.domain)).size },
          ].map((stat, idx) => (
            <StaggerCard key={stat.label} index={idx} columns={4} className="bg-ink-2 p-6 sm:p-7">
              <div className="font-display text-3xl font-semibold tracking-tight text-white sm:text-4xl">{stat.value}</div>
              <div className="mt-2 font-mono-tech text-[10px] tracking-[0.24em] text-white/45 uppercase">{stat.label}</div>
            </StaggerCard>
          ))}
        </div>

        <Reveal className="mt-8 flex flex-col items-start justify-between gap-4 rounded-3xl border border-dashed border-white/12 bg-ink-2/50 p-6 sm:flex-row sm:items-center sm:p-8">
          <div>
            <div className="font-mono-tech text-[10px] tracking-[0.26em] text-violet-soft uppercase">
              End of inventory
            </div>
            <p className="mt-1 text-sm text-mist">Have a build in progress? Ship it with the club.</p>
          </div>
          <ShimmerButton
            onClick={() => openJoinClubModal({ domain: 'Open Source' })}
            variant="violet"
            size="sm"
          >
            Build with us
          </ShimmerButton>
        </Reveal>

        <Reveal className="mt-6">
          <a
            href="#contact"
            className="group inline-flex items-center gap-2 font-mono-tech text-[11px] tracking-[0.22em] text-white/50 uppercase transition-colors hover:text-violet-soft"
          >
            <span>Have an idea? Pitch a project to the club</span>
          </a>
        </Reveal>
      </div>
    </section>
  );
}
