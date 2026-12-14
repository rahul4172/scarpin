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
    description:
      "Develop AI and ML solutions for automation, insights, and smarter decisions.",
    themes: ["Machine learning", "Intelligent automation", "Data insights"],
  },
  {
    title: "Blockchain & Web3",
    description:
      "Create decentralized applications that promote security, transparency, and user empowerment.",
    themes: ["Decentralized apps", "Digital identity", "Transparent systems"],
  },
  {
    title: "Web & App Dev",
    description:
      "Build user-friendly platforms for streamlined interactions and digital solutions.",
    themes: ["Web applications", "Mobile experiences", "Accessible design"],
  },
  {
    title: "AR & VR",
    description:
      "Develop immersive experiences for education, training, and entertainment.",
    themes: [
      "Augmented reality",
      "Virtual reality",
      "Interactive environments",
    ],
  },
  {
    title: "Med Tech",
    description:
      "Design technology that improves healthcare delivery, diagnosis, and patient management.",
    themes: ["Healthcare access", "Clinical tools", "Patient experience"],
  },
  {
    title: "Open Innovation",
    description:
      "Create collaborative solutions to challenges across a range of industries.",
    themes: ["Interdisciplinary ideas", "Social impact", "Creative technology"],
  },
] as const;

export const milestones = [
  {
    title: "Registration",
    description: "Sign up for InnoFusion 4.0.",
  },
  {
    title: "Team setup",
    description: "Form your team and choose a discipline.",
  },
  {
    title: "Hackathon",
    description: "Build your project during the 30-hour hackathon.",
  },
  {
    title: "Submission & evaluation",
    description: "Submit your project for the review round.",
  },
  {
    title: "Results & rewards",
    description: "Celebrate the winning projects.",
  },
] as const;

export const rewards = [
  { title: "First place", image: "reward-first.webp" },
  { title: "Second place", image: "reward-second.webp" },
  { title: "Third place", image: "reward-third.webp" },
] as const;
