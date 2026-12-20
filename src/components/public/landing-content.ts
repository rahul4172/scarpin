export const navigation = [
  ["home", "Home"],
  ["about", "About"],
  ["tracks", "Tracks"],
  ["timeline", "Timeline"],
  ["prizes", "Prizes"],
  ["sponsors", "Sponsors"],
  ["team", "Team"],
] as const;

export const tracks = [
  {
    title: "AI & ML",
    subtitle: "Predictive Systems & Neural Enchantments",
    image: "track-1-aiml.png",
    description:
      "Develop AI/ML solutions for automation, insights, and smarter decision-making processes.",
    brief:
      "Design models, agents, and intelligent workflows that turn raw multimodal data into reliable real-world decisions across campuses, industry, or everyday life.",
    themes: ["Machine learning", "Intelligent automation", "Data insights"],
    sparks: [
      {
        theme: "Machine learning",
        prompt:
          "Train or fine-tune lightweight domain models that deliver accurate predictions with clear confidence calibration.",
        deliverable: "Inference pipeline + evaluation benchmark",
      },
      {
        theme: "Intelligent automation",
        prompt:
          "Orchestrate multi-step tool-using agents that eliminate repetitive manual bottlenecks with human-in-the-loop safety.",
        deliverable: "Automated workflow + guardrails demo",
      },
      {
        theme: "Data insights",
        prompt:
          "Transform noisy streams or unstructured documents into visual, actionable intelligence in real time.",
        deliverable: "Live insight dashboard + anomaly alerts",
      },
    ],
    pillars: [
      "Model accuracy & latency",
      "Real-world usability",
      "Explainability & safety",
    ],
    stack: ["Python / PyTorch", "Edge inference", "Multimodal APIs"],
  },
  {
    title: "Blockchain & Web3",
    subtitle: "Decentralized Trust & Ledger Protocols",
    image: "track-2-blockchain.png",
    description:
      "Create decentralized applications promoting security, transparency, and user empowerment.",
    brief:
      "Engineer verifiable smart contracts and tamper-evident protocols where users retain full custody of their identity, credentials, and digital assets.",
    themes: ["Decentralized apps", "Digital identity", "Transparent systems"],
    sparks: [
      {
        theme: "Decentralized apps",
        prompt:
          "Build gas-efficient smart contracts paired with responsive frontends that abstract wallet complexity for everyday users.",
        deliverable: "Deployed testnet contracts + interactive dApp",
      },
      {
        theme: "Digital identity",
        prompt:
          "Enable privacy-preserving credential verification and portable proofs without exposing sensitive personal data.",
        deliverable: "Verifiable credential flow + signer verification",
      },
      {
        theme: "Transparent systems",
        prompt:
          "Create auditable public ledgers for grants, supply provenance, ticketing, or governance voting.",
        deliverable: "On-chain audit trail + explorer view",
      },
    ],
    pillars: [
      "Contract security & gas craft",
      "Frictionless wallet UX",
      "Verifiable transparency",
    ],
    stack: ["Solidity / Rust", "Zero-knowledge proofs", "Testnet RPC"],
  },
  {
    title: "Web & App Dev",
    subtitle: "Accessible Platforms & Craft Interfaces",
    image: "track-3-webapp.png",
    description:
      "Build user-friendly platforms for streamlined interactions and digital solutions.",
    brief:
      "Ship fast, resilient web and mobile products that solve everyday coordination, productivity, or community challenges with thoughtful UX engineering.",
    themes: ["Web applications", "Mobile experiences", "Accessible design"],
    sparks: [
      {
        theme: "Web applications",
        prompt:
          "Craft collaborative, low-latency web workspaces with real-time state sync and crisp responsive layout.",
        deliverable: "Deployed full-stack app + live URL",
      },
      {
        theme: "Mobile experiences",
        prompt:
          "Design offline-ready mobile utilities that leverage device sensors, camera workflows, or instant notifications.",
        deliverable: "Interactive mobile build + field scenario",
      },
      {
        theme: "Accessible design",
        prompt:
          "Prioritize keyboard navigation, assistive tech clarity, and inclusive interfaces so nobody is left behind.",
        deliverable: "WCAG-conscious flows + performance metrics",
      },
    ],
    pillars: [
      "UX clarity & polish",
      "System reliability",
      "Accessibility & speed",
    ],
    stack: ["Next.js / React Native", "Realtime sync", "Edge APIs"],
  },
  {
    title: "AR & VR",
    subtitle: "Spatial Worlds & Immersive Training",
    image: "track-4-arvr.png",
    description:
      "Develop immersive experiences enhancing education, training, and entertainment applications.",
    brief:
      "Blend physical spaces with interactive 3D overlays and virtual environments for hands-on learning, simulation, storytelling, and spatial design.",
    themes: [
      "Augmented reality",
      "Virtual reality",
      "Interactive environments",
    ],
    sparks: [
      {
        theme: "Augmented reality",
        prompt:
          "Overlay contextual 3D guidance onto real-world hardware, classrooms, or campus spaces via browser or mobile.",
        deliverable: "WebXR / ARKit scene + live spatial tracking",
      },
      {
        theme: "Virtual reality",
        prompt:
          "Build safe, repeatable virtual labs for medical, engineering, or emergency-response training scenarios.",
        deliverable: "Playable 3D simulation + physics interactions",
      },
      {
        theme: "Interactive environments",
        prompt:
          "Create multi-user shared 3D worlds with intuitive gesture or controller mechanics and high frame pacing.",
        deliverable: "Smooth 60fps scene + spatial interaction loop",
      },
    ],
    pillars: [
      "Spatial immersion & comfort",
      "Frame-rate optimization",
      "Intuitive 3D controls",
    ],
    stack: ["WebXR / Three.js", "Unity / Unreal", "Spatial shaders"],
  },
  {
    title: "Med Tech",
    subtitle: "Clinical Intelligence & Care Access",
    image: "track-5-medtech.png",
    description:
      "Design technology improving healthcare delivery, diagnosis, and patient management.",
    brief:
      "Combine software and hardware sensors to make screening faster, bridge urban-rural care gaps, and empower patients with clear health guidance.",
    themes: ["Healthcare access", "Clinical tools", "Patient experience"],
    sparks: [
      {
        theme: "Healthcare access",
        prompt:
          "Build low-bandwidth triage or multilingual consultation bridges tailored for remote clinics and community health workers.",
        deliverable: "Offline-resilient triage flow + referral summary",
      },
      {
        theme: "Clinical tools",
        prompt:
          "Assist clinicians with structured vitals capture, imaging pre-screening, or longitudinal trend visualization.",
        deliverable: "Diagnostic assistant + sensor/data integration",
      },
      {
        theme: "Patient experience",
        prompt:
          "Simplify medication adherence, recovery tracking, and caregiver alerts with empathetic, jargon-free UX.",
        deliverable: "Patient companion app + alert workflow",
      },
    ],
    pillars: [
      "Clinical relevance",
      "Data privacy & dignity",
      "Practical deployability",
    ],
    stack: ["Biometric sensors", "FHIR-friendly JSON", "Assistive UI"],
  },
  {
    title: "Open Innovation",
    subtitle: "Cross-Disciplinary Software & Hardware",
    image: "track-6-open.png",
    description:
      "Create collaborative solutions addressing diverse challenges across various industries.",
    brief:
      "Unite embedded hardware, robotics, sustainability tools, and software ingenuity to tackle unconventional problems beyond rigid category boundaries.",
    themes: ["Interdisciplinary ideas", "Social impact", "Creative technology"],
    sparks: [
      {
        theme: "Interdisciplinary ideas",
        prompt:
          "Fuse microcontrollers, IoT telemetry, and cloud intelligence to bridge physical hardware and digital interfaces.",
        deliverable: "Working hardware/software hybrid prototype",
      },
      {
        theme: "Social impact",
        prompt:
          "Address urban mobility, energy efficiency, disaster readiness, or campus sustainability with measurable impact.",
        deliverable: "Validated field concept + impact model",
      },
      {
        theme: "Creative technology",
        prompt:
          "Invent expressive tools, civic utilities, or interactive installations that surprise evaluators.",
        deliverable: "End-to-end live demonstration",
      },
    ],
    pillars: [
      "Original problem framing",
      "Hardware/software craft",
      "Measurable community value",
    ],
    stack: ["IoT / Embedded", "Open APIs", "Rapid prototyping"],
  },
] as const;

export const milestones = [
  {
    number: "01",
    label: "First Gate",
    title: "Registration Opens",
    dateAndTime: "Official Date · Time To Be Announced",
    description:
      "Sign up for InnoFusion 4.0 and reserve your place before the portal closes.",
    side: "left",
    artifact: "timeline-watch.png",
    visited: true,
  },
  {
    number: "02",
    label: "Squad Formation",
    title: "Team Setup & Track Choice",
    dateAndTime: "Official Date · Time To Be Announced",
    description:
      "Form your team of up to four builders and pick one of the six magical disciplines.",
    side: "right",
    artifact: null,
    visited: false,
  },
  {
    number: "03",
    label: "The 30-Hour Build",
    title: "InnoFusion 4.0 Hackathon",
    dateAndTime: "Official Date · 30 Hours Non-Stop",
    description:
      "Collaborate across software and hardware to build working prototypes at UEM Kolkata.",
    side: "left",
    artifact: "timeline-hourglass.png",
    visited: false,
  },
  {
    number: "04",
    label: "Judging Rounds",
    title: "Submission & Evaluation",
    dateAndTime: "Official Date · Time To Be Announced",
    description:
      "Submit your project artifacts and pitch your solution to the panel of evaluators.",
    side: "right",
    artifact: null,
    visited: false,
  },
  {
    number: "05",
    label: "Grand Finale",
    title: "Results & Rewards",
    dateAndTime: "Official Date · Closing Ceremony",
    description:
      "Celebrate the winning innovations and unlock the treasures in the Chamber of Rewards.",
    side: "left",
    artifact: "timeline-goblet.png",
    visited: false,
  },
] as const;

export const rewards = [
  {
    title: "First Place",
    amount: "₹25,000",
    note: "Additional rewards & sponsor benefits",
    subnote: "To be announced.",
    closedImage: "chest-1-closed.png",
    openImage: "chest-1-open.png",
    auraImage: "chest-aura-1.svg",
    accent: "#c2a16e",
  },
  {
    title: "Second Place",
    amount: "₹15,000",
    note: "Additional rewards & sponsor benefits",
    subnote: "To be announced.",
    closedImage: "chest-2-closed.png",
    openImage: "chest-2-open.png",
    auraImage: "chest-aura-2.svg",
    accent: "#baa8de",
  },
  {
    title: "Third Place",
    amount: "₹10,000",
    note: "Additional rewards & sponsor benefits",
    subnote: "To be announced.",
    closedImage: "chest-3-closed.png",
    openImage: "chest-3-open.png",
    auraImage: "chest-aura-3.svg",
    accent: "#c98c57",
  },
] as const;

export const faqs = [
  {
    question: "Who can participate in InnoFusion 4.0?",
    answer:
      "Students across colleges and universities passionate about building software and hardware solutions are welcome. Full eligibility details will be announced with registration.",
  },
  {
    question: "How do I register for the event?",
    answer:
      "Registration opens soon right here on the InnoFusion 4.0 portal. Keep an eye on the Registration section and our social channels for the official launch.",
  },
  {
    question: "Is participation individual or team-based?",
    answer:
      "InnoFusion 4.0 is a team-based hackathon. Teams consist of up to four members including the team leader.",
  },
  {
    question: "What are the available tracks?",
    answer:
      "You can build across six disciplines: AI & ML, Blockchain & Web3, Web & App Dev, AR & VR, Med Tech, and Open Innovation.",
  },
  {
    question: "Is there a registration fee?",
    answer:
      "Official registration fee and pass details will be confirmed when registration opens.",
  },
  {
    question: "What should participants bring?",
    answer:
      "Bring your laptops, chargers, hardware components (if building a hardware prototype), valid student ID cards, and anything else needed for the 30-hour sprint.",
  },
  {
    question: "How will the winners be selected?",
    answer:
      "Projects are evaluated by our jury panel on innovation, technical execution, feasibility, real-world impact, and final presentation.",
  },
  {
    question: "Where will the event take place?",
    answer:
      "InnoFusion 4.0 will be hosted at the University of Engineering and Management (UEM), New Town, Kolkata, West Bengal, India.",
  },
] as const;

export const keepers = [
  {
    name: "Diptimayee Patra",
    phone: "+91 70030 57157",
    href: "tel:+917003057157",
  },
  { name: "MD ASIF", phone: "+91 74393 46955", href: "tel:+917439346955" },
  {
    name: "Pratyay Chatterjee",
    phone: "+91 89183 89523",
    href: "tel:+918918389523",
  },
] as const;

export const socialLinks = [
  {
    label: "Instagram",
    href: "https://www.instagram.com/innofusionindia/",
    icon: "social-instagram.svg",
  },
  {
    label: "LinkedIn",
    href: "https://www.linkedin.com/company/innofusionindia/",
    icon: "social-linkedin.svg",
  },
  {
    label: "Twitter / X",
    href: "https://x.com/InnoFusionIndia",
    icon: "social-x.svg",
  },
  {
    label: "Discord",
    href: "https://discord.gg/UhjCnh9R5U",
    icon: "social-discord.svg",
  },
  {
    label: "Facebook",
    href: "https://www.facebook.com/InnoFusionIndia",
    icon: "social-facebook.svg",
  },
] as const;

export const previousChapters = [
  { label: "InnoFusion 1.0 — 2024", href: "https://v1.innofusion.tech/" },
  { label: "InnoFusion 2.0 — 2025", href: "https://v2.innofusion.tech/" },
] as const;
