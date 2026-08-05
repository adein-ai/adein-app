import type { BlogPost } from "./blog-posts";

/** Per-category accent + card art. Shared by the resources page (server) and
 *  the explorer (client) — lives outside any "use client" module so the server
 *  page can read real values, not client references. */
export const TAG_ACCENTS: Record<BlogPost["tag"], { color: string; art: string }> = {
  FUNDAMENTALS: {
    color: "#21BCA9",
    art: "radial-gradient(circle at 30% 30%, rgba(33,188,169,.35), transparent 70%), linear-gradient(140deg, #0c1417, #070a0c)",
  },
  PLAYBOOK: {
    color: "#A9DED6",
    art: "radial-gradient(circle at 70% 25%, rgba(33,188,169,.28), transparent 70%), linear-gradient(150deg, #0b1513, #070a0c)",
  },
  TEARDOWN: {
    color: "#8E9BF0",
    art: "radial-gradient(circle at 30% 30%, rgba(142,155,240,.32), transparent 70%), linear-gradient(140deg, #101019, #070a0c)",
  },
  RESEARCH: {
    color: "#F0C48E",
    art: "radial-gradient(circle at 65% 30%, rgba(240,196,142,.28), transparent 70%), linear-gradient(140deg, #171207, #070a0c)",
  },
  PRODUCT: {
    color: "#20B8CD",
    art: "radial-gradient(circle at 35% 65%, rgba(32,184,205,.28), transparent 70%), linear-gradient(140deg, #0a1416, #070a0c)",
  },
};
