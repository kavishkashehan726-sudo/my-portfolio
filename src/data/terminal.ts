import { profile } from "./profile";

/** Text for the FAQ page's terminal view. The "Other questions" list comes from `faqs.ts`. */
export const terminal = {
  user: "visitor",
  host: "shehan",
  greeting: [
    "Hello, welcome to Shehan's terminal.",
    "How can I help you today? Type a number and press Enter, or click an option.",
  ],
  menu: [
    {
      label: "Who is Shehan?",
      answer: [
        `I'm ${profile.name}, a ${profile.role.toLowerCase()} from ${profile.location}.`,
        "I design, build and deploy multi-tenant SaaS, POS & ERP systems and learning platforms, then keep them running on production servers long after launch.",
      ],
    },
    {
      label: "Education",
      answer: [
        "BSE (Hons) undergraduate at The Open University of Sri Lanka.",
        "I study alongside full-time work, so most of what I know has been tested on real client systems.",
      ],
    },
    {
      label: "What I'm doing now",
      answer: [
        `Full-Stack Engineer at ${profile.company.name}.`,
        "I build multi-tenant SaaS, POS & ERP systems and learning platforms, and I deploy and maintain 15+ live production sites.",
      ],
    },
    { label: "Other questions", answer: [] },
  ],
  otherIntro: "Pick a question:",
  again: "Another question? (y/n)",
  goodbye: ["Goodbye then. I'll catch up with you later.", "Session closed."],
  notFound: (cmd: string) => `command not found: ${cmd}. Type a number from the list, or "exit" to leave.`,
} as const;
