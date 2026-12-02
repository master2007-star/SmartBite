/**
 * Demo/test mode flag.
 * Production builds (NODE_ENV === "production" without REACT_APP_DEMO_MODE="true")
 * must not expose demo scenario triggers.
 */
export const IS_DEMO_MODE =
  process.env.REACT_APP_DEMO_MODE === "true" || process.env.NODE_ENV === "test";
