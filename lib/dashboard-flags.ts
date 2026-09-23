/**
 * Dashboard redesign flags. Presentation only.
 *
 * PLAN_GATE_ENABLED is OFF for the dry run: every recommendation, opportunity card and
 * "Create task" action is open to every plan. It switches on at license deployment, when
 * the locked "Unlock with Pro" states and Standard limits start to apply.
 */
export const PLAN_GATE_ENABLED = false;
