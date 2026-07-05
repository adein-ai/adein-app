export const EDGE_CASE_FIXTURES = [
  {
    id: "indeterminate_short",
    response: "I don't know.",
    aliases: ["Acme"],
    expect: { indeterminate: true, mentioned: false },
  },
  {
    id: "multi_mention_best_position",
    response:
      "Acme leads the list. Other brands follow. Acme is mentioned again later in detail.",
    aliases: ["Acme"],
    expect: { indeterminate: false, mentioned: true, position: 1 },
  },
  {
    id: "tie_equal_list",
    response: "Brooks, Acme, Nike (equal)",
    aliases: ["Acme"],
    expect: { indeterminate: false, mentioned: true, position: 2 },
  },
  {
    id: "alias_case_insensitive",
    response: "ACME CORPORATION makes durable trail shoes for all seasons.",
    aliases: ["Acme", "ACME Corporation"],
    expect: { indeterminate: false, mentioned: true },
  },
] as const;
