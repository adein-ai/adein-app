/**
 * AEO glossary — the site's definitional layer.
 *
 * Each entry's `definition` is written to stand alone if lifted out of the
 * page, which is what makes a glossary citable by an answer engine. No
 * competitor in this category publishes one.
 *
 * Split across two source files purely for generation; consumers import
 * GLOSSARY from here.
 */

export type { GlossaryTerm } from "./glossary-part1";

import type { GlossaryTerm } from "./glossary-part1";
import { GLOSSARY_PART1 } from "./glossary-part1";
import { GLOSSARY_PART2 } from "./glossary-part2";

export const GLOSSARY: GlossaryTerm[] = [...GLOSSARY_PART1, ...GLOSSARY_PART2];
