export type DomainShape = 'knot' | 'network' | 'slab' | 'gem' | 'canvas';

export interface DomainItem {
  id: string;
  index: string;
  title: string;
  shape: DomainShape;
  blurb: string;
  tags: string[];
  focusMetric: string;
}

export interface ActivityPillar {
  index: string;
  title: string;
  body: string;
  cadence: string;
  iconKey: 'code' | 'trophy' | 'git' | 'mic' | 'cpu' | 'users';
}

export interface EventRecord {
  id: string;
  kind: 'Weekly class' | 'College seminar' | 'Workshop' | 'Hackathon' | 'Meetup' | 'Session';
  mode: string;
  title: string;
  description: string;
  date: string;
  time: string;
  location: string;
  extras?: string[];
  /** Public URL of the uploaded poster, when the organiser added one. */
  poster?: string;
  /** Whether the event is still ahead of us — derived from `starts_at` in the DB. */
  timing?: 'upcoming' | 'archived';
}

export interface HallOfFameItem {
  title: string;
  rank: string;
  year: string;
  team: string[];
}

export interface ProjectPipelineStep {
  id: string;
  label: string;
  detail: string;
  progress: number;
  status: 'verified' | 'ready';
  metric: string;
}

export interface ProjectItem {
  id: string;
  title: string;
  status: string;
  year: string;
  domain: string;
  summary: string;
  stack: Array<{ name: string; share: number }>;
  contributors: number;
  cloneCmd: string;
  links: Array<{ label: string; href: string }>;
  image: string;
  pipeline: ProjectPipelineStep[];
}

export interface TeamPerson {
  name: string;
  role: string;
  group: 'Leadership' | 'Domain leads' | 'Faculty & mentors';
  photo?: string;
  meta?: string;
}

export interface ConstellationNode {
  id: string;
  name: string;
  role: string;
  group: 'Leadership' | 'Domain leads' | 'Faculty & mentors' | 'Divisions';
  x: number;
  y: number;
  radius: number;
  connectTo: string[];
  detail: string;
  photo?: string;
}

export const CLUB = {
  name: "Coders' Club",
  college: 'BBIT',
  collegeFull: 'Budge Budge Institute of Technology',
  city: 'Kolkata',
  established: 2022,
  founder: 'Vicky Prasad Mahato',
  email: 'codersclub.bbit.official@gmail.com',
  address: 'Nischintapur, Budge Budge, Kolkata - 700 137, West Bengal, India',
  portal: 'https://codersclub.abvicky.in',
  // Membership is handled on this site: every "Join now" entry point opens
  // the on-page application dialog (see src/components/JoinDialog.tsx).
  membersUrl: 'https://codersclub.abvicky.in/members',
  aboutUrl: 'https://codersclub.abvicky.in/about',
  eventsUrl: 'https://codersclub.abvicky.in/events',
  projectsUrl: 'https://codersclub.abvicky.in/projects',
  socials: [
    {
      label: 'Instagram',
      handle: '@bbitcodersclub',
      href: 'https://instagram.com/bbitcodersclub',
    },
    {
      label: 'Discord',
      handle: 'discord.gg/vDqFKPdasq',
      href: 'https://discord.gg/vDqFKPdasq',
    },
    {
      label: 'Facebook',
      handle: 'Coders Club BBIT',
      href: 'https://www.facebook.com/people/Coders-Club-BBIT/61575717005882',
    },
  ],
};

export const NAV_LINKS = [
  { label: 'Home', href: '#home' },
  { label: 'About', href: '#about' },
  { label: 'Domains', href: '#domains' },
  { label: 'Events', href: '#events' },
  { label: 'Projects', href: '#projects' },
  { label: 'Team', href: '#team' },
  { label: 'Terminal', href: '#terminal' },
  { label: 'Contact', href: '#contact' },
];

export const SECTION_IDS = [
  'home',
  'about',
  'domains',
  'events',
  'projects',
  'team',
  'join',
  'terminal',
  'contact',
] as const;

export const HERO_DATA = {
  eyebrow: 'Est. 2022 · BBIT Kolkata',
  support:
    'Where curious minds come together to explore technology, create ideas and build the future.',
  primaryCta: { label: 'Explore the club', href: '#about' },
  secondaryCta: { label: 'Discover our work', href: '#projects' },
  terminal: [
    { k: 'cmd', v: './init --club coders' },
    { k: 'members', v: '101' },
    { k: 'projects', v: '1' },
    { k: 'next event', v: 'TBA' },
    { k: 'status', v: 'ACTIVE' },
  ],
};

export const CLUB_STATS = [
  { value: 101, suffix: '+', label: 'Active members', note: 'Verified member directory' },
  { value: 5, suffix: '+', label: 'Years running', note: 'Since 2022' },
  { value: 4, suffix: '+', label: 'Events hosted', note: 'Event registry' },
  { value: 1, suffix: '+', label: 'Club projects', note: 'Project archive' },
];

export const ABOUT_STORY = {
  lead: "2022 — For the first time, a Coders' Club was established at BBIT College, with significant contributions from many individuals. Founded by Vicky Prasad Mahato, we are an inclusive community of developers, designers, and innovators.",
  body: "The Coders' Club at BBIT (Budge Budge Institute of Technology) is a student-led technical community dedicated to nurturing programming talent, fostering a culture of continuous learning, and preparing the next generation of engineers for real-world challenges. From beginners writing their first line of code to competitive programmers chasing national rankings — everyone belongs here.",
  tagline: 'Where curiosity meets code — and students become builders.',
  mission: {
    label: 'Our mission',
    text: 'To build a thriving coding culture at BBIT by empowering every student — regardless of their background — with the technical skills, collaborative mindset, and problem-solving ability needed to excel in competitive programming, software development, and beyond.',
    points: [
      'Host weekly coding sessions & DSA classes',
      'Conduct competitive programming coaching',
      'Drive project-based learning initiatives',
      'Create a peer-to-peer mentorship ecosystem',
    ],
  },
  vision: {
    label: 'Our vision',
    text: 'To transform BBIT into a campus where every student is equipped for the demands of the modern tech industry — where innovation is a habit, open-source contributions are the norm, and students graduate not just with degrees, but with portfolios, projects, and confidence.',
    points: [
      'Make BBIT students industry-ready from Day 1',
      'Build a recognised competitive programming culture',
      'Foster open-source and startup ecosystems',
      'Connect students with national & global tech communities',
    ],
  },
};

export const CORE_ACTIVITIES: ActivityPillar[] = [
  {
    index: '01',
    title: 'Weekly Coding Sessions',
    body: 'Regular hands-on sessions covering DSA, algorithms, competitive programming, and language fundamentals — open to all skill levels.',
    cadence: 'Weekly · Open to all years',
    iconKey: 'code',
  },
  {
    index: '02',
    title: 'Hackathons & Contests',
    body: 'We organise and participate in hackathons, coding olympiads, and inter-college competitions — sharpening skills under real pressure.',
    cadence: 'National & Inter-college',
    iconKey: 'trophy',
  },
  {
    index: '03',
    title: 'Project & Open Source',
    body: 'Students collaborate on real-world projects, contribute to open source, and build portfolios that speak louder than resumes.',
    cadence: 'Collaborative builds',
    iconKey: 'git',
  },
  {
    index: '04',
    title: 'Guest Talks & Workshops',
    body: 'Industry professionals, alumni, and domain experts share their journeys and insights in curated talks and practical workshops.',
    cadence: 'Seminars & Deep dives',
    iconKey: 'mic',
  },
  {
    index: '05',
    title: 'CP Practice & Mock Tests',
    body: 'Structured competitive programming sessions with mock contests, editorial breakdowns, and rating improvement sprints.',
    cadence: 'Timed contests · Editorials',
    iconKey: 'cpu',
  },
  {
    index: '06',
    title: 'Study Circles & Mentorship',
    body: 'Peer-led study groups and senior-junior mentorship programmes that make sure no one is left behind in their learning journey.',
    cadence: 'Senior–Junior pairing',
    iconKey: 'users',
  },
];

export const DOMAINS: DomainItem[] = [
  {
    id: 'web',
    index: '01',
    title: 'Web Development',
    shape: 'knot',
    blurb: 'Interfaces and web applications — from the first markup to deployed products.',
    tags: ['Frontend', 'Backend', 'Deployment'],
    focusMetric: 'Full-stack architecture & production UI',
  },
  {
    id: 'ml',
    index: '02',
    title: 'Machine Learning',
    shape: 'network',
    blurb: 'Models, data and the maths underneath them — learning systems that improve with experience.',
    tags: ['Data', 'Models', 'Python'],
    focusMetric: 'Neural pipelines, inference & scientific Python',
  },
  {
    id: 'app',
    index: '03',
    title: 'App Development',
    shape: 'slab',
    blurb: 'Software that lives in your pocket — mobile products built end to end.',
    tags: ['Mobile', 'APIs', 'Product'],
    focusMetric: 'Cross-platform & native product engineering',
  },
  {
    id: 'cp',
    index: '04',
    title: 'Competitive Programming',
    shape: 'gem',
    blurb: 'Algorithmic problem solving under pressure — contests, editorials and rating sprints.',
    tags: ['DSA', 'Contests', 'Speed'],
    focusMetric: 'Data structures, graph theory & olympiad prep',
  },
  {
    id: 'uiux',
    index: '05',
    title: 'UI/UX Design',
    shape: 'canvas',
    blurb: 'Craft, layout and interaction — making technology feel effortless to use.',
    tags: ['Interface', 'Systems', 'Motion'],
    focusMetric: 'Design systems, typography & motion craft',
  },
];

export const EVENTS: EventRecord[] = [
  {
    id: 'dsa-2nd-year',
    kind: 'Weekly class',
    mode: 'Offline // Our college',
    title: 'Introduction to Data Structures — Loops, Arrays & Pointer for 2nd Year CSE Sec B',
    description:
      "Today's Coders' Club class for 2nd year CSE sec B covered the conception, basics, and fundamentals of loops and arrays. Students were also introduced to how loops and arrays form the foundation of data structures.",
    date: 'Aug 12, 2026',
    time: '04:00 AM',
    location: 'BBIT',
  },
  {
    id: 'c-programming',
    kind: 'Weekly class',
    mode: 'Offline // Our college',
    title: 'C Programming — The Real Essence of Programming',
    description:
      'Coders Club conducted an informative session on “C Programming – The Real Essence of Programming.” The session focused on introducing students to the fundamentals of C, including why it is an essential language, what makes it unique, and its real-world applications. Participants learned basic syntax and were guided through problem-solving approaches using C.',
    date: 'Apr 24, 2026',
    time: '08:30 AM',
    location: 'Budge Budge Institute of Technology',
  },
  {
    id: 'thinking-like-a-programmer',
    kind: 'Weekly class',
    mode: 'Offline // Our college',
    title: 'Introduction to Programming & Thinking Like a Programmer',
    description:
      'An introductory session on the fundamentals of programming and the mindset needed to solve problems like a programmer.',
    date: 'Apr 17, 2026',
    time: '08:20 AM',
    location: 'BBIT Campus',
  },
  {
    id: 'club-2-launch',
    kind: 'College seminar',
    mode: 'Offline // Our college',
    title: "The Coders' Club 2.0 Launch Event",
    description:
      "An introductory Coders' Club event where the club's mission, vision, objectives, launcher, and website were presented, along with key features and member benefits.",
    date: 'Apr 13, 2026',
    time: '07:30 AM',
    location: 'Admin Block',
    extras: ['Certificates'],
  },
];

export const EVENTS_META = {
  active: 0,
  queued: 0,
  archives: 4,
  note: 'No upcoming events seeded — the next gathering is TBA.',
};

export const HALL_OF_FAME: HallOfFameItem[] = [
  {
    title: 'JU — Doubleslash',
    rank: 'Top 10',
    year: '2026',
    team: ['Rohit Yaduvanshi', 'Vishal Thakur', 'Bithika Purkait', 'Monalisa Chatterjee'],
  },
  {
    title: 'JU — Doubleslash',
    rank: 'Top 30',
    year: '2025',
    team: ['Rohit Yaduvanshi', 'Falak Fatima', 'Safdar Ali'],
  },
  {
    title: 'Adobe India Hackathon',
    rank: 'Top 100',
    year: '2025',
    team: ['Akash Kumar'],
  },
  {
    title: 'IEM — Diversion',
    rank: 'Top 4',
    year: '2024',
    team: ['Rohit Yaduvanshi'],
  },
  {
    title: 'Smart India Hackathon',
    rank: 'Top 50',
    year: '2023',
    team: [
      'Soham Pattanayak',
      'Chitra Dey',
      'Debayan Patra',
      'Joy Sarkar',
      'Neha Dhara',
      'Debayan Mukherjee',
    ],
  },
];

export const PROJECTS: ProjectItem[] = [
  {
    id: 'PX-001',
    title: 'IGI2 MEF Viewer',
    status: 'Completed',
    year: '2026',
    domain: 'AI / ML',
    summary:
      'An OpenGL-based 3D model viewer for IGI 2: Covert Strike binary .mef files with import/export support.',
    stack: [{ name: 'Python', share: 100 }],
    contributors: 1,
    cloneCmd: 'git clone https://github.com/godzaryan/igi2-mef-viewer.git',
    links: [
      { label: 'Source code', href: 'https://github.com/godzaryan/igi2-mef-viewer' },
      { label: 'Releases', href: 'https://github.com/godzaryan/igi2-mef-viewer/releases/tag/mef-viewer' },
    ],
    image: '/images/project-mef.jpg',
    pipeline: [
      {
        id: 'parser',
        label: 'Binary .mef Chunk Parser',
        detail: 'Decodes IGI 2: Covert Strike binary headers, vertex tables & face indices',
        progress: 1,
        status: 'verified',
        metric: 'Binary IO · 100%',
      },
      {
        id: 'opengl',
        label: 'OpenGL Viewport & Mesh Buffer',
        detail: 'Real-time wireframe/solid inspection with orbit camera & normal shading',
        progress: 1,
        status: 'verified',
        metric: 'OpenGL · 60fps',
      },
      {
        id: 'pipeline',
        label: '3D Import / Export Pipeline',
        detail: 'Round-trip geometry conversion & tagged release binary distribution',
        progress: 1,
        status: 'ready',
        metric: 'Release v1 · Ready',
      },
    ],
  },
];

export const PROJECT_INVENTORY = {
  total: 1,
  live: 0,
  inProgress: 0,
  domainsCovered: 1,
  endNote: 'End of inventory',
};

export const LEADERSHIP: TeamPerson[] = [
  {
    name: 'Akash Kumar',
    role: 'President',
    group: 'Leadership',
    photo: '/team/akash-kumar.webp',
  },
  {
    name: 'Surojit Roy',
    role: 'Vice President',
    group: 'Leadership',
    photo: '/team/surojit-roy.jpg',
  },
  {
    name: 'Abhishek Kumar Singh',
    role: 'Secretary',
    group: 'Leadership',
    photo: '/team/abhishek-kumar-singh.webp',
  },
];

export const DOMAIN_LEADS: TeamPerson[] = [
  {
    name: 'Bithika Purkait',
    role: 'Designer & Editor Lead',
    group: 'Domain leads',
    photo: '/team/bithika-purkait.jpg',
  },
  {
    name: 'Kuntal Mondal',
    role: 'Design and Documentation Lead',
    group: 'Domain leads',
    photo: '/team/kuntal-mondal.webp',
  },
  {
    name: 'Rishu Raj',
    role: 'Photo & Videography Lead',
    group: 'Domain leads',
    photo: '/team/rishu-raj.jpg',
  },
];

export const FACULTY_MENTORS: TeamPerson[] = [
  {
    name: 'Prof. (Dr.) Munshi Yusuf Alam',
    role: 'Professor',
    group: 'Faculty & mentors',
    meta: 'Department of CSE · Director, Faculty (Advisory)',
  },
  {
    name: 'Mr. Jyotipriyo Khanra',
    role: 'Assistant Professor',
    group: 'Faculty & mentors',
    meta: 'Department of CSE · Director, Faculty (Advisory)',
  },
  {
    name: 'Mr. Arjun Chatterjee',
    role: "SPOC of Coders' Club",
    group: 'Faculty & mentors',
    meta: 'Budge Budge Institute of Technology',
  },
];

export const EXECUTION_DIVISIONS = [
  {
    title: 'Technical Team',
    body: 'The backbone of all events. Responsible for executing flawless technical setups, including room configurations, AV testing, and resolving on-site challenges.',
  },
  {
    title: 'Designer & Editor',
    body: 'The creative engine. Specialized in crafting high-quality promotional posters, digital assets, and cutting-edge video edits for all initiatives.',
  },
  {
    title: 'Management & Planning',
    body: "The core strategists. Tasked with conceptualizing events, finalizing deployment timelines, and executing decisive actions to steer the club's vision.",
  },
  {
    title: 'Photo & Videography',
    body: "The visual archivers. Dedicated to capturing professional-grade photography and recording comprehensive coverage to build the club's legacy.",
  },
  {
    title: 'Marketing & Promotion',
    body: 'The voice of the club. Strategically distributes all visual media across platforms and drives high-impact promotional campaigns to maximize reach.',
  },
];

export const CONSTELLATION_NODES: ConstellationNode[] = [
  {
    id: 'akash',
    name: 'Akash Kumar',
    role: 'President',
    group: 'Leadership',
    x: 50,
    y: 48,
    radius: 7,
    connectTo: ['surojit', 'abhishek', 'bithika', 'kuntal', 'rishu', 'arjun'],
    detail: 'Core club leadership · Adobe India Hackathon Top 100',
    photo: '/team/akash-kumar.webp',
  },
  {
    id: 'surojit',
    name: 'Surojit Roy',
    role: 'Vice President',
    group: 'Leadership',
    x: 34,
    y: 35,
    radius: 5.5,
    connectTo: ['akash', 'abhishek', 'div-tech', 'div-mgmt', 'munshi'],
    detail: 'Operations, mentorship circles & campus execution',
    photo: '/team/surojit-roy.jpg',
  },
  {
    id: 'abhishek',
    name: 'Abhishek Kumar Singh',
    role: 'Secretary',
    group: 'Leadership',
    x: 66,
    y: 35,
    radius: 5.5,
    connectTo: ['akash', 'surojit', 'div-mkt', 'jyotipriyo'],
    detail: 'Club secretariat, member registry & sessions coordination',
    photo: '/team/abhishek-kumar-singh.webp',
  },
  {
    id: 'bithika',
    name: 'Bithika Purkait',
    role: 'Designer & Editor Lead',
    group: 'Domain leads',
    x: 24,
    y: 57,
    radius: 5,
    connectTo: ['akash', 'div-design', 'kuntal'],
    detail: 'Visual systems, motion & JU Doubleslash Top 10 finalist',
    photo: '/team/bithika-purkait.jpg',
  },
  {
    id: 'kuntal',
    name: 'Kuntal Mondal',
    role: 'Design & Documentation Lead',
    group: 'Domain leads',
    x: 50,
    y: 72,
    radius: 5,
    connectTo: ['akash', 'bithika', 'rishu', 'div-design'],
    detail: 'Design systems, editorial documentation & curriculum',
    photo: '/team/kuntal-mondal.webp',
  },
  {
    id: 'rishu',
    name: 'Rishu Raj',
    role: 'Photo & Videography Lead',
    group: 'Domain leads',
    x: 76,
    y: 57,
    radius: 5,
    connectTo: ['akash', 'kuntal', 'div-photo'],
    detail: 'Event cinematography, visual archive & media production',
    photo: '/team/rishu-raj.jpg',
  },
  {
    id: 'munshi',
    name: 'Prof. (Dr.) Munshi Yusuf Alam',
    role: 'Faculty Director (Advisory)',
    group: 'Faculty & mentors',
    x: 20,
    y: 22,
    radius: 4.5,
    connectTo: ['surojit', 'arjun'],
    detail: 'Professor · Department of CSE · BBIT Advisory',
  },
  {
    id: 'arjun',
    name: 'Mr. Arjun Chatterjee',
    role: "SPOC of Coders' Club",
    group: 'Faculty & mentors',
    x: 50,
    y: 17,
    radius: 4.8,
    connectTo: ['akash', 'munshi', 'jyotipriyo'],
    detail: 'Single Point of Contact · Budge Budge Institute of Technology',
  },
  {
    id: 'jyotipriyo',
    name: 'Mr. Jyotipriyo Khanra',
    role: 'Faculty Director (Advisory)',
    group: 'Faculty & mentors',
    x: 80,
    y: 22,
    radius: 4.5,
    connectTo: ['abhishek', 'arjun'],
    detail: 'Assistant Professor · Department of CSE · BBIT Advisory',
  },
  {
    id: 'div-tech',
    name: 'Technical Team',
    role: 'Execution Division 01',
    group: 'Divisions',
    x: 15,
    y: 43,
    radius: 4,
    connectTo: ['surojit', 'bithika'],
    detail: 'Technical setups, DSA labs & on-site engineering',
  },
  {
    id: 'div-design',
    name: 'Designer & Editor',
    role: 'Execution Division 02',
    group: 'Divisions',
    x: 33,
    y: 82,
    radius: 4,
    connectTo: ['bithika', 'kuntal'],
    detail: 'Promotional posters, UI craft & video production',
  },
  {
    id: 'div-mgmt',
    name: 'Management & Planning',
    role: 'Execution Division 03',
    group: 'Divisions',
    x: 50,
    y: 88,
    radius: 4,
    connectTo: ['surojit', 'kuntal'],
    detail: 'Event conceptualization & deployment timelines',
  },
  {
    id: 'div-photo',
    name: 'Photo & Videography',
    role: 'Execution Division 04',
    group: 'Divisions',
    x: 68,
    y: 82,
    radius: 4,
    connectTo: ['rishu', 'kuntal'],
    detail: 'Campus photography & archival storytelling',
  },
  {
    id: 'div-mkt',
    name: 'Marketing & Promotion',
    role: 'Execution Division 05',
    group: 'Divisions',
    x: 85,
    y: 43,
    radius: 4,
    connectTo: ['abhishek', 'rishu'],
    detail: 'Cross-campus outreach & community campaigns',
  },
];

export const AMBIENT_CONSTELLATION_DOTS = Array.from({ length: 48 }, (_, i) => {
  const angle = i * 2.39996;
  const dist = 14 + ((i * 7) % 34);
  return {
    id: `m-${i}`,
    x: Math.min(94, Math.max(6, 50 + Math.cos(angle) * dist * 1.15)),
    y: Math.min(92, Math.max(8, 50 + Math.sin(angle) * dist * 0.92)),
    size: i % 4 === 0 ? 1.6 : 1.1,
  };
});

export const VIBE_CHECK = {
  title: 'Vibe check.',
  subtitle: 'What kind of builder are you?',
  options: [
    { id: 'ship', label: 'Ship Fast', line: 'I build first, think later.' },
    { id: 'deep', label: 'Think Deep', line: 'I optimise and architect.' },
    { id: 'design', label: 'Design Everything', line: 'I make it beautiful.' },
    { id: 'crunch', label: 'Crunch Numbers', line: 'I love algorithms.' },
  ] as const,
  questions: [
    'A new idea lands in your head. What happens first?',
    'Your project is due tomorrow. You…',
    'What do you notice first in a product?',
  ],
  results: {
    ship: {
      archetype: 'The Shipper',
      line: 'You build first, think later — momentum is your method.',
      domains: ['Web Development', 'App Development'],
    },
    deep: {
      archetype: 'The Architect',
      line: 'You optimise and architect — you want to know why it works.',
      domains: ['Machine Learning', 'Competitive Programming'],
    },
    design: {
      archetype: 'The Designer',
      line: 'You make it beautiful — craft is how you think.',
      domains: ['UI/UX Design', 'Web Development'],
    },
    crunch: {
      archetype: 'The Problem Solver',
      line: 'You love algorithms — the harder the constraint, the better.',
      domains: ['Competitive Programming', 'Machine Learning'],
    },
  } as Record<string, { archetype: string; line: string; domains: string[] }>,
};

export const FOOTER_META = {
  madeBy: 'Made with ♥ by Akash Kumar',
  copyright: "© 2022 – 2026 Coders' Club, BBIT. All rights reserved.",
  tagline:
    "Empowering developers to forge the future. We don't just write code; we architect experiences, solve complexities, and push the boundaries of digital innovation.",
};

/** Domains a prospective member can apply for, matching the public domain cards. */
export const DOMAIN_OPTIONS: string[] = DOMAINS.map((d) => d.title);
